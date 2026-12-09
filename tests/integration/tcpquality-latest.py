"""Real official latest preparation in isolated CI; no probes or services."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'companion/tcpquality'))
from prepare import prepare
from upstream import current_runtime


def main():
    with tempfile.TemporaryDirectory(prefix='tq-latest-', dir=ROOT / 'test-results/full') as temporary:
        data = Path(temporary) / 'attachment'
        prepare(data)
        rootfs, source, record = current_runtime(data)
        prefix = [] if os.getuid() == 0 else ['sudo', '-n']
        result = subprocess.run([*prefix, 'chroot', str(rootfs), '/bin/bash', '--version'], check=True, capture_output=True, text=True, timeout=15)
        assert 'bash' in result.stdout.lower()
        help_script = rootfs / 'root/atlas-upstream-help.sh'
        help_script.parent.mkdir(exist_ok=True)
        shutil.copyfile(source / 'runTcpQuality-core.sh', help_script)
        help_result = subprocess.run([*prefix, 'chroot', str(rootfs), '/bin/bash', '/root/atlas-upstream-help.sh', '--help'], check=True, capture_output=True, text=True, timeout=15)
        help_text = help_result.stdout.casefold()
        assert all(flag.casefold() in help_text for flag in ['--no-rank-upload', '--parallel', '--count', 'IPv4', 'udp'])
        report = {'status': 'passed', 'release': record['release'], 'sourceCommit': record['upstreamCommit'], 'rootfsSHA256': record['sha256'], 'architecture': record['architecture'], 'verifiedCurrentReleaseDigest': True, 'sourceAndRootfsPrepared': True, 'upstreamShellSyntax': True, 'guestShellExecuted': True, 'actualLatestCLIHelp': True, 'realProbes': False, 'productionTouched': False}
        (ROOT / 'test-results/tcpquality-latest.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
        print(json.dumps(report))


if __name__ == '__main__':
    main()
