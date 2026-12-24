"""Tests of prove.py: python3 spec/tools/test_prove.py. They skip without Z3.

python3 spec/tools/test_prove.py --planted N [--seed S] [--jobs J]    plant N errors of each kind in copies of components, and count what prove.py finds
"""
import ast
import json
import random
import subprocess
import sys
import tempfile
import time
import unittest
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from fractions import Fraction
from pathlib import Path

import prove
import samples
from thspec import ROOT, Component, SpecError, SpecFault

NUMBER = {'unit': '1', 'meaning': 'x'}


def toy(equations, properties=(), domain=(), inputs=('x', 'y'), readings=None, per=None, **more):
    """A component of a few lines."""
    given = {n: dict(NUMBER) for n in inputs}
    for name, index in (per or {}).items():
        given[name] = {**NUMBER, 'per': index}
    made = {n: ({'unit': '1', 'is': i} if isinstance(i, str) else i) for n, i in equations.items()}
    return Component({'id': 'toy', 'inputs': given, 'equations': made, 'outputs': list(made), 'readings': readings or {},
                      'domain': [{'require': r} if isinstance(r, str) else r for r in domain],
                      'properties': [{'name': str(i), 'true': p} if isinstance(p, str) else {'name': str(i), **p} for i, p in enumerate(properties)], **more})


class NoModel:
    """The points of the test in the form of a model."""

    def __init__(self, values):
        self.values = values

    def eval(self, x, model_completion=True):
        return prove.num(self.values[str(x)])


def answers(component, seconds=60, draw=None, tries=60):
    found = []
    prove.Examination(component, found.append, time.time() + seconds, draw, tries).run()
    return found


def results(component, kind):
    return [a['result'] for a in answers(component) if a['kind'] == kind]


UNTRUE = [      # (domain, equation z, property): each of these is false for some allowed input
    ([], 'x * x', 'z >= x'),
    ([], 'x * x', 'z > 0'),
    ([], 'x - y', 'abs(z) == z'),
    (['y != 0'], 'x / y', 'z <= 1 or x > y'),
    (['y > 0'], 'x / y', 'z * y == x + 0.0000001'),
    (['x >= 0'], 'sqrt(x)', 'z <= x'),
    (['x >= 0'], 'x ** 0.5', 'z >= x'),
    (['x > 0'], 'x ** 0.667', 'z ** 3 <= x ** 2'),
    ([], 'floor(x)', 'z == x'),
    ([], 'floor(x)', 'z > x - 0.999'),
    (['x > 0'], 'log(x)', 'z >= 0'),
    (['x > 0'], 'log(x)', 'z <= x - 1.001'),
    ([], 'exp(x)', 'z >= 1.001 + x'),
    (['x <= 1', 'x >= 0'], 'exp(x)', 'z <= 2.7'),
    ([], 'sin(x)', 'z <= x'),
    (['x >= 0', 'x <= 3.15'], 'sin(x)', 'z >= 0'),
    ([], 'cos(x)', 'z > -1'),
    ([], 'atan(x)', 'z < 1.57'),
    (['x >= 0', 'y >= 0'], 'min(x, y)', 'z * z <= x * y - 0.0001 or x == y'),
    (['x > 0'], 'x', {'scale': {'by': '2', 'of': ['x'], 'grows': []}}),
    ([], 'x * x', {'rises': {'by': '1', 'of': ['x']}}),
    ([], 'x * 1.0001', {'shift': {'by': '1', 'of': ['x']}}),
    ([], 'pi()', 'z > 3.14159265358979323847'),
]
LISTS = [       # the same with a list `a`
    ([], 'sum_over(wall, a)', 'z >= 0'),
    ([{'require': 'a >= 0', 'per': 'wall'}], 'sum_over(wall, a)', 'z <= 2 * max_over(wall, a)'),
    ([], 'max_over(wall, a)', 'z == min_over(wall, a)'),
    ([], 'count(wall)', 'z >= 2'),
    ([], 'count(wall)', 'distinct(a)'),
]
TRUE = [        # and these always hold
    ([], 'x * x + 1', 'z > 0'),
    (['y > 0', 'x >= 0', 'x <= y'], 'x / y', 'z <= 1 and z >= 0'),
    ([], 'exp(x)', 'z >= 1 + x and z > 0'),
    (['x > 0'], 'log(x)', 'z <= x - 1'),
    ([], 'floor(x)', 'z <= x and z > x - 1'),
    (['x >= 0'], 'sqrt(x)', 'z * z == x'),
    ([], 'max(x, y) - min(x, y)', 'z == abs(x - y)'),
    ([], '2 * x + 3 * y', {'scale': {'by': '2', 'of': ['x', 'y'], 'grows': ['z']}}),
    ([], '1.8 + exp(x)', {'rises': {'by': '1', 'of': ['x']}}),
]


@unittest.skipUnless(prove.z3, 'Z3 is not installed')
class Proofs(unittest.TestCase):
    def test_untrue_is_never_proved(self):
        for domain, formula, claim in UNTRUE:
            with self.subTest(claim=claim, formula=formula):
                self.assertNotIn('proved', results(toy({'z': formula}, [claim], domain), 'property'))
        for domain, formula, claim in LISTS:
            with self.subTest(claim=claim, formula=formula):
                self.assertNotIn('proved', results(toy({'z': formula}, [claim], domain, (), per={'a': 'wall'}), 'property'))

    def test_the_facts_are_true(self):
        """At many points: the facts about a function, with its real value in a very narrow range, must not contradict each other."""
        rng, z3 = random.Random(7), prove.z3
        whole = {'floor', 'sin', 'cos', 'tan', 'exp', 'atan'}
        for kind, powers in [(k, (None,)) for k in ('exp', 'log', 'sqrt', 'floor', 'sin', 'cos', 'tan', 'atan', 'asin', 'acos')] + [('pow', tuple(map(Fraction, ('1/2', '2/3', '667/1000', '3/2', '-1/2', '1/6'))))]:
            for power in powers:
                for _ in range(25):
                    unknowns, solver, apps = prove.Unknowns(), z3.Solver(), []
                    first = Fraction(rng.choice(('0', '1', '1/2', '3', '-1', '157/100', '314/100', str(round(rng.uniform(-4, 4), 3)))))
                    second = rng.choice((first, -first, 1 / first if first else first, first + Fraction(rng.randint(-9, 9), 1000), Fraction(str(round(rng.uniform(-4, 4), 3)))))
                    points = {}
                    for i, x in enumerate((first, second)):
                        if kind not in whole:
                            x = abs(x) or Fraction(1)
                        if kind in ('asin', 'acos'):
                            x = min(x, Fraction(1)) * rng.choice((1, -1))
                        points[f'x{i}'] = x
                        for one, p in ((kind, power), *((('cos', None),) if kind == 'sin' else (('log', None),) if kind == 'exp' and x > 0 else ())):
                            name = z3.Real(f'x{i}')
                            unknowns.apply(one, name, p)
                            solver.add(name == prove.num(x))
                    apps = list(unknowns.of.values())
                    for _, _, _, _, facts in apps:
                        solver.add(*facts)
                    solver.add(*unknowns.between(apps))
                    solver.add(*unknowns.at_a_point(apps, NoModel(points)))
                    solver.set('timeout', 5000)
                    self.assertNotEqual(z3.unsat, solver.check(), (kind, power, str(first), str(second)))

    def test_true_is_proved(self):
        for domain, formula, claim in TRUE:
            with self.subTest(claim=claim, formula=formula):
                self.assertEqual(['proved'], results(toy({'z': formula}, [claim], domain), 'property'))

    def test_an_exponent_that_moves_too(self):
        # e is 1/2 for x = 1 and 1/3 for x = 9: the power does not stay the same, and it does not only rise
        claim = {'when': 'x == 1', 'scale': {'by': '9', 'of': ['x'], 'outputs': ['z'], 'grows': ['z'], 'grows_by': '3'}}
        found = results(toy({'e': '1 / 2 if x < 5 else 1 / 3', 'z': 'x ** e'}, [claim], ['x > 0']), 'property')
        self.assertNotIn('proved', found)

    def test_operations(self):
        cases = [('x / y', [], 'counterexample'), ('x / y', ['y > 0'], 'proved'), ('x / y if y != 0 else 0', [], 'proved'), ('x / (y - 1)', ['y > 0'], 'counterexample'),
                 ('sqrt(x)', ['x > -0.001'], 'counterexample'), ('log(x)', ['x >= 0'], 'counterexample'), ('asin(x)', ['x > -1', 'x < 1.01'], 'counterexample'),
                 ('x ** (2 / 3)', ['x >= 0'], 'proved'), ('x ** -1', ['x >= 0'], 'counterexample'), ('x ** y', ['x > 0'], 'proved'), ('1 / (1 + exp(x))', [], 'proved')]
        for formula, domain, wanted in cases:
            with self.subTest(formula=formula, domain=domain):
                found = results(toy({'z': formula}, (), domain), 'operation')
                self.assertEqual({wanted}, set(found))

    def test_table(self):
        table = {'T': {'by': ['n'], 'unit': '1', 'values': {'1': '5', '2': ''}}}
        self.assertEqual(['counterexample'], results(toy({'z': 'T[x]'}, (), ['x == 1 or x == 2'], tables=table), 'operation'))
        self.assertEqual(['proved'], results(toy({'z': 'T[x]'}, (), ['x == 1'], tables=table), 'operation'))

    def test_cases(self):
        gap = [a for a in answers(toy({'z': '1 if x < 5 else 2 if x > 5 else 0'})) if a['result'] == 'finding']
        self.assertEqual(['limit'], [a['kind'] for a in gap])
        dead = [a for a in answers(toy({'z': '1 if x < 5 else 2 if x < 4 else 3'})) if a['result'] == 'finding']
        self.assertEqual(['branch'], [a['kind'] for a in dead])
        for harmless in ('1 if x < 5 else 2', '1 if x > 0 else 2 if x == 0 else 3', '1 if x < 5 else 2 if x < 7 else 3'):
            self.assertNotIn('finding', [a['result'] for a in answers(toy({'z': harmless}))])
        implied = [a['what'] for a in answers(toy({'z': 'x'}, (), ['x > 1', 'x > 0'])) if a['kind'] == 'rule' and a['result'] == 'finding']
        self.assertEqual(['x > 0'], implied)
        self.assertIn('finding', results(toy({'z': 'x'}, [{'when': 'x < 0', 'true': 'z == x'}], ['x > 1']), 'when'))

    def test_nothing_is_proved_of_nothing(self):
        found = answers(toy({'z': 'sum_over(wall, a)'}, ['z > 5'], ['count(wall) >= 20'], (), per={'a': 'wall'}))
        self.assertEqual([('input', 'finding')], [(a['kind'], a['result']) for a in found])

    def test_a_property_that_never_applies_is_not_proved(self):
        for when, wanted in (('x > 5 and x < 4', 'not proved'), ('x > 5', 'proved')):
            found = answers(toy({'z': 'x'}, [{'when': when, 'true': 'z > 5'}]))
            self.assertEqual([wanted], [a['result'] for a in found if a['kind'] == 'property'])

    def test_a_value_that_is_refused_is_no_dead_branch(self):
        found = answers(toy({'ok': '1 if x > y else 0', 'z': 'x'}, (), ['ok == 1']))
        self.assertNotIn('finding', [a['result'] for a in found if a['kind'] == 'branch'])

    def test_every_option(self):
        readings = {'r': {'chosen': 'a', 'options': {'a': {}, 'b': {'sets': {'z': 'x / y'}}}}}
        found = [a for a in answers(toy({'z': 'x + y'}, readings=readings)) if a['kind'] == 'operation']
        self.assertEqual('proved', found[0]['result'])
        self.assertEqual('the chosen options', found[0]['options'])
        self.assertEqual('b', found[0]['note']['other options']['options']['r'])

    def test_what_is_not_translated_is_not_proved(self):
        balance = {'z': {'unit': '1', 'zero': 'z - x', 'between': ['0', '1'], 'direction': 'rises', 'solvable': 'x > 0.2 and x < 0.8'}}
        self.assertEqual(['proved'], results(toy(balance), 'balance'))
        self.assertEqual(['counterexample'], results(toy({'z': {**balance['z'], 'solvable': 'x > -1'}}), 'balance'))

    def test_the_translation_accepts_what_thspec_calculates(self):
        for name in ('season-of-the-day', 'generation-control', 'tank-draw', 'heat-pump-in-an-hour', 'solar-loop', 'zone-air-balance', 'ground-duct'):
            component, rng = Component.load(name), random.Random(3)
            done = 0
            while done < 2:
                given = samples.of(name).draw(rng)
                options = {key: rng.choice(list(r['options'])) for key, r in component.readings.items()} if done else {}
                try:
                    self.assertIsNot(False, prove.agrees(component, given, options), name)
                except (SpecError, SpecFault):
                    continue
                done += 1


class WithoutZ3(unittest.TestCase):
    def test_it_says_so(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'z3.py').write_text('raise ImportError', encoding='utf8')
            run = subprocess.run([sys.executable, str(ROOT / 'tools' / 'prove.py'), 'legal-time'], env={'PYTHONPATH': folder}, capture_output=True, text=True, check=False)
        self.assertEqual(1, run.returncode)
        self.assertIn('needs Z3', run.stderr)


# --- Planted errors ------------------------------------------------------------------------------------------------------------------
OTHER = {ast.Lt: ast.Gt, ast.LtE: ast.Gt, ast.Gt: ast.Lt, ast.GtE: ast.Lt}
SWAPPED = {ast.Lt: ast.LtE, ast.LtE: ast.Lt, ast.Gt: ast.GtE, ast.GtE: ast.Gt}
WIDER = {ast.Gt: ast.GtE, ast.Lt: ast.LtE}


def simple(test):
    return isinstance(test, ast.Compare) and len(test.ops) == 1 and type(test.ops[0]) in OTHER


def plants(component):
    """Every error of these kinds that this component can have: (kind, equation or number of the rule, formula with the error)."""
    chosen = {n for r in component.readings.values() for n in (r['options'][r['chosen']].get('sets') or {})}
    for name, item in component.data['equations'].items():
        if 'is' not in item or name in chosen:
            continue
        text = ' '.join(item['is'].split())
        count = sum(isinstance(n, ast.IfExp) for n in ast.walk(ast.parse(text, mode='eval')))
        for k in range(count):
            for kind in ('gap between < and <=', 'removed guard', 'unreachable branch', 'limits in the wrong order'):
                tree = ast.parse(text, mode='eval')
                node = [n for n in ast.walk(tree) if isinstance(n, ast.IfExp)][k]
                if kind == 'gap between < and <=' and simple(node.test) and item['unit'] != 'choice':
                    strict = ast.Compare(node.test.left, [OTHER[type(node.test.ops[0])]()], node.test.comparators)
                    if isinstance(node.test.ops[0], (ast.LtE, ast.GtE)):
                        node.test = ast.Compare(node.test.left, [ast.Lt() if isinstance(node.test.ops[0], ast.LtE) else ast.Gt()], node.test.comparators)
                    node.orelse = ast.IfExp(strict, node.orelse, ast.Constant(0))
                elif kind == 'removed guard' and any(isinstance(n, ast.Div) or isinstance(n, ast.Name) and n.id in ('log', 'sqrt') for n in ast.walk(node.body)) and isinstance(node.test, ast.Compare):
                    node.test = ast.Compare(ast.Constant(1), [ast.Eq()], [ast.Constant(1)])
                elif kind == 'unreachable branch' and isinstance(node.test, ast.Compare):
                    node.orelse = ast.IfExp(node.test, ast.BinOp(node.body, ast.Mult(), ast.Constant(2)) if item['unit'] != 'choice' else node.body, node.orelse)
                elif kind == 'limits in the wrong order' and simple(node.test) and isinstance(node.orelse, ast.IfExp) and simple(node.orelse.test) and \
                        ast.unparse(node.test.left) == ast.unparse(node.orelse.test.left) and type(node.test.ops[0]) is type(node.orelse.test.ops[0]):
                    node.test.comparators, node.orelse.test.comparators = node.orelse.test.comparators, node.test.comparators
                else:
                    continue
                yield kind, name, ast.unparse(ast.fix_missing_locations(tree))
        for k in range(sum(isinstance(n, ast.BinOp) and isinstance(n.op, (ast.Add, ast.Sub)) for n in ast.walk(ast.parse(text, mode='eval')))):
            tree = ast.parse(text, mode='eval')
            node = [n for n in ast.walk(tree) if isinstance(n, ast.BinOp) and isinstance(n.op, (ast.Add, ast.Sub))][k]
            node.op = ast.Sub() if isinstance(node.op, ast.Add) else ast.Add()
            yield 'plus for minus', name, ast.unparse(tree)
        tree = ast.parse(text, mode='eval')
        for k, n in enumerate(ast.walk(tree)):
            changed = ast.parse(text, mode='eval')
            node = list(ast.walk(changed))[k]
            if isinstance(n, ast.Compare) and type(n.ops[0]) in SWAPPED:
                node.ops[0] = SWAPPED[type(n.ops[0])]()
                yield '<= for < in a formula', name, ast.unparse(changed)
            elif isinstance(n, ast.Constant) and type(n.value) in (int, float) and n.value not in (0, 1):
                node.value = n.value + 1 if type(n.value) is int else round(n.value * 1.1, 6)
                yield 'another number', name, ast.unparse(changed)
    for i, rule in enumerate(component.data.get('domain') or []):
        yield 'removed require', i, None
        tree = ast.parse(' '.join(rule['require'].split()), mode='eval')
        first = next((n for n in ast.walk(tree) if isinstance(n, ast.Compare) and type(n.ops[0]) in WIDER), None)
        if first:
            first.ops[0] = WIDER[type(first.ops[0])]()
            yield 'require with >= for >', i, ast.unparse(tree)
        tree = ast.parse(' '.join(rule['require'].split()), mode='eval')
        if simple(tree.body) and not rule.get('per'):
            tree.body.ops[0] = OTHER[type(tree.body.ops[0])]()
            yield 'require the wrong way round', i, ast.unparse(tree)


def with_error(component, where, text):
    data = json.loads(json.dumps(component.data))
    if isinstance(where, str):
        data['equations'][where]['is'] = text
    elif text is None:
        del data['domain'][where]
    else:
        data['domain'][where]['require'] = text
    return Component(data)


def noticed(job):
    """(kind, component, place, text, 'found' or 'only no longer proved' or 'missed', by which question)."""
    kind, name, where, text = job
    component, draw = Component.load(name), samples.of(name).draw
    before = {(a['kind'], a['what']): a['result'] for a in answers(component, 45, draw, 30)}
    after = answers(with_error(component, where, text), 45, draw, 30)
    rule = component.data['domain'][where]['require'] if not isinstance(where, str) else ''
    old = {k for k, v in before.items() if v in ('finding', 'counterexample')}
    new = [a for a in after if a['result'] in ('finding', 'counterexample') and (a['kind'], a['what']) not in old]
    worse = [a for a in after if a['result'] == 'not proved' and before.get((a['kind'], a['what'])) == 'proved']
    by = Counter(a['kind'] for a in new or worse)
    return kind, name, where if isinstance(where, str) else rule, text, 'found' if new else 'no longer proved' if worse else 'missed', dict(by)


def planted(number, seed, jobs, names=None):
    rng, kinds = random.Random(seed), {}
    for name in names or sorted(p.stem for p in (ROOT / 'components').glob('*.yaml')):
        for kind, where, text in plants(Component.load(name)):
            kinds.setdefault(kind, {}).setdefault(name, []).append((kind, name, where, text))
    chosen = [rng.choice(kinds[kind][name]) for kind in kinds for name in rng.sample(sorted(kinds[kind]), min(number, len(kinds[kind])))]
    with ProcessPoolExecutor(jobs, max_tasks_per_child=1) as pool:
        for row in pool.map(noticed, chosen):
            print(json.dumps(row, ensure_ascii=False), flush=True)
            yield row


if __name__ == '__main__':
    if '--planted' in sys.argv:
        word = lambda key, default: int(sys.argv[sys.argv.index(key) + 1]) if key in sys.argv else default
        count = Counter((row[0], row[4]) for row in planted(word('--planted', 3), word('--seed', 1), word('--jobs', 1)))
        for (kind, result), n in sorted(count.items()):
            print(f'{kind:30} {result:20} {n}')
    else:
        unittest.main()
