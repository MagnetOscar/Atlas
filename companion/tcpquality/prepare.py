#!/usr/bin/env python3
"""Prepare only the private attachment rootfs. Never installs a host service."""
import argparse
import json
import os
import platform
import posixpath
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path
from upstream import resolve_latest, download_asset, download_source, current_runtime

def safe_rootfs_member(member, destination):
    """Rebase guest-absolute links while retaining tarfile's path checks."""
    if member.isdev() or member.isfifo():
        return None
    if member.issym() and member.linkname.startswith('/'):
        member = member.replace(linkname=posixpath.relpath(
            member.linkname.lstrip('/'), posixpath.dirname(member.name) or '.'), deep=False)
    elif member.islnk() and member.linkname.startswith('/'):
        member = member.replace(linkname=member.linkname.lstrip('/'), deep=False)
    return tarfile.data_filter(member, destination)

def check_runtime(rootfs, source):
    if not (rootfs / 'bin/bash').exists():
        raise ValueError('official rootfs lacks bash runtime')
    core = (source / 'runTcpQuality-core.sh').read_text(encoding='utf-8')
    wrapper = (source / 'runTcpQuality-rootfs.sh').read_text(encoding='utf-8')
    # Check the required command/output contract, never a release name.
    required = ['--no-rank-upload', '--parallel', '--count', 'UDP线路', 'IPv4大包', '平均延迟ms', '丢包率(%)']
    if any(value not in core for value in required) or any(value not in wrapper for value in ['--rootfs', '--output', 'TCPQUALITY_RAW_BASE']):
        raise ValueError('upstream command/output protocol changed; existing runtime retained')
    for name in ['runTcpQuality.sh', 'runTcpQuality-core.sh', 'runTcpQuality-rootfs.sh']:
        subprocess.run(['/bin/bash', '-n', str(source / name)], check=True, capture_output=True)


def prepare(data, update=False):
    if not data.is_absolute() or data.is_symlink():
        raise ValueError('absolute private attachment data directory required')
    data.mkdir(mode=0o700, parents=True, exist_ok=True)
    if data.stat().st_mode & 0o077:
        raise ValueError('attachment data directory must be 0700')
    import fcntl
    lock_fd = os.open(data / 'preparation.lock', os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    fcntl.flock(lock_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    try:
        return prepare_locked(data, update)
    finally:
        os.close(lock_fd)


def prepare_locked(data, update):
    if not update and ((data / 'runtime-current.json').exists() or (data / 'rootfs-prepared.json').exists()):
        _rootfs, _source, installed = current_runtime(data)
        print(json.dumps({'rootfsPrepared': True, 'retainedExisting': True, 'upstreamCommit': installed['upstreamCommit'], 'updateCommand': 'prepare.py --data <attachment-data> --update'}))
        return
    resolved = resolve_latest(platform.machine())
    identity = resolved['upstreamCommit'] + '-' + str(resolved['assetId']) + '-' + resolved['sha256'][:12]
    runtimes = data / 'runtimes'
    if runtimes.is_symlink():
        raise ValueError('private runtime directory required')
    runtimes.mkdir(mode=0o700, exist_ok=True)
    if runtimes.stat().st_mode & 0o077:
        raise ValueError('runtime directory must be 0700')
    final = runtimes / identity
    stage = None
    pending_owned = False
    try:
        if not final.exists():
            stage = Path(tempfile.mkdtemp(prefix='.prepare-', dir=runtimes))
            archive = stage / resolved['assetName']
            download_asset(resolved, archive)
            hashes = download_source(resolved, stage / 'source')
            rootfs = stage / 'rootfs'
            rootfs.mkdir(mode=0o700)
            with tarfile.open(archive, 'r:xz') as package:
                total = 0
                for member in package:
                    total += max(0, member.size)
                    if total > 2147483648:
                        raise ValueError('expanded rootfs exceeds bound')
            with tarfile.open(archive, 'r:xz') as package:
                package.extractall(rootfs, filter=safe_rootfs_member)
            check_runtime(rootfs, stage / 'source')
            record = {**resolved, 'sourceHashes': hashes}
            (stage / 'runtime.json').write_text(json.dumps(record, indent=2) + '\n', encoding='utf-8')
            (stage / 'runtime.json').chmod(0o600)
            archive.unlink()
            stage.rename(final)
            stage = None
        pending = data / 'runtime-current.pending'
        if pending.exists() or pending.is_symlink():
            raise ValueError('another runtime activation is pending')
        fd = os.open(pending, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        pending_owned = True
        with os.fdopen(fd, 'w', encoding='utf-8') as stream:
            json.dump({'runtime': identity}, stream)
        # Verify the installed snapshot before atomically selecting it.
        from upstream import verify_source
        record = json.loads((final / 'runtime.json').read_text(encoding='utf-8'))
        verify_source(final / 'source', record['sourceHashes'])
        check_runtime(final / 'rootfs', final / 'source')
        os.replace(pending, data / 'runtime-current.json')
        pending_owned = False
        print(json.dumps({'rootfsPrepared': True, 'release': resolved['release'], 'upstreamCommit': resolved['upstreamCommit'], 'sha256': resolved['sha256'], 'hostPackagesInstalled': False, 'systemdUnitCreated': False}))
    finally:
        if pending_owned:
            pending.unlink()
        if stage is not None and stage.parent == runtimes and stage.name.startswith('.prepare-'):
            shutil.rmtree(stage)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data', type=Path, required=True)
    parser.add_argument('--update', action='store_true', help='resolve official latest stable and atomically switch; retain previous runtime')
    args = parser.parse_args()
    prepare(args.data, args.update)
