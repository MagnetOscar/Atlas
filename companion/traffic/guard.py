#!/usr/bin/env python3
"""Record one reset-aware sample of the designated node's network counters."""

import argparse
import json
from pathlib import Path
import subprocess
import time

from usage_common import counter, read_json, window, write_json

BOUNDARY_TOLERANCE_MS = 2_000
SEED_MAX_AGE_MS = 15 * 60_000


def read_counters(interface):
    net = Path('/sys/class/net') / interface
    boot = Path('/proc/sys/kernel/random/boot_id').read_text().strip()
    index = (net / 'ifindex').read_text().strip()
    up = int((net / 'statistics/tx_bytes').read_text())
    down = int((net / 'statistics/rx_bytes').read_text())
    if (net / 'ifindex').read_text().strip() != index or not counter(up) or not counter(down):
        raise ValueError('Interface changed or its counters cannot be read')
    return {'identity': f'{boot}:{index}', 'rawUp': up, 'rawDown': down}


def advance(config, reading, previous, now):
    start, end = window(config['schedule'], now)
    current = previous if previous else config.get('seed')
    if current and current['measured'] > now:
        raise ValueError('Traffic guard clock moved backward')
    complete = False
    up, down = 0, 0
    if current and current['start'] == start:
        same_interface = current['identity'] == reading['identity']
        forward_up = same_interface and reading['rawUp'] >= current['rawUp']
        forward_down = same_interface and reading['rawDown'] >= current['rawDown']
        use_seed = previous is not None or (forward_up and forward_down and now - current['measured'] <= SEED_MAX_AGE_MS)
        if use_seed:
            up = current['up'] + (reading['rawUp'] - current['rawUp'] if forward_up else reading['rawUp'])
            down = current['down'] + (reading['rawDown'] - current['rawDown'] if forward_down else reading['rawDown'])
            complete = current['complete'] and forward_up and forward_down
    elif previous and previous['end'] == start and previous['identity'] == reading['identity']:
        # At the scheduled boundary capture a new raw baseline. Do not assign
        # the interval spanning both cycles to the new cycle after an outage.
        complete = now - start <= BOUNDARY_TOLERANCE_MS
    if not counter(up + down):
        raise ValueError('Traffic total exceeds the snapshot integer range')
    snapshot = {'schema': 1, 'source': 'node-traffic-guard', 'node': config['node'],
                'start': start, 'end': end, 'measured': now, 'up': up, 'down': down, 'complete': complete}
    return {**reading, **snapshot}, snapshot


def main():
    import fcntl

    parser = argparse.ArgumentParser()
    parser.add_argument('config', type=Path)
    args = parser.parse_args()
    config = read_json(args.config)
    state = Path(config['stateDirectory'])
    with (state / 'sample.lock').open('w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        reading = read_counters(config['interface'])
        now = time.time_ns() // 1_000_000
        ledger, snapshot = advance(config, reading, read_json(state / 'ledger.json'), now)
        write_json(state / 'ledger.json', ledger)
        write_json(state / 'latest.json', snapshot)

    subprocess.run(['/usr/bin/ssh', '-F', '/dev/null', '-T', '-p', str(config['destinationPort']),
                    '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', '-o', 'StrictHostKeyChecking=yes',
                    '-o', 'IdentitiesOnly=yes', '-o', f'UserKnownHostsFile={config["knownHosts"]}',
                    '-i', config['identityFile'], '--', config['destination']],
                   input=json.dumps(snapshot).encode(), check=True, timeout=12)


if __name__ == '__main__':
    main()
