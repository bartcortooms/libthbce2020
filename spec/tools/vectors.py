"""Write the test cases of a component: python3 spec/tools/vectors.py component [count]
Check that all test cases still follow from the components, in exact arithmetic and in ordinary floating-point numbers:
python3 spec/tools/vectors.py --check [component ...] [--jobs N]

Cases from other origins are kept as they are, and so are calculated cases that follow an option that is not chosen.
"""
import json
import random
import sys
from fractions import Fraction

import fast
import samples
from check import flat
from thspec import ROOT, Component, SpecError, jobs_in, real, side_by_side


def number(value):
    """The nearest double, in lists too. A number in a case is always read back as the decimal that is written."""
    if isinstance(value, list):
        return [number(v) for v in value]
    if isinstance(value, str):
        return value
    value = float(real(value))
    return int(value) if value.is_integer() and abs(value) < 1e15 else value


def plain(value, item):
    """A given value as it is written in a case. A choice stays a word, also when it looks like a number ('44')."""
    if isinstance(value, list):
        return [plain(v, item) for v in value]
    return value if item['unit'] == 'choice' else number(Fraction(value))


def said(name, refused):
    """A chosen case is refused exactly if its name says so. Otherwise a fault in a tool could pass for a rule of the text."""
    return name.startswith('refused') == refused


def sorted_out(case, component):
    """`expect` holds outputs only. What else a reader worked out goes to `intermediate`."""
    if case['expect'] == 'refused':
        return case
    results, outputs = {**case.get('intermediate', {}), **case['expect']}, component.data['outputs']
    rest = {n: v for n, v in results.items() if n not in outputs}
    return {**{k: v for k, v in case.items() if k != 'intermediate'}, 'expect': {n: v for n, v in results.items() if n in outputs},
            **({'intermediate': rest} if rest else {})}


def write(component, count):
    path = ROOT / 'vectors' / f'{component.id}.json'
    old = json.loads(path.read_text(encoding='utf8'))['cases'] if path.exists() else []
    kept = [sorted_out(case, component) for case in old if case['origin'] != 'evaluator' or case.get('readings')]
    if count is None:   # as many as the file has, so that writing it again never loses cases
        count = max(24, sum(case['origin'] == 'evaluator' for case in old))
    rng, cases = random.Random(component.id), []
    for name, given in samples.of(component.id).NAMED.items():
        cases.append((name, given))
    while len(cases) < count:
        given = samples.of(component.id).draw(rng)
        try:
            component.run(given)
            cases.append((f'random-{len(cases) + 1}', given))
        except SpecError:
            pass
    made, items = [], {**component.data['inputs'], **(component.data.get('state') or {})}
    for name, given in cases:
        given = {k: plain(v, items[k]) for k, v in given.items()}
        try:
            values = component.run(given)
        except SpecError as error:
            if not said(name, True):
                raise SystemExit(f'{name} is refused, and its name does not say so: {error}') from error
            made.append({'id': name, 'origin': 'evaluator', 'given': given, 'expect': 'refused'})
            continue
        if not said(name, False):
            raise SystemExit(f'{name} is calculated, and its name says it is refused')
        made.append({'id': name, 'origin': 'evaluator', 'given': given,
                     'expect': {n: number(values[n]) for n in component.data['outputs']},
                     'intermediate': {n: number(values[n]) for n in component.equations() if n not in component.data['outputs']}})
    path.write_text(json.dumps({'component': component.id, 'version': component.data['version'],
                                'absolute': float(component.data['accuracy']['absolute']),
                                **({'relative': True} if component.data['accuracy'].get('relative') == 'yes' else {}),
                                'cases': kept + made}, indent=1, ensure_ascii=False) + '\n', encoding='utf8')
    print(f'{path.relative_to(ROOT.parent)}: {len(kept)} kept, {len(made)} calculated')


def stale(component):
    """The cases on file that the component no longer reproduces, whatever their origin."""
    path = ROOT / 'vectors' / f'{component.id}.json'
    if not path.exists():
        return ['no test cases']
    data = json.loads(path.read_text(encoding='utf8'))
    faults = [] if data['version'] == component.data['version'] else ['made for another version']
    for case in data['cases']:
        for key, option in (case.get('readings') or {}).items():
            if component.readings[key]['options'][option].get('effect') == 'not-calculated':
                faults.append(f'{case["id"]}: follows {key}={option}, which is not calculated')
        try:
            values = component.run(case['given'], case.get('readings'))
        except SpecError:
            values = None
        if case['origin'] == 'evaluator' and not said(case['id'], case['expect'] == 'refused'):
            faults.append(f'{case["id"]}: its name and its result disagree about a refusal')
        if values is None or case['expect'] == 'refused':
            if values is not None or case['expect'] != 'refused':
                faults.append(f'{case["id"]}: a refusal differs')
            continue
        faults += [f'{case["id"]}: {name} is not an output' for name in case['expect'] if name not in component.data['outputs']]
        for name, wanted in {**case.get('intermediate', {}), **case['expect']}.items():
            for x, y in zip(flat(values[name]), flat(wanted), strict=True):
                if (x != y) if isinstance(y, str) else abs(float(real(x)) - y) > data['absolute'] * max(1, abs(y)):
                    faults.append(f'{case["id"]}: {name}')
    return faults


def in_floats(component, data):
    """The cases that ordinary floating-point numbers decide otherwise, or miss by more than the accuracy."""
    faults, made = [], {}
    for case in data['cases']:
        readings = json.dumps(case.get('readings') or {})
        if readings not in made:
            made[readings] = fast.compiled(component, json.loads(readings))
        try:
            found = made[readings](case['given'])
        except fast.Refused:
            found = 'refused'
        if 'refused' in (found, case['expect']):
            if found != case['expect']:
                faults.append(f'{case["id"]}: ' + ('expected a result, in floats refused' if found == 'refused' else 'expected refused, in floats a result'))
            continue
        for name, wanted in case['expect'].items():
            for x, y in zip(flat(found[name]), flat(wanted), strict=True):
                if (x != y) if isinstance(y, str) else abs(x - y) > data['absolute'] * (max(1, abs(y)) if data.get('relative') else 1):
                    faults.append(f'{case["id"]}: {name}: expected {y}, in floats {x}')
    return faults


def on_file(component):
    path = ROOT / 'vectors' / f'{component.id}.json'
    return json.loads(path.read_text(encoding='utf8')) if path.exists() else {'cases': []}


def differences(item):
    component = Component.load(item)
    return stale(component) + in_floats(component, on_file(component))


if __name__ == '__main__':
    if '--check' in sys.argv:
        words, bad = sys.argv[1:], 0
        jobs = jobs_in(words)
        wanted = [ROOT / 'components' / f'{name}.yaml' for name in words if name != '--check'] or sorted((ROOT / 'components').glob('*.yaml'))
        for item, found in zip(wanted, side_by_side(differences, wanted, jobs)):
            bad += bool(found)
            print(f'{item.stem}: ' + ('ok' if not found else '; '.join(found[:10])))
        sys.exit(bool(bad))
    write(Component.load(sys.argv[1]), int(sys.argv[2]) if len(sys.argv) > 2 else None)
