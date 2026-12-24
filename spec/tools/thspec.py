"""Read, check and evaluate a component of the specification (see spec/FORMAT.md).

Numbers are exact fractions, or 60-digit decimals after a root or an exponential.
This evaluator follows the specification literally. It is an oracle, not an engine: clarity over speed.
"""
import ast
import functools
import json
import multiprocessing
import operator
from concurrent.futures import ProcessPoolExecutor
from fractions import Fraction
from pathlib import Path

import mpmath
import yaml
from mpmath import libmp

mpmath.mp.dps = 60
ROOT = Path(__file__).resolve().parents[1]
# BaseLoader keeps every value as text, so 0.1 stays one tenth. The one in C gives the same data about seven times faster, where it is installed.
LOADER = getattr(yaml, 'CBaseLoader', yaml.BaseLoader)


def read_yaml(path):
    return yaml.load(path.read_text(encoding='utf8'), Loader=LOADER)


def side_by_side(work, items, jobs):
    """The results of `work` for all items, in their order, by at most `jobs` processes. `work` is a function of a module."""
    if jobs <= 1 or len(items) < 2:
        yield from map(work, items)
        return
    # not multiprocessing.Pool: that waits for ever if a process is killed, and this raises an error
    with ProcessPoolExecutor(min(jobs, len(items)), mp_context=multiprocessing.get_context('fork')) as pool:
        yield from pool.map(work, items)


def jobs_in(words):
    """Takes `--jobs N` out of the words of a command, and returns N, or 1."""
    if '--jobs' not in words:
        return 1
    place = words.index('--jobs')
    _, number = words[place:place + 2]
    del words[place:place + 2]
    return int(number)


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
SERVICES = ('heating', 'cooling', 'hot-water')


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
COMPARE = {ast.Lt: operator.lt, ast.LtE: operator.le, ast.Gt: operator.gt, ast.GtE: operator.ge, ast.Eq: operator.eq, ast.NotEq: operator.ne}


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


@functools.lru_cache(maxsize=20000)
def words_in(text):
    """Every name in a formula, also those of functions and tables."""
    return frozenset(n.id for n in ast.walk(parsed(text)) if isinstance(n, ast.Name))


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


DECIMALS = {}


def divided(a, b):
    """mpmath.mpf(a) / b for two whole numbers, by the same steps, without what mpmath does to find out what they are."""
    prec, rounding = mpmath.mp._prec_rounding
    return mpmath.mp.make_mpf(libmp.mpf_div(libmp.mpf_pos(libmp.from_int(a), prec, rounding), libmp.from_int(b), prec, rounding))


def real(x):
    """A fraction as a decimal. The same fraction is asked for many times, so its decimal is kept beside it, by its place in memory."""
    if type(x) is not Fraction:
        return x
    kept = DECIMALS.get(id(x))
    if kept is None:
        if len(DECIMALS) > 100000:
            DECIMALS.clear()
        kept = DECIMALS[id(x)] = x, divided(x.numerator, x.denominator)
    return kept[1]


# `type(x) is Fraction` and not isinstance: this is asked for every number of every formula, and isinstance is slow where the answer is no.
def both(a, b):
    return (a, b) if type(a) is Fraction and type(b) is Fraction else (real(a), real(b))


class Scope:
    """What a formula can see: the tables, the functions, and which names hold one value per element of an index."""

    def __init__(self, tables=None, functions=None, per=None):
        self.tables, self.functions, self.per = tables or {}, functions or {}, per or {}
        self.needed, self.lists = {}, {}

    def constants_of(self, name):
        """The constants that a function uses, itself or through the functions that it calls."""
        if name not in self.needed:
            words, todo = set(), [name]
            for one in todo:
                new = words_in(self.functions[one]['is'])
                words |= new
                todo += [other for other in self.functions if other in new and other not in todo]
            self.needed[name] = [k for k in self.functions[name]['constants'] if k in words]
        return self.needed[name]

    def own(self, text, index):
        """The names in a formula that hold one value per element of this index."""
        if (text, index) not in self.lists:
            self.lists[text, index] = [name for name in words_in(text) if self.per.get(name) == index]
        return self.lists[text, index]


def evaluate(text, env, scope=Scope()):
    """The value of a formula. An operation without a result, such as a division by zero, is a refusal."""
    try:
        return calculate(text, env, scope)
    except (ZeroDivisionError, ValueError, OverflowError) as error:
        raise SpecError(f'no result: {" ".join(str(text).split())} ({error})') from error


def calculate(text, env, scope):
    return prepared(text)(env, scope)


@functools.lru_cache(maxsize=20000)
def prepared(text):
    """A formula as a function of the values and the scope. Each part of it becomes one function, made once and called often."""
    source = ' '.join(str(text).split())

    def part(n):
        if isinstance(n, ast.Constant):
            value = literal(n, source) if isinstance(n.value, (int, float)) and not isinstance(n.value, bool) else n.value
            return lambda env, scope: value
        if isinstance(n, ast.Name):
            name = n.id
            return lambda env, scope: env[name]
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.USub, ast.Not)):
            inner = part(n.operand)
            return (lambda env, scope: -inner(env, scope)) if isinstance(n.op, ast.USub) else (lambda env, scope: not inner(env, scope))
        if isinstance(n, ast.BinOp):
            left, right, action = part(n.left), part(n.right), ARITHMETIC[type(n.op)]

            def result(env, scope):
                a, b = left(env, scope), right(env, scope)
                return action(a, b) if type(a) is Fraction and type(b) is Fraction else action(real(a), real(b))
            return result
        if isinstance(n, ast.IfExp):
            test, body, other = part(n.test), part(n.body), part(n.orelse)
            return lambda env, scope: body(env, scope) if test(env, scope) else other(env, scope)
        if isinstance(n, ast.BoolOp):
            parts, reduce = [part(v) for v in n.values], all if isinstance(n.op, ast.And) else any
            return lambda env, scope: reduce(p(env, scope) for p in parts)
        if isinstance(n, ast.Compare):
            first, others = part(n.left), [(COMPARE[type(op)], part(item)) for op, item in zip(n.ops, n.comparators)]
            if len(others) == 1:
                (single, second), = others

                def one(env, scope):
                    a, b = first(env, scope), second(env, scope)
                    return single(a, b) if type(a) is Fraction and type(b) is Fraction or isinstance(a, (str, bool)) else single(real(a), real(b))
                return one

            def compare(env, scope):
                left = first(env, scope)
                for action, item in others:
                    right = item(env, scope)
                    if not action(*((left, right) if isinstance(left, (str, bool)) else both(left, right))):
                        return False
                    left = right
                return True
            return compare
        if isinstance(n, ast.Subscript):
            keys = [part(key) for key in (n.slice.elts if isinstance(n.slice, ast.Tuple) else [n.slice])]

            def entry(env, scope):
                table = scope.tables[n.value.id]['values']
                for key in keys:
                    key = key(env, scope)
                    key = str(key) if isinstance(key, Fraction) else key
                    if key not in table:
                        raise SpecError(f'{n.value.id} has no entry for {key}')
                    table = table[key]
                if not table:
                    raise SpecError(f'{ast.unparse(n)}: an empty cell')
                return cell(table)
            return entry
        if isinstance(n, ast.Call) and n.func.id in REDUCE:
            return over_an_index(n, part)
        if isinstance(n, ast.Call) and n.func.id == 'distinct':
            return lambda env, scope: len(set(env[n.args[0].id])) == len(env[n.args[0].id])
        if isinstance(n, ast.Call):
            args, name = [part(a) for a in n.args], n.func.id

            def call(env, scope):
                values = [a(env, scope) for a in args]
                function = scope.functions.get(name)
                if not function:
                    return builtin(n, values)
                inner = {k: env[k] for k in scope.constants_of(name) if k in env}
                inner.update(zip(function['of'], values))
                return prepared(function['is'])(inner, scope)
            return call
        raise SpecError(f'not allowed in a formula: {ast.unparse(n)}')
    return part(parsed(source).body)


def raised(a, b):
    if isinstance(b, Fraction) and b.denominator == 1:
        return a ** int(b)
    value = mpmath.power(real(a), real(b))
    if isinstance(value, mpmath.mpc):
        raise SpecError(f'no real value: ({a}) ** ({b})')
    return value


ARITHMETIC = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv, ast.Pow: raised}


@functools.lru_cache(maxsize=20000)
def cell(text):
    return Fraction(text)


def over_an_index(n, part):
    """sum_over(wall, ...), max_over, min_over and count."""
    name, index = n.func.id, n.args[0].id
    if name == 'count':
        return lambda env, scope: Fraction(env['size of ' + index])
    inner, text = part(n.args[1]), ast.unparse(n.args[1])

    def reduce(env, scope):
        values = [inner(row, scope) for row in rows_for(text, env, scope, index)]
        if name == 'sum_over':
            total = Fraction(0)
            for value in values:
                total = total + value if type(total) is Fraction and type(value) is Fraction else real(total) + real(value)
            return total
        if not values:
            raise SpecError(f'{ast.unparse(n)}: no element')
        return extreme(values, name == 'max_over')
    return reduce


def extreme(values, largest):
    """The first of the largest or smallest values, each compared as a decimal. Two fractions that are clearly apart need no decimal."""
    best = values[0]
    for value in values[1:]:
        if type(value) is Fraction and type(best) is Fraction:
            a, b = value.numerator * best.denominator, best.numerator * value.denominator
            if a == b:
                continue
            if (a - b).bit_length() > max(a.bit_length(), b.bit_length()) - 100:        # a decimal has 200 bits or more
                if (a > b) == largest:
                    best = value
                continue
        if real(value) > real(best) if largest else real(value) < real(best):
            best = value
    return best


def builtin(n, args):
    name = n.func.id
    if name not in FUNCTIONS:
        raise SpecError(f'not allowed in a formula: {ast.unparse(n)}')
    if name in ('min', 'max'):
        return extreme(args, name == 'max')
    if name == 'abs':
        return abs(args[0])
    if name == 'pi':
        return +mpmath.pi
    if name == 'floor':
        return Fraction(int(mpmath.floor(real(args[0]))))
    value = getattr(mpmath, name)(real(args[0]))
    if isinstance(value, mpmath.mpc) or not mpmath.isfinite(value):
        raise SpecError(f'no real value: {ast.unparse(n)}')
    return value


def elements(env, scope, index):
    """The environment seen by each element in turn: every name held per element becomes its value there."""
    own = [name for name in env if scope.per.get(name) == index]
    for i in range(env['size of ' + index]):
        yield {**env, **{name: env[name][i] for name in own}}


def rows_for(text, env, scope, index):
    """The same for one formula: one environment, changed for each element in turn. Use each before asking for the next."""
    own, row = [(name, env[name]) for name in scope.own(text, index) if name in env], dict(env)
    for i in range(env['size of ' + index]):
        for name, values in own:
            row[name] = values[i]
        yield row


def find_root(formula, name, low, high, env, scope, direction=None):
    """Where the formula is zero, to 45 digits. It `rises` or `falls` through zero between the ends, which always enclose the solution.

    Each step takes the straight line between the ends (the Illinois rule), or the middle when that shrinks them too slowly.
    """
    row = dict(env)

    def at(x):
        row[name] = x
        return real(evaluate(formula, row, scope))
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


def formulas(item):
    """Every formula of an equation or rule."""
    return [*(item[field] for field in ('require', 'is', 'zero', 'solvable') if field in item), *item.get('between', [])]


def same(a, b):
    """Whether two exact values are equal and of one kind: a fraction and a decimal are calculated with differently."""
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(map(same, a, b))
    return type(a) is type(b) and a == b


# In these units an input is energy, if a component calculates it during the year. What is found once, before the first hour, is data
ENERGY = {'Wh', 'kWh', 'W', 'kW', 'Wh/m**2', 'kWh/m**2'}


def run_of(item, source):
    """The run of the component `source` that a link takes. `run` is one name, or one for each source that has runs. {run: words} if words choose it."""
    run = item.get('run')
    return run.get(source) if isinstance(run, dict) else run


def runs_of(item, source):
    """[(run, the words that must be true for it)] of a link, one for each run that it can take."""
    run = run_of(item, source)
    return [(one, [words] if isinstance(words, str) else words) for one, words in run.items()] if isinstance(run, dict) else [(run, [])]


def run_there(item, run, now):
    """The run of the source in the run `now` of this component. `same` is the one of that name, or the one that `names` gives for it."""
    return (item.get('names') or {}).get(now, now) if run == 'same' else run



def serves(item, name, source, output, run):
    """Whether a source of the input `name` counts in this run of its component. One that `serves` does not name counts in every run."""
    for link, runs in (item.get('serves') or {}).items():
        if link == f'{source}.{output}' or (link == source and output == name):
            return run in ([runs] if isinstance(runs, str) else runs)
    return True


class Component:
    # mutate.py sets this to a dictionary: the same formula between the same declarations then has its unit worked out once.
    seen_units = None
    kept = {}

    def __init__(self, data):
        self.data = data
        self.id = data['id']
        self.readings = data.get('readings') or {}
        per = {name: item['per'] for section in (*GIVEN, 'equations')
               for name, item in (data.get(section) or {}).items() if item.get('per')}
        functions = {name: {**item, 'constants': set(data.get('constants') or {})} for name, item in (data.get('functions') or {}).items()}
        self.scope = Scope(data.get('tables'), functions, per)
        self.kept_steps = {}

    def remembered(self, label, texts, calculate):
        """The value of an equation or rule, by its label and formulas. mutate.py takes it from an earlier run where it can."""
        return calculate()

    @classmethod
    def load(cls, name):
        path = Path(name) if str(name).endswith('.yaml') else ROOT / 'components' / f'{name}.yaml'
        return cls(read_yaml(path))

    @classmethod
    def beside(cls, name):
        """The component as it stands on disk, for reading only: many links lead to the same one, so it is read once and shared."""
        path = ROOT / 'components' / f'{name}.yaml'
        found = path.stat()
        key = found.st_mtime_ns, found.st_size
        if cls.kept.get(path, (None,))[0] != key:
            cls.kept[path] = key, cls.load(name)
        return cls.kept[path][1]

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
        for run, _ in runs_of(item, other.id):
            if fault := self.broken_run(name, item, output, other, run):
                return fault
        return None

    def broken_run(self, name, item, output, other, run):
        runs = other.data.get('runs') or {}
        if output not in other.data['outputs']:
            return f'{self.id}: {name}: {other.id} has no output {output}'
        if other.units()[output] != parse_unit(item['unit']):
            return f'{self.id}: {name} has another unit in {other.id}'
        if (item.get('collect') or {}).get('sum') == 'run':
            return f'{self.id}: {name} names a run and adds them all up' if run else None
        if runs and run != 'same' and run not in runs:
            return f'{self.id}: {name} must say which run of {other.id} it takes: {", ".join(runs)}'
        if run == 'same' and not set(runs) & {run_there(item, run, now) for now in self.data.get('runs') or SERVICES}:
            return f'{self.id}: {name}: {other.id} has no run with the name of one here'
        if run and not runs and run not in SERVICES and (isinstance(item['from'], str) or isinstance(item['run'], dict)):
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

        # Most formulas are the same under every option, and all but one in a component with a planted error: each is looked at once.
        seen = {} if self.seen_units is None else self.seen_units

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
        # An equation that an option leaves as it is needs no second look.
        variants, looked = [{}] + [{key: option} for key, r in self.readings.items() for option in r['options']], set()
        for options in variants:
            known = {n for s in GIVEN for n in (self.data.get(s) or {})}
            for name, item in (attempt(f'reading {options}', lambda o=options: self.equations(o)) or {}).items():
                if (name, item.get('is') or item['zero']) in looked:
                    known.add(name)
                    continue
                looked.add((name, item.get('is') or item['zero']))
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
            attempt('domain', lambda r=rule: unit_in(r['require'], r.get('per')))
        for prop in self.data.get('properties') or []:
            for part in ('zero', 'true', 'when'):
                if part in prop:
                    attempt(f'property {prop["name"]}', lambda p=prop, k=part: unit_in(p[k], p.get('per')))
            for part in ('shift', 'scale', 'rises'):
                for name in (prop.get(part) or {}).get('of', []):
                    if name not in units:
                        faults.append(f'{self.id}: property {prop["name"]} moves unknown {name}')
        used = set().union(*(names_in(formula) for _, formula in looked),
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

    @functools.cached_property
    def constants(self):
        return {name: Fraction(item['value']) for name, item in (self.data.get('constants') or {}).items()}

    def start(self, given):
        """The constants and the given values, and the size of every index."""
        env = dict(self.constants)
        for section in ('inputs', 'state'):
            for name, item in (self.data.get(section) or {}).items():
                env[name] = value = self.read(name, item, given[name])
                if item.get('per') and env.setdefault('size of ' + item['per'], len(value)) != len(value):
                    raise SpecError(f'{name} has another number of elements')
        return env

    def steps(self, options=None):
        """The equations in order, as (name, item), and each rule of the domain, as (None, rule), as soon as its names are known."""
        key = tuple(sorted((options or {}).items()))
        if key not in self.kept_steps:
            self.kept_steps[key] = self.in_order(options)
        return self.kept_steps[key]

    def in_order(self, options):
        known = {name for section in GIVEN for name in self.data.get(section) or {}} | set(self.scope.tables)
        rules, result = list(self.data.get('domain') or []), []
        for name, item in [(None, None), *self.equations(options).items()]:
            if name:
                result.append((name, item))
                known.add(name)
            result += [(None, rule) for rule in rules if names_in(rule['require']) <= known]
            rules = [rule for rule in rules if not names_in(rule['require']) <= known]
        return result

    def moved(self, given, options, env, names):
        """What run(given) gives, where only the inputs `names` differ from the run that gave `env`.

        A formula in which nothing differs has the same result, to the last digit, so it is taken from there.
        """
        return self.run(given, options, (env, set(names)))

    def run(self, given, options=None, before=None):
        """All values for one set of inputs. Raises SpecError outside the domain. `before`: see moved()."""
        env = self.start(given)
        old, differs = before or ({}, None)

        def value(text, index=None):
            if not index:
                return evaluate(text, env, self.scope)
            return [evaluate(text, row, self.scope) for row in rows_for(text, env, self.scope, index)]

        def holds(text, index=None):
            return self.remembered(text, (text,), lambda: all(value(text, index)) if index else value(text))

        def balance(name, item):
            low, high = map(value, item['between'])
            return find_root(item['zero'], name, low, high, env, self.scope, item.get('direction'))

        for name, item in self.steps(options):
            if before and not any(words_in(text) & differs for text in formulas(item)):
                if name:
                    env[name] = old[name]
                continue        # a rule held in the run before
            if not name:
                if not holds(item['require'], item.get('per')):
                    raise SpecError(f'outside the domain: {item["require"]}')
            elif 'zero' in item:
                if 'solvable' in item and not holds(item['solvable']):
                    raise SpecError(f'{name} has no solution: {item["solvable"]}')
                env[name] = self.remembered(name, (item['zero'], *item['between']), lambda n=name, i=item: balance(n, i))
            else:
                env[name] = self.remembered(name, (item['is'],), lambda i=item: value(i['is'], i.get('per')))
            if before and name and not same(env[name], old[name]):
                differs.add(name)
        return env
