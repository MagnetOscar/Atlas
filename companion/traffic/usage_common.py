"""Small shared clock and snapshot helpers for the Atlas collectors."""

import calendar
import datetime as dt
import json
import os
from pathlib import Path
import tempfile
from zoneinfo import ZoneInfo


def window(schedule, now_ms):
    local = dt.datetime.fromtimestamp(now_ms / 1000, ZoneInfo(schedule['timeZone']))

    def boundary(offset):
        year, month = divmod(local.year * 12 + local.month - 1 + offset, 12)
        month += 1
        day = min(schedule['resetDay'], calendar.monthrange(year, month)[1])
        instant = dt.datetime(year, month, day, schedule['hour'], schedule['minute'],
                              schedule.get('second', 0), tzinfo=local.tzinfo)
        return int(instant.timestamp()) * 1000

    current = boundary(0)
    return (current, boundary(1)) if current <= now_ms else (boundary(-1), current)


def counter(value):
    return type(value) is int and 0 <= value < 2**53


def read_json(path):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except FileNotFoundError:
        return None


def write_json(path, document, mode=0o600):
    output = Path(path)
    content = json.dumps(document, separators=(',', ':'), allow_nan=False) + '\n'
    with tempfile.NamedTemporaryFile('w', encoding='utf-8', dir=output.parent,
                                     prefix=f'.{output.name}.', delete=False) as target:
        temporary = Path(target.name)
    try:
        with temporary.open('w', encoding='utf-8') as target:
            target.write(content)
            target.flush()
            os.fsync(target.fileno())
        temporary.chmod(mode)
        os.replace(temporary, output)
    finally:
        temporary.unlink(missing_ok=True)
