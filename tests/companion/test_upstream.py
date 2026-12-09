"""Offline latest/release drift contracts; no downloads or real probe process."""
import copy
import hashlib
import io
import json
import os
import sys
import tarfile
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'companion/tcpquality'))
import upstream
import prepare


class ReleaseTests(unittest.TestCase):
    def release(self, version='v9.321', digest='a' * 64):
        name = 'tcpquality-rootfs-amd64.tar.xz'
        return {'draft': False, 'prerelease': False, 'tag_name': version, 'assets': [{'id': 123, 'name': name, 'digest': 'sha256:' + digest, 'size': 1024, 'browser_download_url': 'https://github.com/ibsgss/TcpQuality/releases/download/' + version + '/' + name}]}

    def resolve(self, release, ref=None):
        if ref is None:
            ref = {'object': {'type': 'commit', 'sha': 'b' * 40}}
        with patch.object(upstream, 'api', side_effect=[release, ref]):
            return upstream.resolve_latest('x86_64')

    def test_version_and_hash_drift_follows_official_release_not_previous_constants(self):
        for version, digest in [('v9.321', 'c' * 64), ('new-release', 'd' * 64)]:
            value = self.resolve(self.release(version, digest))
            self.assertEqual((value['release'], value['sha256']), (version, digest))
            self.assertEqual(value['upstreamCommit'], 'b' * 40)

    def test_annotated_release_tag_resolves_source_without_branch_guessing(self):
        with patch.object(upstream, 'api', side_effect=[self.release(), {'object': {'type': 'tag', 'sha': 'c' * 40}}, {'object': {'type': 'commit', 'sha': 'd' * 40}}]):
            self.assertEqual(upstream.resolve_latest('amd64')['upstreamCommit'], 'd' * 40)

    def test_bad_asset_and_source_metadata_is_never_executed_or_repaired(self):
        mutations = [lambda r: r.update(draft=True), lambda r: r.update(prerelease=True), lambda r: r['assets'].append(copy.deepcopy(r['assets'][0])), lambda r: r['assets'][0].update(digest='missing'), lambda r: r['assets'][0].update(size=True), lambda r: r['assets'][0].update(browser_download_url='https://evil.example/rootfs')]
        for mutate in mutations:
            release = self.release()
            mutate(release)
            with self.assertRaises(ValueError):
                self.resolve(release)
        with self.assertRaises(ValueError):
            self.resolve(self.release(), {'object': {'type': 'commit', 'sha': 'not-a-commit'}})

    def test_current_dynamic_digest_checks_transfer_integrity(self):
        content = b'current official bytes'
        value = self.resolve(self.release(digest=hashlib.sha256(content).hexdigest()))
        value['bytes'] = len(content)
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory) / 'rootfs.xz'
            with patch.object(upstream, 'request', return_value=content):
                upstream.download_asset(value, destination)
            self.assertEqual(destination.read_bytes(), content)
            for broken in [b'changed official asset', b'truncated']:
                with patch.object(upstream, 'request', return_value=broken), self.assertRaises(ValueError):
                    upstream.download_asset(value, Path(directory) / 'bad.xz')
            self.assertFalse((Path(directory) / 'bad.xz').exists())

    def test_source_snapshot_keeps_exact_current_bytes_and_detects_later_changes(self):
        value = self.resolve(self.release())
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'source'
            with patch.object(upstream, 'request', return_value=b'current official source'):
                hashes = upstream.download_source(value, source)
            upstream.verify_source(source, hashes)
            (source / 'runTcpQuality-core.sh').write_bytes(b'local modification')
            with self.assertRaisesRegex(ValueError, 'has changed'):
                upstream.verify_source(source, hashes)

    def test_latest_without_optional_license_file_still_requires_all_runtime_sources(self):
        value = self.resolve(self.release())
        def response(url, *args):
            if url.endswith('/LICENSE'):
                raise urllib.error.HTTPError(url, 404, 'Not Found', {}, None)
            return b'current official source'
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(upstream, 'request', side_effect=response):
                hashes = upstream.download_source(value, Path(directory) / 'source')
            self.assertEqual(set(hashes), set(upstream.SOURCE_FILES))
            upstream.verify_source(Path(directory) / 'source', hashes)

    @unittest.skipUnless(os.name == 'posix', 'private runtime modes and symlink extraction need POSIX')
    def test_prepare_latest_switch_is_atomic_and_failed_update_keeps_previous(self):
        value = self.resolve(self.release())
        archive = io.BytesIO()
        with tarfile.open(fileobj=archive, mode='w:xz') as package:
            item = tarfile.TarInfo('bin/bash')
            item.size = 5
            package.addfile(item, io.BytesIO(b'guest'))
        def asset(_record, destination):
            destination.write_bytes(archive.getvalue())
        def sources(_record, directory):
            directory.mkdir(mode=0o700)
            hashes = {}
            for name in upstream.SOURCE_FILES:
                (directory / name).write_bytes(b'current source')
                hashes[name] = hashlib.sha256(b'current source').hexdigest()
            return hashes
        with tempfile.TemporaryDirectory() as temporary:
            data = Path(temporary) / 'data'
            with patch.object(prepare, 'resolve_latest', return_value=value), patch.object(prepare, 'download_asset', side_effect=asset), patch.object(prepare, 'download_source', side_effect=sources), patch.object(prepare, 'check_runtime'):
                prepare.prepare(data)
            old = (data / 'runtime-current.json').read_bytes()
            rootfs, _source, record = upstream.current_runtime(data)
            self.assertTrue((rootfs / 'bin/bash').exists())
            self.assertEqual(record['upstreamCommit'], value['upstreamCommit'])
            with patch.object(prepare, 'resolve_latest', side_effect=AssertionError('no automatic update')):
                prepare.prepare(data)
            newer = {**value, 'assetId': 456, 'upstreamCommit': 'c' * 40}
            with patch.object(prepare, 'resolve_latest', return_value=newer), patch.object(prepare, 'download_asset', side_effect=ValueError('transfer failed')), self.assertRaises(ValueError):
                prepare.prepare(data, update=True)
            self.assertEqual((data / 'runtime-current.json').read_bytes(), old)
            self.assertEqual(list((data / 'runtimes').glob('.prepare-*')), [])
            (data / 'runtime-current.json').write_text(json.dumps({'runtime': '../../outside'}))
            with self.assertRaises(ValueError):
                upstream.current_runtime(data)


if __name__ == '__main__':
    unittest.main(verbosity=2)
