#!/usr/bin/env python3
"""Bounded Kunming IPv4 ICMP collector for the existing authenticated relay."""
import argparse
import datetime as dt
import fcntl
import ipaddress
import json
import os
from pathlib import Path
import re
import signal
import socket
import subprocess
import time
import urllib.error
import urllib.request

VERSION = '0.4.2'
TARGETS = {'telecom': '61.166.150.123', 'unicom': '221.3.131.11', 'mobile': '211.139.29.150'}
UUID = re.compile(r'^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$', re.I)
JOB = re.compile(r'^[a-f0-9]{48}$')


def stamp():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def private(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        info = os.fstat(fd)
        if info.st_uid != os.getuid() or info.st_mode & 0o077 or info.st_size > 16384:
            raise ValueError('private configuration required')
        return os.read(fd, 16385).decode()
    finally:
        os.close(fd)


def save(path, value):
    temporary = path.with_suffix('.tmp')
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'w') as output:
        json.dump(value, output, ensure_ascii=False)
        output.flush()
        os.fsync(output.fileno())
    os.replace(temporary, path)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError('redirect rejected')


def native(config, action, fields):
    token = private(config['tokenFile']).strip()
    payload = json.dumps({**fields, 'token': token}, separators=(',', ':')).encode()
    if not token or any(char.isspace() for char in token) or len(payload) > 16000:
        raise ValueError('invalid bounded request')
    request = urllib.request.Request(config['panel'] + '/api/enhanced-route-probe/v1/' + action, data=payload,
                                     headers={'Content-Type': 'application/json', 'User-Agent': 'Atlas-Route-Helper/' + VERSION})
    with urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect()).open(request, timeout=10) as response:
        body = response.read(16385)
        if len(body) > 16384:
            raise ValueError('response exceeds bound')
        return json.loads(body)


def parse_trace(text, target):
    if target not in TARGETS.values():
        raise ValueError('fixed Kunming target required')
    hops = []
    seen = set()
    for line in text.splitlines():
        match = re.match(r'^\s*(\d{1,2})\s+(.+)$', line)
        if not match:
            continue
        ttl = int(match[1])
        if not 1 <= ttl <= 30 or ttl in seen:
            raise ValueError('unexpected hop count')
        seen.add(ttl)
        candidates = re.findall(r'(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])', match[2])
        ips = list(dict.fromkeys(str(ipaddress.IPv4Address(ip)) for ip in candidates))
        if len(ips) > 4:
            raise ValueError('too many responses')
        hops.append({'ttl': ttl, 'ips': ips, 'asns': [], 'asnSource': 'none'})
    reached = any(target in hop['ips'] for hop in hops)
    return hops, reached


def lookup_asns(addresses):
    public = sorted({address for address in addresses if ipaddress.ip_address(address).is_global})
    if len(public) > 64:
        raise ValueError('ASN query budget exceeded')
    if not public:
        return {}, 0, 0
    mapping = {}
    try:
        with socket.create_connection(('whois.cymru.com', 43), timeout=5) as connection:
            connection.settimeout(5)
            connection.sendall(('begin\nverbose\n' + '\n'.join(public) + '\nend\n').encode('ascii'))
            output = bytearray()
            deadline = time.monotonic() + 6
            while time.monotonic() < deadline:
                data = connection.recv(4096)
                if not data:
                    break
                output.extend(data)
                if len(output) > 32768:
                    raise ValueError('ASN output exceeds bound')
        for line in output.decode('ascii', errors='replace').splitlines():
            columns = [part.strip() for part in line.split('|')]
            if len(columns) != 7 or columns[1] not in public:
                continue
            asns = columns[0].split()
            if 0 < len(asns) <= 4 and all(value.isdigit() and 0 < int(value) <= 4294967295 for value in asns):
                mapping[columns[1]] = sorted({int(value) for value in asns})
    except (OSError, ValueError):
        mapping = {}
    return mapping, len(public), len(set(public) - set(mapping))


def host_cpu():
    values = [int(value) for value in Path('/proc/stat').read_text().splitlines()[0].split()[1:9]]
    return sum(values[i] for i in (0, 1, 2, 5, 6)) / os.sysconf('SC_CLK_TCK')


def available():
    return next(int(line.split()[1]) * 1024 for line in Path('/proc/meminfo').read_text().splitlines() if line.startswith('MemAvailable:'))


def services():
    return subprocess.check_output(['systemctl', 'show', 'xray.service', 'hysteria-server.service', 'vless-sni.service', 'komari-agent.service', 'node-quota.timer',
                                    '-p', 'Id', '-p', 'LoadState', '-p', 'ActiveState', '-p', 'MainPID', '-p', 'NRestarts'], text=True, timeout=5)


def collect(config):
    before = services()
    started = time.monotonic()
    measured = {'startedAt': stamp(), 'status': 'running', 'businessServicesUnchanged': False}
    cg = Path('/sys/fs/cgroup' + next(line.split(':', 2)[2] for line in Path('/proc/self/cgroup').read_text().splitlines() if line.startswith('0:')))
    cpu_max = (cg / 'cpu.max').read_text().split()
    if cpu_max[0] == 'max' or int(cpu_max[0]) / int(cpu_max[1]) > 0.05001 or int((cg / 'memory.max').read_text()) > 64 * 1024**2:
        raise ValueError('required CPU/memory limits unavailable')

    def usage():
        return int(dict(line.split() for line in (cg / 'cpu.stat').read_text().splitlines())['usage_usec']) / 1e6

    previous = [time.monotonic(), host_cpu(), usage()]
    busy_hits = 0

    def margin():
        nonlocal busy_hits
        now, cpu_now, task_now = time.monotonic(), host_cpu(), usage()
        elapsed = now - previous[0]
        other = max(0, (cpu_now - previous[1] - task_now + previous[2]) / elapsed)
        previous[:] = now, cpu_now, task_now
        busy_hits = busy_hits + 1 if other > 0.2 else 0
        if other > 0.5 or busy_hits >= 3 or available() < 192 * 1024**2 or now - started > 125:
            raise ValueError('business resource margin or time budget reached')

    try:
        time.sleep(1)
        margin()
        native(config, 'register', {'helper_version': VERSION})
        answer = native(config, 'poll', {'helper_version': VERSION})
        job = answer.get('job')
        if job is None:
            return {'status': 'not-due'}
        if answer.get('uuid') != config['uuid'] or job.get('city') != 'kunming' or not JOB.fullmatch(str(job.get('id'))) or not JOB.fullmatch(str(job.get('lease'))) or job.get('targetBinding'):
            raise ValueError('fixed authenticated Kunming lease required')
        if not time.time() * 1000 < job['leaseUntil'] <= time.time() * 1000 + 240000:
            raise ValueError('invalid lease clock')
        carriers, raw = {}, {}
        for carrier, target in TARGETS.items():
            command = ['/usr/bin/traceroute', '-4', '-I', '-n', '-N', '1', '-q', '1', '-w', '1', '-m', '30', '-z', '0.05', target]
            process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, text=True, start_new_session=True,
                                       env={'PATH': '/usr/sbin:/usr/bin:/sbin:/bin', 'LANG': 'C', 'LC_ALL': 'C'})
            begin = time.monotonic()
            try:
                while True:
                    try:
                        text, _ = process.communicate(timeout=1)
                        break
                    except subprocess.TimeoutExpired:
                        margin()
                        if time.monotonic() - begin > 36:
                            raise ValueError('trace timeout')
            finally:
                if process.poll() is None:
                    os.killpg(process.pid, signal.SIGKILL)
                    process.communicate(timeout=3)
            if len(text.encode()) > 65536:
                raise ValueError('trace output exceeds bound')
            hops, reached = parse_trace(text, target)
            status = 'ok' if process.returncode == 0 and reached else 'unknown' if process.returncode == 0 else 'probe-failed'
            carriers[carrier] = {'icmp': {'protocol': 'icmp', 'family': 4, 'direction': 'node-to-cn', 'target': 'kunming-' + carrier,
                                          'collectedAt': stamp(), 'status': status, 'reachedTarget': reached, 'hops': hops}}
            raw[carrier] = text
        mapping, queries, failures = lookup_asns(address for value in carriers.values() for hop in value['icmp']['hops'] for address in hop['ips'])
        for index, value in enumerate(carriers.values()):
            row = value['icmp']
            for hop in row['hops']:
                hop['asns'] = sorted({asn for address in hop['ips'] for asn in mapping.get(address, [])})[:4]
                hop['asnSource'] = 'team-cymru' if hop['asns'] else 'none'
            if row['status'] == 'ok' and not any(hop['asns'] for hop in row['hops']):
                row['status'] = 'unknown'
            row['asnLookup'] = {'enabled': True, 'queries': queries if index == 0 else 0, 'cacheHits': 0, 'failures': failures if index == 0 else 0}
        report = {'schema': 2, 'uuid': config['uuid'], 'city': 'kunming', 'collectedAt': stamp(), 'source': 'helper', 'protocols': ['icmp'], 'carriers': carriers}
        accepted = native(config, 'result', {'uuid': config['uuid'], 'job_id': job['id'], 'lease': job['lease'], 'result': report})
        if accepted.get('accepted') is not True:
            raise ValueError('result not accepted')
        save(Path(config['stateDirectory']) / 'latest.json', report)
        save(Path(config['stateDirectory']) / 'raw.json', raw)
        measured['status'] = 'completed'
        return {'status': 'completed', 'at': report['collectedAt'], 'reached': {key: value['icmp']['reachedTarget'] for key, value in carriers.items()}}
    finally:
        measured.update(seconds=round(time.monotonic() - started, 3), cpuSeconds=round(usage(), 4),
                        memoryPeakBytes=int((cg / 'memory.peak').read_text()), businessServicesUnchanged=before == services())
        save(Path(config['stateDirectory']) / 'measurement.json', measured)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--config', required=True, type=Path)
    args = parser.parse_args()
    config = json.loads(private(args.config))
    if set(config) != {'panel', 'uuid', 'tokenFile', 'stateDirectory', 'enabled'} or config['enabled'] is not True or not UUID.fullmatch(config['uuid']):
        raise ValueError('invalid local configuration')
    from urllib.parse import urlsplit
    origin = urlsplit(config['panel'])
    if origin.scheme != 'https' or not origin.hostname or origin.path not in ('', '/') or origin.query or origin.fragment or '@' in origin.netloc:
        raise ValueError('existing HTTPS Agent origin required')
    for field in ('tokenFile', 'stateDirectory'):
        if not Path(config[field]).is_absolute():
            raise ValueError('absolute local paths required')
    config['panel'] = config['panel'].rstrip('/')
    with (Path(config['stateDirectory']) / 'collection.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        print(json.dumps(collect(config)))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(json.dumps({'status': 'failed', 'type': type(error).__name__}))
        raise SystemExit(1) from None
