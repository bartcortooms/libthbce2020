"""Plant every small error of a few kinds in a component, one at a time, and report which ones the checks catch.

python3 spec/tools/mutate.py component [--list] [--comparisons] [--sample N]

An error counts as caught by "units" if check() reports it, and by "properties" if a property breaks on random inputs.
"crash" counts errors that leave no result for any random input, so that the first run shows them.
"cases" counts errors that only the independent cases in vectors/<component>.json reveal.
"silent" errors change no output on the random inputs. "missed" errors change a result and nothing here notices: only
a reading of the official text, or a test case from another source, can find those.

A "comparison" error swaps < and <=, or > and >=, in a formula or in the domain. It shows only exactly at the limit, so all
cases in the file are tried, also those of the evaluator, and no random inputs. Without a case that notices it, it is missed. Where
no case can tell the two forms apart, AT_THE_LIMIT in the sampler says why, and the error counts as silent.
--comparisons tries this kind only, which is much faster, and always lists what is missed.
--sample N tries one in N of the wrong names, by far the largest kind, for a quick look at a draft.
"""
import ast
import copy
import json
import random
import sys
from collections import Counter
from fractions import Fraction

import samples
from check import broken_properties, close, flat
from thspec import GIVEN, ROOT, Component, SpecError, SpecFault, names_in, parse, parse_unit, real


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
            printed = node.id
            for other in units:
                if other != printed and units[other] == units[printed]:
                    tree, node = fresh()
                    node.id = other
                    yield 'wrong name', ast.unparse(tree)


def cells(values, path=()):
    for key, value in values.items():
        if isinstance(value, dict):
            yield from cells(value, (*path, key))
        else:
            yield (*path, key)


def mutants(component):
    units = component.units()
    for name, item in component.equations().items():
        field = 'zero' if 'zero' in item else 'is'
        for kind, formula in variants(item[field], units):
            data = copy.deepcopy(component.data)
            data['equations'][name][field] = formula
            for key, option in component.chosen().items():
                (data['readings'][key]['options'][option].get('sets') or {}).pop(name, None)
            yield kind, f'{name} = {formula}', data
    for name, item in component.scope.functions.items():
        known = {**units, **{n: parse_unit(u) for n, u in item['of'].items()}}
        for kind, formula in variants(item['is'], {n: known[n] for n in {*item['of'], *item['constants']}}):
            data = copy.deepcopy(component.data)
            data['functions'][name]['is'] = formula
            yield kind, f'{name}() = {formula}', data
    for name, table in component.scope.tables.items():
        for path in cells(table['values']):
            data = copy.deepcopy(component.data)
            row = data['tables'][name]['values']
            for key in path[:-1]:
                row = row[key]
            row[path[-1]] = str(Fraction(row[path[-1]]) * Fraction(11, 10) + (Fraction(row[path[-1]]) == 0))
            yield 'table', f'{name}[{", ".join(path)}] = {row[path[-1]]}', data
    for name, item in (component.data.get('constants') or {}).items():
        data = copy.deepcopy(component.data)
        data['constants'][name]['value'] = str(Fraction(item['value']) * Fraction(11, 10) if Fraction(item['value']) else 1)
        yield 'constant', f'{name} = {data["constants"][name]["value"]}', data


SWAPS = {ast.Lt: ast.LtE, ast.LtE: ast.Lt, ast.Gt: ast.GtE, ast.GtE: ast.Gt}


def swapped(text):
    """Every formula with one comparison swapped, after a label that shows which."""
    for index, node in enumerate(ast.walk(parse(text))):
        for place in range(len(node.ops) if isinstance(node, ast.Compare) else 0):
            tree = parse(text)
            node = list(ast.walk(tree))[index]
            printed = ast.unparse(node)
            if type(node.ops[place]) in SWAPS:
                node.ops[place] = SWAPS[type(node.ops[place])]()
                yield f'{printed} -> {ast.unparse(node)}', ast.unparse(tree)


def comparisons(component):
    """Every swap in the chosen formulas, in the functions that they use, and in the domain."""
    chosen = copy.deepcopy(component.data)
    chosen['equations'] = component.equations()
    chosen['readings'] = {}
    places = [(name, chosen['equations'][name], 'zero' if 'zero' in item else 'is') for name, item in chosen['equations'].items()]
    functions = chosen.get('functions') or {}
    used, texts = {}, [item[field] for _, item, field in places]
    while texts:
        called = {n.func.id for n in ast.walk(parse(texts.pop())) if isinstance(n, ast.Call)}
        for name in sorted(called & functions.keys() - used.keys()):
            used[name] = functions[name]
            texts.append(functions[name]['is'])
    places += [(f'{name}()', item, 'is') for name, item in used.items()]
    places += [(f'{name} solvable', item, 'solvable') for name, item in chosen['equations'].items() if 'solvable' in item]
    places += [('domain', item, 'require') for item in chosen.get('domain') or []]
    for name, item, field in places:
        printed = item[field]
        for label, formula in swapped(printed):
            item[field] = formula
            yield f'{name}: {label}', Component(copy.deepcopy(chosen))
        item[field] = printed


def runs_in_order(component):
    known = {n for s in GIVEN for n in (component.data.get(s) or {})}
    for name, item in component.equations().items():
        if names_in(item.get('is') or item['zero']) - known - {name if 'zero' in item else None} - set(component.scope.tables):
            return False
        known.add(name)
    return True


def far(found, wanted):
    if isinstance(wanted, str):
        return found != wanted
    return abs(float(real(found)) - wanted) > 1e-8 * max(1, abs(wanted))


def notices(case, changed):
    refused = case['expect'] == 'refused'
    try:
        wrong = changed.run(case['given'], case.get('readings'))
    except SpecError:
        return not refused
    except SpecFault:
        return True
    return refused or any(far(x, y) for n, v in {**({} if case.get('origin') == 'evaluator' else case.get('intermediate', {})), **case['expect']}.items() for x, y in zip(flat(wrong[n]), flat(v)))


def judge(component, data, cases, truth, independent=()):
    changed = Component(data)
    if not runs_in_order(changed) or any('unit' in f or 'index' in f or 'per ' in f for f in changed.check()):
        return 'units'
    differs, crashes = False, 0
    for given, right in zip(cases, truth):
        try:
            wrong = changed.run(given)
            differs = differs or any(not close(wrong[n], right[n]) for n in component.data['outputs'])
            if broken_properties(changed, given, env=wrong):
                return 'properties'
        except (SpecError, SpecFault):
            differs = True
            crashes += 1
    if crashes == len(cases):
        return 'crash'
    if any(notices(case, changed) for case in independent):
        return 'cases'
    return 'missed' if differs else 'silent'


if __name__ == '__main__':
    Component.memory = {}
    component = Component.load(sys.argv[1])
    only = '--comparisons' in sys.argv
    path = ROOT / 'vectors' / f'{component.id}.json'
    cases_on_file = json.loads(path.read_text(encoding='utf8'))['cases'] if path.exists() else []
    counts, missed = Counter(), []
    if not only:
        rng, cases, truth = random.Random(7), [], []
        while len(cases) < 12:
            given = samples.of(component.id).draw(rng)
            try:
                truth.append(component.run(given))
                cases.append(given)
            except SpecError:
                pass
        independent = [case for case in cases_on_file if case['origin'] != 'evaluator']
        every = int(sys.argv[sys.argv.index('--sample') + 1]) if '--sample' in sys.argv else 1
        names_tried = 0
        for kind, label, data in mutants(component):
            names_tried += kind == 'wrong name'
            if kind == 'wrong name' and names_tried % every:
                continue
            verdict = judge(component, data, cases, truth, independent)
            counts[kind, verdict] += 1
            if verdict == 'missed':
                missed.append(f'{kind}: {label}')
    # A case with readings follows other formulas than the chosen ones.
    chosen_cases = [case for case in cases_on_file if not case.get('readings')]
    reasons, labels = getattr(samples.of(component.id), 'AT_THE_LIMIT', {}), set()
    for label, changed in comparisons(component):
        reason = reasons.get(label)
        labels.add(label)
        found = any(notices(case, changed) for case in chosen_cases)
        verdict = 'cases' if found else 'silent' if reason else 'missed'
        counts['comparison', verdict] += 1
        if verdict == 'missed' or (found and reason):
            missed.append(f'comparison: {label}' + (' is noticed, but AT_THE_LIMIT says that no case can' if found else ''))
    missed += [f'comparison: AT_THE_LIMIT names an unknown one: {label}' for label in reasons if label not in labels]
    verdicts = ('units', 'crash', 'properties', 'cases', 'missed', 'silent')
    if '--sample' in sys.argv:
        print(f'A sample: one in {every} of the wrong names')
    print(f'{"":14}' + ''.join(f'{v:>12}' for v in verdicts))
    for kind in sorted({k for k, _ in counts}):
        print(f'{kind:14}' + ''.join(f'{counts[kind, v]:12}' for v in verdicts))
    print(f'{"total":14}' + ''.join(f'{sum(n for (_, w), n in counts.items() if w == v):12}' for v in verdicts))
    if only or '--list' in sys.argv:
        print('\n'.join(missed))
