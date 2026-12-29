from datetime import datetime
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest


sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'companion' / 'traffic'))
from collector import oci_quantity, validation
from guard import advance
from usage_common import window


def stamp(value):
    return int(datetime.fromisoformat(value).timestamp() * 1000)


NODE = '00000000-0000-4000-8000-000000000001'
PPF = {'node': NODE, 'schedule': {'resetDay': 17, 'timeZone': 'Asia/Shanghai', 'hour': 11, 'minute': 37, 'second': 58}}
BOUNDARY = stamp('2027-01-17T03:37:58+00:00')


class TrafficQuotaTests(unittest.TestCase):
    def test_guard_records_two_directions_and_rolls_at_the_official_second(self):
        previous, partial = advance(PPF, {'identity': 'boot:2', 'rawUp': 100, 'rawDown': 200}, None, BOUNDARY - 1000)
        self.assertFalse(partial['complete'])
        baseline, at_boundary = advance(PPF, {'identity': 'boot:2', 'rawUp': 110, 'rawDown': 220}, previous, BOUNDARY)
        self.assertEqual((at_boundary['start'], at_boundary['up'], at_boundary['down']), (BOUNDARY, 0, 0))
        _, next_sample = advance(PPF, {'identity': 'boot:2', 'rawUp': 130, 'rawDown': 250}, baseline, BOUNDARY + 1000)
        self.assertEqual((next_sample['up'], next_sample['down'], next_sample['complete']), (20, 30, True))

    def test_reboot_and_missed_boundary_do_not_claim_coverage(self):
        previous, _ = advance(PPF, {'identity': 'old:2', 'rawUp': 30, 'rawDown': 50}, None, BOUNDARY - 2000)
        reading = {'identity': 'new:2', 'rawUp': 10, 'rawDown': 20}
        _, missed = advance(PPF, reading, previous, BOUNDARY + 5000)
        self.assertFalse(missed['complete'])
        _, rebooted = advance(PPF, reading, previous, BOUNDARY - 1000)
        self.assertEqual((rebooted['up'], rebooted['down'], rebooted['complete']), (10, 20, False))

    def test_publisher_refuses_old_period_and_cross_node_reports(self):
        _, sample = advance(PPF, {'identity': 'boot:2', 'rawUp': 2, 'rawDown': 3}, None, BOUNDARY - 1000)
        self.assertEqual(validation(sample, PPF, BOUNDARY - 1000, 'node-traffic-guard'), sample)
        self.assertIsNone(validation(sample, PPF, BOUNDARY, 'node-traffic-guard'))
        self.assertIsNone(validation({**sample, 'node': 'other'}, PPF, BOUNDARY - 1000, 'node-traffic-guard'))

    def test_oci_only_uses_the_matched_outbound_sku_and_vnic(self):
        target = {'node': NODE, 'vnics': ['vnic-A'], 'sku': 'B88327',
                  'schedule': {'resetDay': 1, 'timeZone': 'UTC', 'hour': 0, 'minute': 0}}
        start = stamp('2027-01-01T00:00:00+00:00')
        self.assertEqual(window(target['schedule'], start)[0], start)
        outbound = SimpleNamespace(resource_id='vnic-A', sku_part_number='B88327', unit='GB Months', computed_quantity=61.59)
        unrelated = SimpleNamespace(resource_id='vnic-B', sku_part_number='B88327', unit='GB Months', computed_quantity=28.01)
        self.assertEqual(oci_quantity([outbound, unrelated], target), 61.59)
        self.assertIsNone(oci_quantity([unrelated], target))
        outbound.unit = 'unexpected'
        with self.assertRaises(ValueError):
            oci_quantity([outbound], target)


if __name__ == '__main__':
    unittest.main()
