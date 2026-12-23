"""Read, check and evaluate a component of the specification (see spec/FORMAT.md).

Numbers are exact fractions, or 60-digit decimals after a root or an exponential.
This evaluator follows the specification literally. It is an oracle, not an engine: clarity over speed.
"""
import ast
import functools
import json
from fractions import Fraction
from pathlib import Path

import mpmath
import yaml

mpmath.mp.dps = 60
ROOT = Path(__file__).resolve().parents[1]


class SpecError(Exception):
    """A refusal, or a formula that means nothing."""


class SpecFault(ArithmeticError):
    """The specification says that something always holds, and here it does not. Never a refusal."""


# --- Units: a scale and exponents of (kg, m, s, K, person, lm). A number is always held in its declared unit. ---
BASE = {'kg': 0, 'm': 1, 's': 2, 'K': 3, 'person': 4, 'lm': 5}


def _unit(scale, **exponents):
    v = [0] * len(BASE)
    for name, power in exponents.items():
        v[BASE[name]] = power
    return Fraction(scale), tuple(Fraction(x) for x in v)


UNITS = {
    '1': _unit(1), 'kg': _unit(1, kg=1), 'g': _unit('1/1000', kg=1), 'm': _unit(1, m=1), 'cm': _unit('1/100', m=1),
    's': _unit(1, s=1), 'h': _unit(3600, s=1), 'K': _unit(1, K=1), 'degC': _unit(1, K=1), 'person': _unit(1, person=1),
    'J': _unit(1, kg=1, m=2, s=-2), 'kJ': _unit(1000, kg=1, m=2, s=-2), 'W': _unit(1, kg=1, m=2, s=-3),
    'kW': _unit(1000, kg=1, m=2, s=-3), 'Wh': _unit(3600, kg=1, m=2, s=-2), 'kWh': _unit(3600000, kg=1, m=2, s=-2),
    'L': _unit('1/1000', m=3), 'Pa': _unit(1, kg=1, m=-1, s=-2), 'lm': _unit(1, lm=1), 'lx': _unit(1, lm=1, m=-2),
}
ONE = _unit(1)
CHOICE = 'choice'


def mul(a, b, sign=1):
    return a[0] * b[0] ** sign, tuple(x + sign * y for x, y in zip(a[1], b[1]))


def power(a, p):
    if p.denominator != 1:
        if a[0] != 1:
            raise SpecError('a fractional power needs a unit without a scale')
        return a[0], tuple(x * p for x in a[1])
    return a[0] ** int(p), tuple(x * p for x in a[1])


@functools.lru_cache(maxsize=2000)
def parse_unit(text):
    if text == 'choice':
        return CHOICE

    def walk(n):
        if isinstance(n, ast.BinOp) and isinstance(n.op, (ast.Mult, ast.Div)):
            return mul(walk(n.left), walk(n.right), 1 if isinstance(n.op, ast.Mult) else -1)
        if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Pow):
            return power(walk(n.left), Fraction(ast.unparse(n.right).strip('()').replace(' ', '')))
        if isinstance(n, ast.Name) and n.id in UNITS:
            return UNITS[n.id]
        if isinstance(n, ast.Constant) and n.value == 1:
            return ONE
        raise SpecError(f'unknown unit {text!r}')
    return walk(ast.parse(text, mode='eval').body)


# --- Expressions -------------------------------------------------------------------------------------------------
FUNCTIONS = {'min', 'max', 'abs', 'sqrt', 'exp', 'log', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'floor', 'pi'}
COMPARE = {ast.Lt: lambda a, b: a < b, ast.LtE: lambda a, b: a <= b, ast.Gt: lambda a, b: a > b,
           ast.GtE: lambda a, b: a >= b, ast.Eq: lambda a, b: a == b, ast.NotEq: lambda a, b: a != b}


@functools.lru_cache(maxsize=20000)
def parsed(source):
    """A shared tree, for reading only. parse() returns one that may be changed."""
    return parse(source)


@functools.lru_cache(maxsize=20000)
def names_in(text):
    return frozenset(names(parse(text)))


def parse(text):
    try:
        return ast.parse(' '.join(str(text).split()), mode='eval')
    except SyntaxError as error:
        raise SpecError(f'cannot parse {text!r}') from error


REDUCE = {'sum_over', 'max_over', 'min_over', 'count'}


# distinct(name) is true if no two values of a list are equal
def names(tree):
    calls = [n for n in ast.walk(tree) if isinstance(n, ast.Call)]
    called = {id(n.func) for n in calls} | {id(n.args[0]) for n in calls if ast.unparse(n.func) in REDUCE}
    return {n.id for n in ast.walk(tree) if isinstance(n, ast.Name) and id(n) not in called}


def literal(node, source):
    return number(source, node.lineno, node.col_offset, node.end_col_offset)


@functools.lru_cache(maxsize=50000)
def number(source, line, start, end):
    """The digits as they stand in the formula: 0.1 is one tenth."""
    return Fraction(source.encode()[start:end].decode())


def real(x):
    return mpmath.mpf(x.numerator) / x.denominator if isinstance(x, Fraction) else x


def both(a, b):
    return (a, b) if isinstance(a, Fraction) and isinstance(b, Fraction) else (real(a), real(b))


class Scope:
    """What a formula can see: the tables, the functions, and which names hold one value per element of an index."""

    def __init__(self, tables=None, functions=None, per=None):
        self.tables, self.functions, self.per = tables or {}, functions or {}, per or {}


def evaluate(text, env, scope=Scope()):
    """The value of a formula. An operation without a result, such as a division by zero, is a refusal."""
    try:
        return calculate(text, env, scope)
    except (ZeroDivisionError, ValueError, OverflowError) as error:
        raise SpecError(f'no result: {" ".join(str(text).split())} ({error})') from error


def calculate(text, env, scope):
    source = ' '.join(str(text).split())

    def walk(n, env=env):
        def go(m):
            return walk(m, env)
        return step(n, env, go)
    within = walk

    def step(n, env, walk):
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)) and not isinstance(n.value, bool):
            return literal(n, source)
        if isinstance(n, ast.Constant):
            return n.value
        if isinstance(n, ast.Name):
            return env[n.id]
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.USub):
            return -walk(n.operand)
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.Not):
            return not walk(n.operand)
        if isinstance(n, ast.BinOp):
            a, b = both(walk(n.left), walk(n.right))
            if isinstance(n.op, ast.Pow):
                if isinstance(b, Fraction) and b.denominator == 1:
                    return a ** int(b)
                value = mpmath.power(real(a), real(b))
                if isinstance(value, mpmath.mpc):
                    raise SpecError(f'no real value: {ast.unparse(n)}')
                return value
            return {ast.Add: lambda: a + b, ast.Sub: lambda: a - b, ast.Mult: lambda: a * b,
                    ast.Div: lambda: a / b}[type(n.op)]()
        if isinstance(n, ast.IfExp):
            return walk(n.body) if walk(n.test) else walk(n.orelse)
        if isinstance(n, ast.BoolOp):
            return all(map(walk, n.values)) if isinstance(n.op, ast.And) else any(map(walk, n.values))
        if isinstance(n, ast.Compare):
            left = walk(n.left)
            for op, item in zip(n.ops, n.comparators):
                right = walk(item)
                a, b = (left, right) if isinstance(left, (str, bool)) else both(left, right)
                if not COMPARE[type(op)](a, b):
                    return False
                left = right
            return True
        if isinstance(n, ast.Subscript):
            table = scope.tables[n.value.id]['values']
            wanted = ast.unparse(n)
            for key in n.slice.elts if isinstance(n.slice, ast.Tuple) else [n.slice]:
                key = walk(key)
                key = str(key) if isinstance(key, Fraction) else key
                if key not in table:
                    raise SpecError(f'{n.value.id} has no entry for {key}')
                table = table[key]
            if not table:
                raise SpecError(f'{wanted}: an empty cell')
            return Fraction(table)
        if isinstance(n, ast.Call) and n.func.id in REDUCE:
            index = n.args[0].id
            size = env['size of ' + index]
            if n.func.id == 'count':
                return Fraction(size)
            values = [within(n.args[1], element(env, scope, index, i)) for i in range(size)]
            if n.func.id == 'sum_over':
                total = Fraction(0)
                for value in values:
                    a, b = both(total, value)
                    total = a + b
                return total
            if not values:
                raise SpecError(f'{ast.unparse(n)}: no element')
            return (max if n.func.id == 'max_over' else min)(values, key=real)
        if isinstance(n, ast.Call) and n.func.id in scope.functions:
            function = scope.functions[n.func.id]
            inner = {k: v for k, v in env.items() if k in scope.functions[n.func.id]['constants']}
            inner.update(zip(function['of'], [walk(a) for a in n.args]))
            return calculate(function['is'], inner, scope)
        if isinstance(n, ast.Call) and n.func.id == 'distinct':
            values = env[n.args[0].id]
            return len(set(values)) == len(values)
        if isinstance(n, ast.Call) and n.func.id in FUNCTIONS:
            args = [walk(a) for a in n.args]
            if n.func.id in ('min', 'max'):
                return (min if n.func.id == 'min' else max)(args, key=real)
            if n.func.id == 'abs':
                return abs(args[0])
            if n.func.id == 'pi':
                return +mpmath.pi
            if n.func.id == 'floor':
                return Fraction(int(mpmath.floor(real(args[0]))))
            value = getattr(mpmath, n.func.id)(real(args[0]))
            if isinstance(value, mpmath.mpc) or not mpmath.isfinite(value):
                raise SpecError(f'no real value: {ast.unparse(n)}')
            return value
        raise SpecError(f'not allowed in a formula: {ast.unparse(n)}')
    return walk(parsed(source).body)


def element(env, scope, index, i):
    """The environment seen by element i: every name held per element becomes its value there."""
    return {name: (value[i] if scope.per.get(name) == index else value) for name, value in env.items()}


def find_root(formula, name, low, high, env, scope, direction=None):
    """Where the formula is zero, to 45 digits. It `rises` or `falls` through zero between the ends, which always enclose the solution.

    Each step takes the straight line between the ends (the Illinois rule), or the middle when that shrinks them too slowly.
    """
    def at(x):
        return real(evaluate(formula, {**env, name: x}, scope))
    a, b = real(low), real(high)
    at_a, at_b = at(a), at(b)
    if at_a == 0 or at_b == 0:
        return a if at_a == 0 else b
    if direction:
        sign = 1 if direction == 'rises' else -1
        if sign * at_a > 0 or sign * at_b < 0:
            # What rounds to the wrong side of zero at an end is a solution at that end. More than that is an error.
            end, value, other = (a, at_a, at_b) if sign * at_a > 0 else (b, at_b, at_a)
            if abs(value) > mpmath.mpf(10) ** -40 * (1 + abs(other)):
                raise SpecFault(f'{name}: `solvable` holds, but the balance does not go through zero as `direction` says')
            return end
    if (at_a > 0) == (at_b > 0):
        raise SpecError(f'{name}: no change of sign between the given ends')
    weight_a, weight_b, moved, slow, width = at_a, at_b, '', 0, abs(b - a)
    while abs(b - a) > (margin := mpmath.mpf(10) ** -45 * (1 + abs(a))):
        x = (a + b) / 2 if slow == 2 else (a * weight_b - b * weight_a) / (weight_b - weight_a)
        x = max(min(a, b) + margin / 2, min(max(a, b) - margin / 2, x))
        value = at(x)
        if value == 0:
            return x
        if (value > 0) == (at_a > 0):
            a, weight_a, weight_b, moved = x, value, weight_b / 2 if moved == 'a' else weight_b, 'a'
        else:
            b, weight_b, weight_a, moved = x, value, weight_a / 2 if moved == 'b' else weight_a, 'b'
        slow, width = (0, abs(b - a)) if abs(b - a) < width / 2 else (slow + 1 if slow < 2 else 0, width)
    return (a + b) / 2


def unit_of(text, units, scope=Scope(), index=None):
    """The unit of a formula. Sums, comparisons and branches must agree in dimension and in scale."""
    source = ' '.join(str(text).split())

    def same(items, where):
        found = [u for u in items if u is not None]
        if any(u != found[0] for u in found):
            raise SpecError(f'units differ in: {ast.unparse(where)}')
        return found[0] if found else None

    def walk(n):
        if isinstance(n, ast.Constant):
            # A bare zero is a zero of any unit; other bare numbers have no unit.
            if isinstance(n.value, str):
                return CHOICE
            return None if n.value == 0 and not isinstance(n.value, bool) else ONE
        if isinstance(n, ast.Name):
            if n.id not in units:
                raise SpecError(f'undeclared name {n.id}')
            if scope.per.get(n.id) not in (None, index):
                raise SpecError(f'{n.id} has a value per {scope.per[n.id]}: use it inside sum_over or in a formula per {scope.per[n.id]}')
            return units[n.id]
        if isinstance(n, ast.UnaryOp):
            return walk(n.operand)
        if isinstance(n, ast.BinOp):
            a, b = walk(n.left), walk(n.right)
            if isinstance(n.op, (ast.Add, ast.Sub)):
                return same([a, b], n)
            if isinstance(n.op, ast.Pow):
                if b != ONE:
                    raise SpecError(f'exponent with a unit: {ast.unparse(n)}')
                if a in (ONE, None):
                    return a
                return power(a, Fraction(evaluate(ast.unparse(n.right), {})))
            return mul(a or ONE, b or ONE, 1 if isinstance(n.op, ast.Mult) else -1)
        if isinstance(n, ast.IfExp):
            walk(n.test)
            return same([walk(n.body), walk(n.orelse)], n)
        if isinstance(n, ast.BoolOp):
            for v in n.values:
                walk(v)
            return ONE
        if isinstance(n, ast.Compare):
            same([walk(n.left), *map(walk, n.comparators)], n)
            return ONE
        if isinstance(n, ast.Subscript):
            table = scope.tables[n.value.id]
            keys = n.slice.elts if isinstance(n.slice, ast.Tuple) else [n.slice]
            if len(keys) != len(table['by']):
                raise SpecError(f'{ast.unparse(n)}: {len(table["by"])} keys expected')
            for key in keys:
                walk(key)
            return parse_unit(table['unit'])
        if isinstance(n, ast.Call) and n.func.id in REDUCE:
            if n.args[0].id not in scope.per.values():
                raise SpecError(f'unknown index in {ast.unparse(n)}')
            if n.func.id != 'count' and n.args[0].id == index:
                raise SpecError(f'{ast.unparse(n)} stands in a formula for one {index}, which sees only its own values')
            return ONE if n.func.id == 'count' else unit_of(ast.unparse(n.args[1]), units, scope, n.args[0].id)
        if isinstance(n, ast.Call) and n.func.id == 'distinct':
            if len(n.args) != 1 or not isinstance(n.args[0], ast.Name) or scope.per.get(n.args[0].id) in (None, index):
                raise SpecError(f'{ast.unparse(n)}: the name of one whole list expected')
            return ONE
        if isinstance(n, ast.Call) and n.func.id in scope.functions:
            function = scope.functions[n.func.id]
            if len(n.args) != len(function['of']):
                raise SpecError(f'{ast.unparse(n)}: {len(function["of"])} arguments expected')
            for given, wanted in zip(n.args, function['of'].values()):
                if walk(given) not in (None, parse_unit(wanted)):
                    raise SpecError(f'units differ in: {ast.unparse(n)}')
            return parse_unit(function['unit'])
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id in FUNCTIONS:
            args = [walk(a) for a in n.args]
            if n.func.id == 'pi':
                return ONE
            if n.func.id in ('min', 'max', 'abs'):
                return same(args, n)
            if n.func.id == 'sqrt':
                return power(args[0] or ONE, Fraction(1, 2))
            if args[0] not in (ONE, None):
                raise SpecError(f'argument with a unit: {ast.unparse(n)}')
            return ONE
        raise SpecError(f'not allowed in a formula: {ast.unparse(n)}')
    return walk(parsed(source).body)


# --- Components --------------------------------------------------------------------------------------------------
GIVEN = ('constants', 'inputs', 'state')


def run_of(item, source):
    """The run of the component `source` that a link takes. `run` is one name, or one for each source that has runs."""
    run = item.get('run')
    return run.get(source) if isinstance(run, dict) else run


class Component:
    # mutate.py sets this to a dictionary: then a formula that gets the same values again is not calculated again.
    memory = None

    def __init__(self, data):
        self.data = data
        self.id = data['id']
        self.readings = data.get('readings') or {}
        per = {name: item['per'] for section in (*GIVEN, 'equations')
               for name, item in (data.get(section) or {}).items() if item.get('per')}
        functions = {name: {**item, 'constants': set(data.get('constants') or {})} for name, item in (data.get('functions') or {}).items()}
        self.scope = Scope(data.get('tables'), functions, per)

    @functools.cached_property
    def surroundings(self):
        """Whatever a formula depends on beside the values of its names."""
        return json.dumps([self.data.get('tables'), self.data.get('functions'), self.data.get('constants'), self.scope.per], sort_keys=True)

    def remembered(self, texts, per, env, calculate):
        """The result of calculate(), which may use nothing but these formulas and the values of their names."""
        if self.memory is None:
            return calculate()
        used = sorted(set().union(*map(names_in, texts)) & env.keys())
        sizes = [name for name in env if name.startswith('size of ')]
        key = (self.surroundings, texts, per, *((n, tuple(env[n]) if isinstance(env[n], list) else env[n]) for n in [*used, *sorted(sizes)]))
        if key not in self.memory:
            if len(self.memory) > 200000:
                self.memory.clear()
            self.memory[key] = calculate()
        return self.memory[key]

    @classmethod
    def load(cls, name):
        path = Path(name) if str(name).endswith('.yaml') else ROOT / 'components' / f'{name}.yaml'
        # BaseLoader keeps every value as text, so 0.1 stays one tenth.
        return cls(yaml.load(path.read_text(encoding='utf8'), Loader=yaml.BaseLoader))

    def links(self):
        """(name, item, component, output) for every input or state that names its source, once for each source. `from: a` means the output of the same name."""
        for section in ('inputs', 'state'):
            for name, item in (self.data.get(section) or {}).items():
                sources = item.get('from') or []
                for link in [sources] if isinstance(sources, str) else sources:
                    source, _, output = link.partition('.')
                    yield name, item, source, output or name

    def broken_link(self, name, item, output, other):
        """What is wrong with one link to the component `other`, or None."""
        runs, run = other.data.get('runs') or {}, run_of(item, other.id)
        if output not in other.data['outputs']:
            return f'{self.id}: {name}: {other.id} has no output {output}'
        if other.units()[output] != parse_unit(item['unit']):
            return f'{self.id}: {name} has another unit in {other.id}'
        if (item.get('collect') or {}).get('sum') == 'run':
            return f'{self.id}: {name} names a run and adds them all up' if run else None
        if runs and run != 'same' and run not in runs:
            return f'{self.id}: {name} must say which run of {other.id} it takes: {", ".join(runs)}'
        if run == 'same' and not set(runs) & set(self.data.get('runs') or {}):
            return f'{self.id}: {name}: {other.id} has no run with the name of one here'
        if run and not runs and (isinstance(item['from'], str) or isinstance(item['run'], dict)):
            return f'{self.id}: {name} names a run, and {other.id} has only one'
        return None

    def chosen(self):
        return {key: reading['chosen'] for key, reading in self.readings.items()}

    def equations(self, options=None):
        """The equations in order, after applying one option for every reading."""
        options = {**self.chosen(), **(options or {})}
        result = {name: dict(item) for name, item in self.data['equations'].items()}
        for key, option in options.items():
            for name, formula in (self.readings[key]['options'][option].get('sets') or {}).items():
                if name not in result:
                    raise SpecError(f'reading {key} sets unknown {name}')
                result[name]['zero' if 'zero' in result[name] else 'is'] = formula
        return result

    def units(self):
        units = {}
        for section in (*GIVEN, 'equations'):
            for name, item in (self.data.get(section) or {}).items():
                if name in units:
                    raise SpecError(f'{name} is declared twice')
                units[name] = parse_unit(item['unit'])
        return units

    def check(self):
        """Every structural fault, as a list of sentences."""
        faults = []

        def attempt(label, action):
            try:
                return action()
            except (SpecError, KeyError, ZeroDivisionError, ValueError) as error:
                faults.append(f'{self.id}: {label}: {error}')

        # Most formulas are the same under every option: each is looked at once.
        seen = {}

        def unit_in(text, index=None):
            if (text, index) not in seen:
                try:
                    seen[text, index] = unit_of(text, units, self.scope, index), None
                except (SpecError, KeyError, ZeroDivisionError, ValueError) as error:
                    seen[text, index] = None, error
            found, error = seen[text, index]
            if error:
                raise error
            return found

        units = attempt('declarations', self.units)
        if units is None:
            return faults
        for key, reading in self.readings.items():
            for field in ('question', 'where', 'options', 'chosen', 'because', 'status'):
                if not reading.get(field):
                    faults.append(f'{self.id}: reading {key} has no {field}')
            if reading.get('chosen') not in (reading.get('options') or {}):
                faults.append(f'{self.id}: reading {key} chooses an option it does not list')
        if faults:
            return faults
        for name, item in self.scope.functions.items():
            known = {**{n: units[n] for n in item['constants']}, **{n: parse_unit(u) for n, u in item['of'].items()}}
            found = attempt(f'function {name}', lambda i=item, k=known: unit_of(i['is'], k, self.scope))
            if found not in (None, parse_unit(item['unit'])):
                faults.append(f'{self.id}: function {name} is declared in {item["unit"]} but its formula gives another unit')
            if not (item.get('eq') and item.get('page')) and not item.get('basis'):
                faults.append(f'{self.id}: function {name} cites neither an equation and page nor a basis')
        for name, item in self.scope.tables.items():
            if not item.get('page') or not item.get('table'):
                faults.append(f'{self.id}: table {name} has no table number or page')
        variants = [{}] + [{key: option} for key, r in self.readings.items() for option in r['options']]
        for options in variants:
            known = {n for s in GIVEN for n in (self.data.get(s) or {})}
            for name, item in (attempt(f'reading {options}', lambda o=options: self.equations(o)) or {}).items():
                if 'zero' in item:
                    # A value defined by a balance: its own name may appear, and its two ends must be known.
                    before = set().union(*map(names_in, [*item['between'], item.get('solvable', '0')])) - known
                    known.add(name)
                    ends = [attempt(name, lambda e=e: unit_in(e)) for e in item['between']]
                    attempt(name, lambda i=item: unit_in(i['zero']))
                    if 'solvable' in item:
                        attempt(f'{name}: solvable', lambda i=item: unit_in(i['solvable']))
                    if item.get('direction', 'rises') not in ('rises', 'falls'):
                        faults.append(f'{self.id}: the direction of {name} is rises or falls')
                    if any(e not in (None, units[name]) for e in ends):
                        faults.append(f'{self.id}: the ends of {name} have another unit')
                    missing = (names_in(item['zero']) - known | before) - set(self.scope.tables)
                    if missing:
                        faults.append(f'{self.id}: {name} uses {", ".join(sorted(missing))} before it is known')
                    continue
                missing = names_in(item['is']) - known - set(self.scope.tables)
                if missing:
                    faults.append(f'{self.id}: {name} uses {", ".join(sorted(missing))} before it is known {options or ""}')
                found = attempt(f'{name} {options or ""}', lambda i=item: unit_in(i['is'], i.get('per')))
                if found is not None and found != units[name]:
                    faults.append(f'{self.id}: {name} is declared in {item["unit"]} but its formula gives another unit {options or ""}')
                known.add(name)
        for name, item in self.data['equations'].items():
            if not (item.get('eq') and item.get('page')) and not item.get('basis'):
                faults.append(f'{self.id}: {name} cites neither an equation and page nor a basis')
        for name in self.data['outputs']:
            if name not in units:
                faults.append(f'{self.id}: output {name} is not defined')
        for rule in self.data.get('domain') or []:
            attempt('domain', lambda r=rule: unit_of(r['require'], units, self.scope, r.get('per')))
        for prop in self.data.get('properties') or []:
            for part in ('zero', 'true', 'when'):
                if part in prop:
                    attempt(f'property {prop["name"]}', lambda p=prop, k=part: unit_of(p[k], units, self.scope, p.get('per')))
            for part in ('shift', 'scale', 'rises'):
                for name in (prop.get(part) or {}).get('of', []):
                    if name not in units:
                        faults.append(f'{self.id}: property {prop["name"]} moves unknown {name}')
        used = set().union(*(names_in(i.get('is') or i['zero']) for o in variants for i in self.equations(o).values()),
                           *(names_in(i['is']) for i in self.scope.functions.values()),
                           *(names_in(r['require']) for r in self.data.get('domain') or []),
                           *(names_in(e) for i in self.data['equations'].values() for e in [*i.get('between', []), i.get('solvable', '0')]))
        for section in GIVEN:
            for name in self.data.get(section) or {}:
                if name not in used:
                    faults.append(f'{self.id}: {name} is declared and never used')
        return faults

    def read(self, name, item, value):
        """One given value as exact numbers, choices as text, and one entry per element where the name has an index."""
        if item.get('per'):
            if not isinstance(value, list):
                raise SpecError(f'{name} needs a list')
            return [self.read(name, {**item, 'per': None}, v) for v in value]
        if item['unit'] == 'choice':
            if value not in item['one_of']:
                raise SpecError(f'outside the domain: {name} = {value}')
            return value
        return value if isinstance(value, Fraction) else Fraction(str(value))

    def run(self, given, options=None):
        """All values for one set of inputs. Raises SpecError outside the domain."""
        env = {name: Fraction(item['value']) for name, item in (self.data.get('constants') or {}).items()}
        for section in ('inputs', 'state'):
            for name, item in (self.data.get(section) or {}).items():
                env[name] = value = self.read(name, item, given[name])
                if item.get('per') and env.setdefault('size of ' + item['per'], len(value)) != len(value):
                    raise SpecError(f'{name} has another number of elements')
        rules = list(self.data.get('domain') or [])

        def holds(rule):
            if not rule.get('per'):
                return self.remembered((rule['require'],), None, env, lambda: evaluate(rule['require'], env, self.scope))
            return self.remembered((rule['require'],), rule['per'], env, lambda: all(
                evaluate(rule['require'], element(env, self.scope, rule['per'], i), self.scope) for i in range(env['size of ' + rule['per']])))

        def admit():
            for rule in list(rules):
                if names_in(rule['require']) - set(self.scope.tables) <= env.keys():
                    rules.remove(rule)
                    if not holds(rule):
                        raise SpecError(f'outside the domain: {rule["require"]}')
        admit()
        for name, item in self.equations(options).items():
            if 'zero' in item:
                def balance(item=item, name=name):
                    low, high = (evaluate(e, env, self.scope) for e in item['between'])
                    return find_root(item['zero'], name, low, high, env, self.scope, item.get('direction'))
                if 'solvable' in item and not holds({'require': item['solvable']}):
                    raise SpecError(f'{name} has no solution: {item["solvable"]}')
                env[name] = self.remembered((name, item['zero'], *item['between'], item.get('direction', '0')), None, env, balance)
            elif item.get('per'):
                env[name] = self.remembered((item['is'],), item['per'], env, lambda item=item: [
                    evaluate(item['is'], element(env, self.scope, item['per'], i), self.scope) for i in range(env['size of ' + item['per']])])
            else:
                env[name] = self.remembered((item['is'],), None, env, lambda item=item: evaluate(item['is'], env, self.scope))
            admit()
        return env
