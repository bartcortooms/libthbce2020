"""Write the test cases of a component: python3 spec/tools/vectors.py component [count]
Check that all test cases still follow from the components: python3 spec/tools/vectors.py --check

Cases from other origins are kept as they are, and so are calculated cases that follow an option that is not chosen.
"""
import json
import random
import sys
from fractions import Fraction

import samples
from check import flat
from thspec import ROOT, Component, SpecError, real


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


if __name__ == '__main__':
    if '--check' in sys.argv:
        bad = 0
        wanted = [ROOT / 'components' / f'{name}.yaml' for name in sys.argv[1:] if name != '--check']
        for item in wanted or sorted((ROOT / 'components').glob('*.yaml')):
            found = stale(Component.load(item))
            bad += bool(found)
            print(f'{item.stem}: ' + ('ok' if not found else '; '.join(found[:10])))
        sys.exit(bool(bad))
    write(Component.load(sys.argv[1]), int(sys.argv[2]) if len(sys.argv) > 2 else 24)
