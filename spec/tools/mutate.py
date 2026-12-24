"""Plant every small error of a few kinds in a component, one at a time, and report which ones the checks catch.

python3 spec/tools/mutate.py component [--comparisons] [--sample N] [--jobs N]

An error counts as caught by "units" if check() reports it, and by "properties" if a property breaks on random inputs.
"crash" counts errors that leave no result for any random input, so that the first run shows them.
"cases" counts errors that only the independent cases in vectors/<component>.json reveal.
"silent" errors change no output on the random inputs. "missed" errors change a result and nothing here notices: only
a reading of the official text, or a test case from another source, can find those.

A "comparison" error swaps < and <=, or > and >=, in a formula or in the domain. It shows only exactly at the limit, so all
cases in the file are tried, also those of the evaluator, and no random inputs. Without a case that notices it, it is missed. Where
no case can tell the two forms apart, AT_THE_LIMIT in the sampler says why, and the error counts as silent.
--comparisons tries this kind only, which is much faster.
--sample N tries one in N of the wrong names, by far the largest kind, for a quick look at a draft.
--jobs N shares the errors over N processes. The result is the same.
What is missed is listed below the table.
"""
import ast
import functools
import json
import multiprocessing
import random
import sys
from collections import Counter
from fractions import Fraction

import samples
from check import broken_properties, close, flat
from thspec import GIVEN, ROOT, Component, SpecError, SpecFault, names_in, parse, parse_unit, real, words_in


def same(a, b):
    """Whether two exact values are equal and of one kind: a fraction and a decimal are calculated with differently."""
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(map(same, a, b))
    return type(a) is type(b) and a == b


def formulas(item):
    """Every formula of an equation or rule."""
    return [*(item[field] for field in ('require', 'is', 'zero', 'solvable') if field in item), *item.get('between', [])]


class Replayed(Component):
    """A component with one planted error, which calculates only what that error can reach.

    `original` is the component without the error. Each of its runs is kept: a formula with the same text and the same values
    gives the same result for the same inputs, so that result is taken from there. Every value is identical to that of a whole
    calculation, to the last digit.
    An error in an equation or rule shows by its text. `planted` names the function, table or constant that holds the error.
    """

    def __init__(self, data, original=None, planted=None):
        super().__init__(data)
        self.original, self.kept, self.orders = original, {}, {}
        self.seen_units = original.seen_units if original else {}
        self.planted = {planted} - {None}
        while more := {f for f, item in self.scope.functions.items() if words_in(item['is']) & self.planted} - self.planted:
            self.planted |= more

    def run(self, given, options=None):
        """All values, as ever. Afterwards `reached` names all that differs from the run of the original."""
        self.before, self.now, self.reached = self.original.record(given, options) if self.original else {}, {}, set(self.planted)
        env = super().run(given, options)
        self.now['end'] = env
        return env

    def record(self, given, options):
        """What the original gave for these inputs, up to a refusal if there was one: for each label its formulas and its value."""
        key = (json.dumps(options) if options else '', tuple(given), tuple([tuple(v) if isinstance(v, list) else v for v in given.values()]))
        if key not in self.kept:
            try:
                self.run(given, options)
            except (SpecError, SpecFault):
                pass
            self.kept[key] = self.now
        return self.kept[key]

    def start(self, given):
        if 'end' in self.before:
            return {**self.before['end'], **self.constants}
        return super().start(given)

    def steps(self, options=None):
        """All steps, or only those that the error may reach if the original came to an end."""
        some = 'end' in self.before
        key = some, json.dumps(options) if options else ''
        if key not in self.orders:
            steps, reach = super().steps(options), set(self.planted)
            if some:
                old = {name or item['require']: formulas(item) for name, item in self.original.steps(options)}
                every, steps = steps, []
                for name, item in every:
                    texts, label = formulas(item), name or item['require']
                    if texts != old.get(label) or any(words_in(text) & reach for text in texts):
                        steps.append((name, item))
                        reach.add(label)
            self.orders[key] = steps
        return self.orders[key]

    def remembered(self, label, texts, calculate):
        old_texts, old = self.before.get(label, (None, None))
        if texts == old_texts and not any(words_in(text) & self.reached for text in texts):
            return old
        value = calculate()
        self.now[label] = texts, value
        if not same(value, old):
            self.reached.add(label)
        return value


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


def with_value(data, path, value):
    """The same data with one value replaced, or left out if it is None. All the rest is shared: do not change it in place."""
    if path[1:]:
        value = with_value(data[path[0]], path[1:], value)
    return {k: value if k == path[0] else v for k, v in data.items() if k != path[0] or value is not None}


def mutants(component):
    """Every error, as its kind, its label and the component that has it."""
    data, units = component.data, component.units()
    for name, item in component.equations().items():
        field = 'zero' if 'zero' in item else 'is'
        plain = data
        for key, option in component.chosen().items():
            if name in (data['readings'][key]['options'][option].get('sets') or {}):
                plain = with_value(plain, ('readings', key, 'options', option, 'sets', name), None)
        for kind, formula in variants(item[field], units):
            yield kind, f'{name} = {formula}', Replayed(with_value(plain, ('equations', name, field), formula), component)
    for name, item in component.scope.functions.items():
        known = {**units, **{n: parse_unit(u) for n, u in item['of'].items()}}
        for kind, formula in variants(item['is'], {n: known[n] for n in {*item['of'], *item['constants']}}):
            yield kind, f'{name}() = {formula}', Replayed(with_value(data, ('functions', name, 'is'), formula), component, name)
    for name, table in component.scope.tables.items():
        for path in cells(table['values']):
            old = Fraction(functools.reduce(dict.get, path, table['values']))
            new = str(old * Fraction(11, 10) + (old == 0))
            yield 'table', f'{name}[{", ".join(path)}] = {new}', Replayed(with_value(data, ('tables', name, 'values', *path), new), component, name)
    for name, item in (data.get('constants') or {}).items():
        new = str(Fraction(item['value']) * Fraction(11, 10) if Fraction(item['value']) else 1)
        yield 'constant', f'{name} = {new}', Replayed(with_value(data, ('constants', name, 'value'), new), component, name)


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
    chosen = {**component.data, 'equations': component.equations(), 'readings': {}}
    original, functions = Replayed(chosen), chosen.get('functions') or {}
    places = [(name, ('equations', name, 'zero' if 'zero' in item else 'is')) for name, item in chosen['equations'].items()]
    used, texts = {}, [chosen['equations'][name][field] for name, (_, _, field) in places]
    while texts:
        called = {n.func.id for n in ast.walk(parse(texts.pop())) if isinstance(n, ast.Call)}
        for name in sorted(called & functions.keys() - used.keys()):
            used[name] = functions[name]
            texts.append(functions[name]['is'])
    places += [(f'{name}()', ('functions', name, 'is')) for name in used]
    places += [(f'{name} solvable', ('equations', name, 'solvable')) for name, item in chosen['equations'].items() if 'solvable' in item]
    for name, path in places:
        for label, formula in swapped(functools.reduce(dict.get, path, chosen)):
            yield f'{name}: {label}', Replayed(with_value(chosen, path, formula), original, path[1] if path[0] == 'functions' else None)
    rules = chosen.get('domain') or []
    for place, rule in enumerate(rules):
        for label, formula in swapped(rule['require']):
            changed = [*rules[:place], {**rule, 'require': formula}, *rules[place + 1:]]
            yield f'domain: {label}', Replayed({**chosen, 'domain': changed}, original)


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


def notices(case, changed, fits=False):
    """Whether a case fails. `fits` says that it holds in the original: then only what the error reaches is compared."""
    refused = case['expect'] == 'refused'
    try:
        wrong = changed.run(case['given'], case.get('readings'))
    except SpecError:
        return not refused
    except SpecFault:
        return True
    if refused:
        return True
    wanted = {**({} if case.get('origin') == 'evaluator' else case.get('intermediate', {})), **case['expect']}
    return any(far(x, y) for n, v in wanted.items() if not fits or n in changed.reached for x, y in zip(flat(wrong[n]), flat(v)))


def sound(component, given, env):
    """Whether every property holds in the component itself. Then only those that an error reaches need another look."""
    try:
        return not broken_properties(component, given, env=env)
    except (SpecError, SpecFault):
        return False


def first(cases, test):
    """Whether any case passes the test. That case then goes to the front: it will often notice the next error too."""
    for place, case in enumerate(cases):
        if test(*case):
            cases.insert(0, cases.pop(place))
            return True
    return False


def judge(component, changed, draws, independent=()):
    """`draws` holds random inputs, the right values and whether these keep every property. The order of the cases does not matter."""
    if not runs_in_order(changed) or any('unit' in f or 'index' in f or 'per ' in f for f in changed.check()):
        return 'units'
    seen = Counter()

    def breaks(given, right, whole):
        try:
            wrong = changed.run(given)
            seen['differs'] += any(not close(wrong[n], right[n]) for n in component.data['outputs'])
            return bool(broken_properties(changed, given, env=wrong, reached=changed.reached if whole else None))
        except (SpecError, SpecFault):
            seen['crashes'] += 1
            return False
    if first(draws, breaks):
        return 'properties'
    if seen['crashes'] == len(draws):
        return 'crash'
    if first(independent, lambda case, fits: notices(case, changed, fits)):
        return 'cases'
    return 'missed' if seen['differs'] or seen['crashes'] else 'silent'


def share(work, jobs):
    """The results of `work(k)` for k below `jobs`, each in a process of its own."""
    if jobs == 1:
        return [work(0)]
    with multiprocessing.get_context('fork').Pool(jobs) as pool:
        return pool.map(work, range(jobs), chunksize=1)


def option(name, default):
    return int(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default


def main():
    component = Replayed(Component.load(sys.argv[1]).data)
    only = '--comparisons' in sys.argv
    jobs, every = option('--jobs', 1), option('--sample', 1)
    path = ROOT / 'vectors' / f'{component.id}.json'
    cases_on_file = json.loads(path.read_text(encoding='utf8'))['cases'] if path.exists() else []
    counts, missed, labels = Counter(), [], set()
    draws, independent = [], []
    if not only:
        rng = random.Random(7)
        while len(draws) < 12:
            given = samples.of(component.id).draw(rng)
            try:
                right = component.run(given)
                draws.append((given, right, sound(component, given, right)))
            except SpecError:
                pass
        independent = [(case, not notices(case, component)) for case in cases_on_file if case['origin'] != 'evaluator']
    # A case with readings follows other formulas than the chosen ones.
    chosen_cases = [(case, not notices(case, component)) for case in cases_on_file if not case.get('readings')]
    reasons = getattr(samples.of(component.id), 'AT_THE_LIMIT', {})

    def errors():
        names_tried = 0
        for kind, label, changed in () if only else mutants(component):
            names_tried += kind == 'wrong name'
            if kind != 'wrong name' or not names_tried % every:
                yield kind, label, changed
        for label, changed in comparisons(component):
            yield 'comparison', label, changed

    global one_share

    def one_share(k):
        """The verdict on every error whose place in the list, divided by `jobs`, leaves k."""
        found = []
        for place, (kind, label, changed) in enumerate(errors()):
            if place % jobs != k:
                continue
            if kind != 'comparison':
                found.append((place, kind, label, judge(component, changed, draws, independent), False))
                continue
            noticed = first(chosen_cases, lambda case, fits: notices(case, changed, fits))
            found.append((place, kind, label, 'cases' if noticed else 'silent' if label in reasons else 'missed', noticed and label in reasons))
        return found

    for _, kind, label, verdict, against in sorted(row for rows in share(run_share, jobs) for row in rows):
        counts[kind, verdict] += 1
        labels |= {label} if kind == 'comparison' else set()
        if verdict == 'missed' or against:
            missed.append(f'{kind}: {label}' + (' is noticed, but AT_THE_LIMIT says that no case can' if against else ''))
    missed += [f'comparison: AT_THE_LIMIT names an unknown one: {label}' for label in reasons if label not in labels]
    verdicts = ('units', 'crash', 'properties', 'cases', 'missed', 'silent')
    if '--sample' in sys.argv:
        print(f'A sample: one in {every} of the wrong names')
    print(f'{"":14}' + ''.join(f'{v:>12}' for v in verdicts))
    for kind in sorted({k for k, _ in counts}):
        print(f'{kind:14}' + ''.join(f'{counts[kind, v]:12}' for v in verdicts))
    print(f'{"total":14}' + ''.join(f'{sum(n for (_, w), n in counts.items() if w == v):12}' for v in verdicts))
    print('\n'.join(missed))


def run_share(k):
    """A process that was forked inside `main` finds its work here."""
    return one_share(k)


if __name__ == '__main__':
    main()
