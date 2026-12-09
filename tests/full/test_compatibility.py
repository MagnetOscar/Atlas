"""Capability/protocol decisions; no files, credentials, writes or live panel."""
import copy
import sys
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'distribution'))
from atlas_full.api import BACKEND_CONTRACT, verify_backend_capabilities
from atlas_full.deploy import deploy, restore, snapshot
from atlas_full.safety import Refused


class ReadOnlyAPI:
    def __init__(self):
        self.methods = list(BACKEND_CONTRACT['requiredMethods'])
        self.public = {'theme': 'default', 'theme_settings': {}}
        self.themes = []
        self.plugins = []
        self.config = {}
        self.calls = []

    def rpc(self, name, params=None):
        self.calls.append(name)
        if name == 'rpc.methods':
            return self.methods
        if name == 'public:getPublicSettings':
            return self.public
        if name == 'admin:listPlugins':
            return self.plugins
        raise AssertionError('No version query or mutation is permitted')

    def rest(self, path, data=None):
        assert path == '/api/admin/theme/list' and data is None
        return self.themes

    def plugin_config(self):
        return self.config


class CompatibilityTests(unittest.TestCase):
    def setUp(self):
        self.api = ReadOnlyAPI()

    def test_compatible_dry_run_never_queries_or_requires_backend_version(self):
        class Bundle:
            manifest = {'commit': 'a' * 40, 'modules': {kind: {'version': '0.4.1'} for kind in ['theme', 'plugin']}}
        self.assertEqual(deploy(self.api, Bundle())['mode'], 'dry-run')
        self.assertNotIn('public:getVersion', self.api.calls)

    def test_every_required_capability_is_checked_before_apply_or_rollback(self):
        for method in BACKEND_CONTRACT['requiredMethods']:
            with self.subTest(method=method):
                self.api.methods = [m for m in BACKEND_CONTRACT['requiredMethods'] if m != method]
                self.api.calls = []
                with self.assertRaisesRegex(Refused, 'missing-native-management-capability'):
                    deploy(self.api, None, apply=True)
                self.assertEqual(self.api.calls, ['rpc.methods'])
                self.api.calls = []
                with self.assertRaisesRegex(Refused, 'missing-native-management-capability'):
                    restore(self.api, None, None, None)
                self.assertEqual(self.api.calls, ['rpc.methods'])

    def test_malformed_or_oversized_capability_discovery_is_not_repaired(self):
        for methods in [None, {}, 'admin:setPluginEnabled', [None], [1], ['x'] * 10001]:
            with self.subTest(methods=type(methods).__name__):
                self.api.methods = methods
                with self.assertRaisesRegex(Refused, 'invalid-native-capability-response'):
                    verify_backend_capabilities(self.api)

    def test_native_read_shapes_cannot_be_assumed_from_method_names(self):
        for attribute, values in [('public', [None, {}, {'theme': 'Atlas', 'theme_settings': []}]), ('themes', [None, {}, [None], [{'short': 'Atlas', 'version': 42}]]), ('plugins', [None, {}, [False], [{'short': 'enhanced-route-probe', 'version': '0.4.1', 'enabled': 'true'}]])]:
            for value in values:
                with self.subTest(attribute=attribute, value=value):
                    api = ReadOnlyAPI()
                    setattr(api, attribute, copy.deepcopy(value))
                    with self.assertRaises(Refused):
                        snapshot(api)
        self.api.plugins = [{'short': 'enhanced-route-probe', 'version': '0.4.1', 'enabled': False}]
        self.api.config = []
        with self.assertRaisesRegex(Refused, 'plugin-configuration'):
            snapshot(self.api)


if __name__ == '__main__':
    unittest.main(verbosity=2)
