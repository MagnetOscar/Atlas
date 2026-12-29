import importlib.util
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

source = Path(__file__).resolve().parents[2] / 'companion/native-traceroute/collector.py'
spec = importlib.util.spec_from_file_location('native_trace', source)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class NativeTraceTests(unittest.TestCase):
    def test_parser_preserves_missing_hops_and_requires_response_for_reachability(self):
        hops, reached = module.parse_trace('1 8.8.8.8 1 ms\n2 *\n30 61.166.150.123 200 ms\n', module.TARGETS['telecom'])
        self.assertTrue(reached)
        self.assertEqual(hops[1], {'ttl': 2, 'ips': [], 'asns': [], 'asnSource': 'none'})
        self.assertEqual(hops[-1]['asns'], [])
        self.assertFalse(module.parse_trace('1 8.8.8.8 1 ms\n', module.TARGETS['telecom'])[1])
        with self.assertRaises(ValueError):
            module.parse_trace('31 *', module.TARGETS['telecom'])
        with self.assertRaises(ValueError):
            module.parse_trace('', '127.0.0.1')

    def test_bulk_asn_does_not_half_close_and_ignores_unrequested_or_unknown_rows(self):
        class Connection:
            output = [b'4134 | 61.166.150.123 | 61.166.0.0/16 | CN | apnic | 2000 | CHINANET\nNA | 8.8.8.8 | NA | US | arin | 2000 | NA\n1 | 1.1.1.1 | x | US | arin | 2000 | WRONG\n', b'']
            def __enter__(self): return self
            def __exit__(self, *args): pass
            def settimeout(self, value): pass
            def sendall(self, value): self.request = value
            def recv(self, size): return self.output.pop(0)
        connection = Connection()
        with patch.object(module.socket, 'create_connection', return_value=connection):
            mapping, queries, failures = module.lookup_asns(['61.166.150.123', '8.8.8.8', '127.0.0.1'])
        self.assertEqual(mapping, {'61.166.150.123': [4134]})
        self.assertEqual((queries, failures), (2, 1))
        self.assertNotIn(b'127.0.0.1', connection.request)
        self.assertLessEqual(len(connection.request), 4096)

    def test_lookup_timeout_stays_unknown(self):
        with patch.object(module.socket, 'create_connection', side_effect=TimeoutError):
            self.assertEqual(module.lookup_asns(['8.8.8.8']), ({}, 1, 1))


if __name__ == '__main__':
    unittest.main()
