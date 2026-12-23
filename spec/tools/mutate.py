"""Plant every small error of a few kinds in a component, one at a time, and report which ones the checks catch.

python3 spec/tools/mutate.py component [--list]

An error counts as caught by "units" if check() reports it, and by "properties" if a property breaks on random inputs.
"cases" counts errors that only the independent cases in vectors/<component>.json reveal.
"silent" errors change no output on the random inputs. "missed" errors change a result and nothing here notices: only
a reading of the official text, or a test case from another source, can find those.
"""
import ast
import copy
import json
import random
import sys
from collections import Counter
from fractions import Fraction

import samples
from check import broken_properties
from thspec import GIVEN, ROOT, Component, SpecError, names, parse


def variants(text, units):
    """Every formula one small error away from this one."""
    size = len(list(ast.walk(parse(text))))
    for index in range(size):
        def fresh():
            tree = parse(text)
            return tree, list(ast.walk(tree))[index]
        tree, node = fresh()
        if isinstance(node, ast.BinOp):
            swaps = {ast.Add: ast.Sub, ast.Sub: ast.Add, ast.Mult: ast.Div, ast.Div: ast.Mult}
            if type(node.op) in swaps:
                node.op = swaps[type(node.op)]()
                yield 'operator', ast.unparse(tree)
            if isinstance(node.op, (ast.Add, ast.Sub)):
                for keep in ('left', 'right'):
                    tree, node = fresh()

                    class Drop(ast.NodeTransformer):
                        def visit_BinOp(self, n, target=node, side=keep):
                            return getattr(n, side) if n is target else self.generic_visit(n)
                    yield 'dropped term', ast.unparse(Drop().visit(tree))
        elif isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
            node.value = node.value * 2 or 1
            yield 'number', ast.unparse(tree)
        elif isinstance(node, ast.Name) and node.id in units:
            for other in units:
                if other != node.id and units[other] == units[node.id]:
                    tree, node = fresh()
                    node.id = other
                    yield 'wrong name', ast.unparse(tree)


def mutants(component):
    units = component.units()
    for name, item in component.equations().items():
        for kind, formula in variants(item['is'], units):
            data = copy.deepcopy(component.data)
            data['equations'][name]['is'] = formula
            for key, option in component.chosen().items():
                (data['readings'][key]['options'][option].get('sets') or {}).pop(name, None)
            yield kind, f'{name} = {formula}', data
    for name, item in (component.data.get('constants') or {}).items():
        data = copy.deepcopy(component.data)
        data['constants'][name]['value'] = str(Fraction(item['value']) * Fraction(11, 10) if Fraction(item['value']) else 1)
        yield 'constant', f'{name} = {data["constants"][name]["value"]}', data


def runs_in_order(component):
    known = {n for s in GIVEN for n in (component.data.get(s) or {})}
    for name, item in component.equations().items():
        if names(parse(item['is'])) - known:
            return False
        known.add(name)
    return True


def judge(component, data, cases, truth, independent=()):
    changed = Component(data)
    if not runs_in_order(changed) or any('unit' in f for f in changed.check()):
        return 'units'
    differs = False
    for given, right in zip(cases, truth):
        try:
            wrong = changed.run(given)
            differs = differs or any(wrong[n] != right[n] for n in component.data['outputs'])
            if broken_properties(changed, given):
                return 'properties'
        except (SpecError, ZeroDivisionError):
            differs = True
    for case in independent:
        try:
            wrong = changed.run(case['given'], case.get('readings'))
            if any(abs(float(wrong[n] - Fraction(str(v)))) > 1e-9 for n, v in case['expect'].items()):
                return 'cases'
        except (SpecError, ZeroDivisionError):
            return 'cases'
    return 'missed' if differs else 'silent'


if __name__ == '__main__':
    component = Component.load(sys.argv[1])
    rng, cases, truth = random.Random(7), [], []
    while len(cases) < 12:
        given = samples.DRAW[component.id](rng)
        try:
            truth.append(component.run(given))
            cases.append(given)
        except SpecError:
            pass
    path = ROOT / 'vectors' / f'{component.id}.json'
    cases_on_file = json.loads(path.read_text(encoding='utf8'))['cases'] if path.exists() else []
    independent = [case for case in cases_on_file if case['origin'] != 'evaluator']
    counts, missed = Counter(), []
    for kind, label, data in mutants(component):
        verdict = judge(component, data, cases, truth, independent)
        counts[kind, verdict] += 1
        if verdict == 'missed':
            missed.append(f'{kind}: {label}')
    verdicts = ('units', 'properties', 'cases', 'missed', 'silent')
    print(f'{"":14}' + ''.join(f'{v:>12}' for v in verdicts))
    for kind in sorted({k for k, _ in counts}):
        print(f'{kind:14}' + ''.join(f'{counts[kind, v]:12}' for v in verdicts))
    print(f'{"total":14}' + ''.join(f'{sum(n for (_, w), n in counts.items() if w == v):12}' for v in verdicts))
    if '--list' in sys.argv:
        print('\n'.join(missed))
