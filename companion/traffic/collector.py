#!/usr/bin/env python3
"""Collect official OCI egress, receive node snapshots and publish theme assets."""

import argparse
import datetime as dt
import json
import math
import os
from pathlib import Path
import sys
import time
from uuid import UUID

from usage_common import counter, read_json, window, write_json

GUARD_MAX_AGE = 5 * 60_000
OCI_MAX_AGE = 6 * 60 * 60_000


def validation(sample, expected, now, source):
    start, end = window(expected['schedule'], now)
    if not isinstance(sample, dict) or type(sample.get('schema')) is not int or not counter(sample.get('measured')):
        return None
    measured = sample['measured']
    age_limit = GUARD_MAX_AGE if source == 'node-traffic-guard' else OCI_MAX_AGE
    base = {'schema': 1, 'node': expected['node'], 'source': source, 'start': start, 'end': end, 'measured': measured}
    if (any(sample.get(key) != value for key, value in base.items())
            or not start <= measured < end or not -30_000 <= now - measured < age_limit):
        return None
    if source == 'node-traffic-guard':
        up, down, complete = (sample.get(key) for key in ('up', 'down', 'complete'))
        if not counter(up) or not counter(down) or not counter(up + down) or type(complete) is not bool:
            return None
        return {**base, 'up': up, 'down': down, 'complete': complete}
    quantity = sample.get('quantityGb')
    if type(quantity) not in (int, float) or not math.isfinite(quantity) or not 0 <= quantity < 2**53 / 1_000_000_000:
        return None
    return {**base, 'quantityGb': quantity}


def receive(config, host):
    import fcntl

    if host not in config['guards'] or os.environ.get('SSH_ORIGINAL_COMMAND'):
        raise ValueError('This key can only submit a snapshot for its assigned node')
    payload = sys.stdin.buffer.read(4097)
    if len(payload) > 4096:
        raise ValueError('Snapshot is too large')
    now = time.time_ns() // 1_000_000
    data = validation(json.loads(payload), config['guards'][host], now, 'node-traffic-guard')
    if data is None:
        raise ValueError('Invalid snapshot node, period, clock or counters')
    path = Path(config['stateDirectory']) / f'{host}.json'
    with path.with_suffix('.lock').open('w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        previous = read_json(path)
        if previous is None or previous['measured'] < data['measured']:
            write_json(path, data)


def oci_quantity(items, source):
    matched = [row for row in items if row.resource_id in source['vnics'] and row.sku_part_number == source['sku']]
    if not matched:
        return None
    if any(row.unit != 'GB Months' or row.computed_quantity is None for row in matched):
        raise ValueError('Unexpected OCI pricing unit')
    quantity = math.fsum(row.computed_quantity for row in matched)
    if not math.isfinite(quantity) or not 0 <= quantity < 2**53 / 1_000_000_000:
        raise ValueError('Invalid OCI usage quantity')
    return quantity


def collect_oci(config, only):
    import oci

    nodes = config['oracle']
    instance_signer = None
    selected = {only: nodes[only]} if only else nodes
    failed = False
    for host, node in selected.items():
        try:
            sdk_config = {'region': node['region']}
            auth = {}
            if node.get('credentials'):
                sdk_config.update(oci.config.from_file(node['credentials']))
                if sdk_config['tenancy'] != node['tenancy'] or sdk_config['region'] != node['region']:
                    raise ValueError('OCI API credentials do not match the usage source')
            else:
                if instance_signer is None:
                    instance_signer = oci.auth.signers.InstancePrincipalsSecurityTokenSigner()
                auth['signer'] = instance_signer
            client = oci.usage_api.UsageapiClient(sdk_config, **auth, timeout=(4, 15),
                                                 retry_strategy=oci.retry.NoneRetryStrategy())
            now = time.time_ns() // 1_000_000
            start, end = window(node['schedule'], now)
            model = oci.usage_api.models.RequestSummarizedUsagesDetails(
                tenant_id=node['tenancy'], granularity='MONTHLY', query_type='USAGE',
                time_usage_started=dt.datetime.fromtimestamp(start / 1000, dt.timezone.utc),
                time_usage_ended=dt.datetime.fromtimestamp(end / 1000, dt.timezone.utc),
                group_by=['skuPartNumber', 'resourceId'],
            )
            rows = oci.pagination.list_call_get_all_results(client.request_summarized_usages, model).data
            quantity = oci_quantity(rows, node)
            if quantity is None:
                print(f'{host}: waiting for OCI metered rows in the current period', flush=True)
                continue
            sample = {'schema': 1, 'source': 'oci-billed-egress', 'node': node['node'], 'start': start, 'end': end,
                      'measured': now, 'quantityGb': quantity}
            write_json(Path(config['stateDirectory']) / f'{host}.json', sample)
            print(f'{host}: {quantity:.9f} OCI billing GB', flush=True)
        except oci.exceptions.ServiceError as error:
            print(f'{host}: OCI status {error.status} {error.code}', file=sys.stderr, flush=True)
            failed = True
        except Exception as error:
            print(f'{host}: {type(error).__name__}: usage query or local write failed', file=sys.stderr, flush=True)
            failed = True
    return int(failed)


def publish(config):
    output = Path(config['assetsDirectory'])
    if not output.is_dir():
        return
    now = time.time_ns() // 1_000_000
    state = Path(config['stateDirectory'])
    for key, source in (('oracle', 'oci-billed-egress'), ('guards', 'node-traffic-guard')):
        for host, node in config[key].items():
            identity = str(UUID(node['node']))
            data = validation(read_json(state / f'{host}.json'), node, now, source)
            destination = output / f'atlas-quota-{identity}.json'
            if data != read_json(destination) or not destination.exists():
                write_json(destination, data, 0o644)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('config', type=Path)
    parser.add_argument('mode', choices=['oci', 'publish', 'receive'])
    parser.add_argument('node', nargs='?')
    args = parser.parse_args()
    config = read_json(args.config)
    if args.mode == 'receive':
        receive(config, args.node)
    elif args.mode == 'publish':
        publish(config)
    else:
        sys.exit(collect_oci(config, args.node))


if __name__ == '__main__':
    main()
