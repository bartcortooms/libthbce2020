"""The check counts of spec/year/checks.json, calculated from the hours of the Rust program. order.py --program compares them, and --write-checks renews them.

A check has a `rule` and the results that it needs in `of`. In a year of `in_year` other results take their place. A list has one value for each group or generation.
"""
import json

from thspec import ROOT

FILE = ROOT / 'year' / 'checks.json'
NOTHING = 1e-6      # less than this is rounding
RULES = {
    'hours above 0': lambda a: sum(x > NOTHING for x in a),
    'hours below 0': lambda a: sum(x < -NOTHING for x in a),
    'hours at 1': lambda a: sum(x == 1 for x in a),
    'starts': lambda a: sum(x > NOTHING and (n == 0 or a[n - 1] <= NOTHING) for n, x in enumerate(a)),
    'sum': sum,
    'kWh': lambda *lists: sum(map(sum, lists)) / 1000,
    'last, in kWh': lambda a, b: (a[-1] - b[-1]) / 1000,
    'hours with the first above 0 and the second at 0': lambda a, b: sum(x > NOTHING and abs(y) <= NOTHING for x, y in zip(a, b)),
    'hours with the first above 0 and the second at 1': lambda a, b: sum(x > NOTHING and y == 1 for x, y in zip(a, b)),
    'hours with the first above 0 and the others at 0': lambda a, *others: sum(x[0] > NOTHING and all(abs(y) <= NOTHING for y in x[1:]) for x in zip(a, *others)),
    'share of the first while the second is below the third, in %': lambda a, b, c: 100 * sum(x for x, y, z in zip(a, b, c) if y < z) / sum(a),
}


def read():
    return json.loads(FILE.read_text(encoding='utf8'))


def lists_of(check, year):
    """One list of addresses for each value of the check in this year, or None if it is not for this year."""
    if year not in check['values']:
        return None
    of = check.get('in_year', {}).get(year, check['of'])
    return of if isinstance(of[0], list) else [of]


def addresses(data, year):
    return sorted({one for check in data['checks'] for of in lists_of(check, year) or [] for one in of})


def found(data, year, columns):
    """{name of the check: its values}. A list of addresses with | takes the largest of them in each hour. `columns` has the 8760 values of every address."""
    result = {}
    for check in data['checks']:
        for of in lists_of(check, year) or []:
            value = RULES[check['rule']](*(columns[one] for one in of))
            result.setdefault(check['name'], []).append(value)
    return {name: v[0] if len(v) == 1 else v for name, v in result.items()}


def differences(data, year, results):
    faults = []
    for check in data['checks']:
        if check['name'] in results:
            a, b = ([x] if not isinstance(x, list) else x for x in (results[check['name']], check['values'][year]))
            limit = data['tolerance'] if check['rule'] == 'sum' or 'kWh' in check['rule'] or '%' in check['rule'] else 0
            if len(a) != len(b) or any(abs(x - y) > limit for x, y in zip(a, b)):
                faults.append(f'{year}: {check["name"]} is {a} and in checks.json {b}')
    return faults


def columns_of(names, lines):
    """The columns of the rows that the program prints. `a|b` is the largest of a and b."""
    single = sorted({part for name in names for part in name.split('|')})
    rows = [line.split(' ') for line in lines[:8760]]
    each = {name: [float(row[n]) for row in rows] for n, name in enumerate(single)}
    return {name: each[name] if '|' not in name else [max(x) for x in zip(*(each[part] for part in name.split('|')))] for name in names}


def asked(names):
    return 'rows=' + ','.join(sorted({part for name in names for part in name.split('|')}))


def text(data):
    """One check on a few lines."""
    line = lambda check: '  {' + ',\n   '.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in check.items()) + '}'
    head = ''.join(f' {json.dumps(k)}: {json.dumps(v)},\n' for k, v in data.items() if k != 'checks')
    return '{\n' + head + ' "checks": [\n' + ',\n'.join(map(line, data['checks'])) + '\n ]\n}\n'
