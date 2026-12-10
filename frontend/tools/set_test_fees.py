"""Event fees for testing payments, and back again.

    python tools/set_test_fees.py test      every event costs Rs 1 (real fees are kept in tools/event_fees_real.json)
    python tools/set_test_fees.py restore   put the real fees back from tools/event_fees_real.json

Writes public/Assets/events.json and public/admin-control/events.json. Run  npm run build  afterwards.
"""
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EVENTS = os.path.join(ROOT, 'public', 'Assets', 'events.json')
ADMIN = os.path.join(ROOT, 'public', 'admin-control', 'events.json')
REAL = os.path.join(ROOT, 'tools', 'event_fees_real.json')


def events(d):
    for c in d['events']:
        for dep in c.get('departments', []):
            for e in dep.get('events', []):
                yield e


def main(mode):
    d = json.load(open(EVENTS, encoding='utf-8'))
    if mode == 'test':
        if not os.path.exists(REAL):
            json.dump({e['name']: {'registrationFee': e.get('registrationFee'), 'feeUnit': e.get('feeUnit')} for e in events(d)},
                      open(REAL, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
        for e in events(d):
            e['registrationFee'] = '1'
    elif mode == 'restore':
        real = json.load(open(REAL, encoding='utf-8'))
        for e in events(d):
            if e['name'] in real:
                e['registrationFee'] = real[e['name']]['registrationFee']
    else:
        sys.exit(__doc__)
    json.dump(d, open(EVENTS, 'w', encoding='utf-8'), ensure_ascii=False, indent=4)
    if os.path.isdir(os.path.dirname(ADMIN)):  # old admin-control copy, only if that folder still exists
        shutil.copy(EVENTS, ADMIN)
    print(mode, 'done:', sorted({str(e.get('registrationFee')) for e in events(d)}))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '')
