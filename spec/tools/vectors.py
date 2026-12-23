"""Write the test cases of a component: python3 spec/tools/vectors.py component [count]

Cases from other origins are kept and recalculated only to check them.
"""
import json
import random
import sys

import samples
from thspec import ROOT, Component, SpecError, real


def number(value):
    """The nearest double. A number in a case is always read back as the decimal that is written."""
    value = float(real(value))
    return int(value) if value.is_integer() and abs(value) < 1e15 else value


def write(component, count):
    path = ROOT / 'vectors' / f'{component.id}.json'
    old = json.loads(path.read_text(encoding='utf8'))['cases'] if path.exists() else []
    kept = [case for case in old if case['origin'] != 'evaluator']
    rng, cases = random.Random(component.id), []
    for name, given in samples.NAMED.get(component.id, {}).items():
        cases.append((name, given))
    while len(cases) < count:
        given = samples.DRAW[component.id](rng)
        try:
            component.run(given)
            cases.append((f'random-{len(cases) + 1}', given))
        except SpecError:
            pass
    made = []
    for name, given in cases:
        given = {k: float(v) if str(v).replace('.', '', 1).lstrip('-').isdigit() else v for k, v in given.items()}
        given = {k: int(v) if isinstance(v, float) and v.is_integer() else v for k, v in given.items()}
        try:
            values = component.run(given)
        except SpecError:
            made.append({'id': name, 'origin': 'evaluator', 'given': given, 'expect': 'refused'})
            continue
        made.append({'id': name, 'origin': 'evaluator', 'given': given,
                     'expect': {n: number(values[n]) for n in component.data['outputs']},
                     'intermediate': {n: number(values[n]) for n in component.equations() if n not in component.data['outputs']}})
    path.write_text(json.dumps({'component': component.id, 'version': component.data['version'],
                                'absolute': float(component.data['accuracy']['absolute']),
                                'cases': kept + made}, indent=1, ensure_ascii=False) + '\n', encoding='utf8')
    print(f'{path.relative_to(ROOT.parent)}: {len(kept)} kept, {len(made)} calculated')


if __name__ == '__main__':
    write(Component.load(sys.argv[1]), int(sys.argv[2]) if len(sys.argv) > 2 else 24)
