"""Resolve official releases at preparation time; no compiled-in release/hash.

The resolved commit and GitHub asset digest bind one preparation transaction.
They record what was installed, not which future version is allowed.
"""
import hashlib
import json
import os
import re
import urllib.parse
import urllib.request
import urllib.error
from pathlib import Path

REPOSITORY = 'ibsgss/TcpQuality'
API = 'https://api.github.com/repos/' + REPOSITORY
SOURCE_FILES = ('runTcpQuality.sh', 'runTcpQuality-core.sh', 'runTcpQuality-rootfs.sh', 'README.md')
OPTIONAL_SOURCE_FILES = ('LICENSE',)
SHA256 = re.compile(r'^[a-f0-9]{64}$')
COMMIT = re.compile(r'^(?!0{40}$)[a-f0-9]{40}$')
ARCHITECTURES = {'x86_64': 'amd64', 'amd64': 'amd64', 'aarch64': 'arm64', 'arm64': 'arm64'}


class OfficialRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parsed = urllib.parse.urlsplit(newurl)
        allowed = {'api.github.com', 'github.com', 'raw.githubusercontent.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'}
        if parsed.scheme != 'https' or parsed.hostname not in allowed or parsed.username or parsed.password:
            raise ValueError('upstream redirected outside official HTTPS delivery')
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def request(url, limit, accept='application/vnd.github+json'):
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != 'https' or parsed.username or parsed.password or parsed.hostname not in ('api.github.com', 'raw.githubusercontent.com', 'github.com'):
        raise ValueError('official HTTPS upstream source required')
    req = urllib.request.Request(url, headers={'Accept': accept, 'User-Agent': 'Atlas-Komari-TcpQuality'})
    with urllib.request.build_opener(OfficialRedirect()).open(req, timeout=90) as response:
        if urllib.parse.urlsplit(response.url).scheme != 'https':
            raise ValueError('insecure upstream redirect')
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError('upstream response exceeds bound')
        return data


def api(path):
    value = json.loads(request(API + path, 2000000))
    if not isinstance(value, dict):
        raise ValueError('invalid official release response')
    return value


def resolve_latest(machine):
    arch = ARCHITECTURES.get(machine.lower())
    if not arch:
        raise ValueError('upstream has no native asset for this architecture')
    release = api('/releases/latest')
    tag = release.get('tag_name')
    if release.get('draft') is not False or release.get('prerelease') is not False or not isinstance(tag, str) or not 1 <= len(tag) <= 160:
        raise ValueError('invalid official latest stable release')
    ref = api('/git/ref/tags/' + urllib.parse.quote(tag, safe='')).get('object', {})
    for _ in range(4):
        if ref.get('type') == 'commit':
            break
        if ref.get('type') != 'tag' or not COMMIT.fullmatch(str(ref.get('sha', ''))):
            raise ValueError('unresolved release source commit')
        ref = api('/git/tags/' + ref['sha']).get('object', {})
    commit = ref.get('sha')
    if ref.get('type') != 'commit' or not isinstance(commit, str) or not COMMIT.fullmatch(commit):
        raise ValueError('invalid official source commit')
    name = 'tcpquality-rootfs-' + arch + '.tar.xz'
    assets = release.get('assets')
    if not isinstance(assets, list) or len(assets) > 200:
        raise ValueError('invalid official release assets')
    selected = [a for a in assets if isinstance(a, dict) and a.get('name') == name]
    if len(selected) != 1:
        raise ValueError('missing or ambiguous native rootfs asset')
    asset = selected[0]
    digest = asset.get('digest', '')
    # GitHub's digest is taken from THIS release, never from a project constant.
    if not isinstance(digest, str) or not digest.startswith('sha256:') or not SHA256.fullmatch(digest[7:]):
        raise ValueError('official release did not provide an asset checksum')
    asset_id, size = asset.get('id'), asset.get('size')
    url = asset.get('browser_download_url')
    expected = 'https://github.com/' + REPOSITORY + '/releases/download/' + urllib.parse.quote(tag, safe='') + '/' + name
    if type(asset_id) is not int or asset_id <= 0 or type(size) is not int or not 1 <= size <= 268435456 or url != expected:
        raise ValueError('invalid official native asset identity')
    return {'schema': 2, 'repository': REPOSITORY, 'release': tag, 'upstreamCommit': commit, 'architecture': arch, 'assetId': asset_id, 'assetName': name, 'assetURL': url, 'sha256': digest[7:], 'bytes': size}


def download_asset(resolved, destination):
    data = request(resolved['assetURL'], resolved['bytes'], 'application/octet-stream')
    if len(data) != resolved['bytes'] or hashlib.sha256(data).hexdigest() != resolved['sha256']:
        raise ValueError('official release asset transfer mismatch; retry release discovery')
    with destination.open('xb') as stream:
        destination.chmod(0o600)
        stream.write(data)


def download_source(resolved, directory):
    directory.mkdir(mode=0o700)
    hashes = {}
    for name in SOURCE_FILES + OPTIONAL_SOURCE_FILES:
        try:
            data = request('https://raw.githubusercontent.com/' + REPOSITORY + '/' + resolved['upstreamCommit'] + '/' + name, 4000000, 'application/octet-stream')
        except urllib.error.HTTPError as error:
            if error.code == 404 and name in OPTIONAL_SOURCE_FILES:
                continue  # Current upstream does not ship this optional file.
            raise
        if not data:
            raise ValueError('empty official source file')
        (directory / name).write_bytes(data)
        (directory / name).chmod(0o600)
        hashes[name] = hashlib.sha256(data).hexdigest()
    return hashes


def verify_source(directory, hashes):
    if not isinstance(hashes, dict) or not set(SOURCE_FILES).issubset(hashes) or not set(hashes).issubset(SOURCE_FILES + OPTIONAL_SOURCE_FILES):
        raise ValueError('incomplete resolved upstream source')
    for name, digest in hashes.items():
        file = directory / name
        if not isinstance(digest, str) or not SHA256.fullmatch(digest) or file.is_symlink() or hashlib.sha256(file.read_bytes()).hexdigest() != digest:
            raise ValueError('prepared upstream source has changed')


def private_json(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        info = os.fstat(fd)
        if info.st_uid != os.getuid() or info.st_mode & 0o077 or info.st_size > 20000:
            raise ValueError('private runtime metadata required')
        return json.loads(os.read(fd, 20001))
    finally:
        os.close(fd)


def current_runtime(data):
    """Resolve an installed snapshot. Old installations remain usable."""
    marker = data / 'runtime-current.json'
    if marker.exists():
        if marker.is_symlink() or marker.stat().st_mode & 0o077:
            raise ValueError('private current runtime marker required')
        record = private_json(marker)
        identity = record.get('runtime')
        if not isinstance(identity, str) or not re.fullmatch(r'[a-f0-9]{40}-[1-9]\d*-[a-f0-9]{12}', identity):
            raise ValueError('invalid prepared runtime identity')
        base = data / 'runtimes' / identity
        if base.is_symlink() or base.resolve().parent != (data / 'runtimes').resolve():
            raise ValueError('runtime outside attachment directory')
        prepared = private_json(base / 'runtime.json')
        if prepared.get('schema') != 2 or prepared.get('repository') != REPOSITORY or not COMMIT.fullmatch(str(prepared.get('upstreamCommit', ''))) or not SHA256.fullmatch(str(prepared.get('sha256', ''))):
            raise ValueError('invalid prepared runtime provenance')
        if prepared['upstreamCommit'] + '-' + str(prepared.get('assetId')) + '-' + prepared['sha256'][:12] != identity:
            raise ValueError('runtime marker and provenance mismatch')
        verify_source(base / 'source', prepared.get('sourceHashes'))
        return base / 'rootfs', base / 'source', prepared
    prepared = private_json(data / 'rootfs-prepared.json')
    if not COMMIT.fullmatch(str(prepared.get('upstreamCommit', ''))) or not SHA256.fullmatch(str(prepared.get('sha256', ''))):
        raise ValueError('invalid legacy runtime provenance')
    return data / 'rootfs', Path(__file__).resolve().parent / 'vendor', prepared
