"""Read, check and evaluate a component of the specification (see spec/FORMAT.md).

Numbers are exact fractions, or 60-digit decimals after a root or an exponential.
This evaluator follows the specification literally. It is an oracle, not an engine: clarity over speed.
"""
import ast
import re
from fractions import Fraction
from pathlib import Path

import mpmath
import yaml

mpmath.mp.dps = 60
ROOT = Path(__file__).resolve().parents[1]


class SpecError(Exception):
    pass


# --- Units: a scale and exponents of (kg, m, s, K, person). A number is always held in its declared unit. ---
BASE = {'kg': 0, 'm': 1, 's': 2, 'K': 3, 'person': 4}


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
    'Pa': _unit(1, kg=1, m=-1, s=-2),
}
ONE = _unit(1)


def mul(a, b, sign=1):
    return a[0] * b[0] ** sign, tuple(x + sign * y for x, y in zip(a[1], b[1]))


def power(a, p):
    if p.denominator != 1:
        if a[0] != 1:
            raise SpecError('a fractional power needs a unit without a scale')
        return a[0], tuple(x * p for x in a[1])
    return a[0] ** int(p), tuple(x * p for x in a[1])


def parse_unit(text):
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
FUNCTIONS = {'min', 'max', 'abs', 'sqrt', 'exp', 'log'}
COMPARE = {ast.Lt: lambda a, b: a < b, ast.LtE: lambda a, b: a <= b, ast.Gt: lambda a, b: a > b,
           ast.GtE: lambda a, b: a >= b, ast.Eq: lambda a, b: a == b, ast.NotEq: lambda a, b: a != b}


def parse(text):
    try:
        return ast.parse(' '.join(str(text).split()), mode='eval')
    except SyntaxError as error:
        raise SpecError(f'cannot parse {text!r}') from error


def names(tree):
    called = {id(n.func) for n in ast.walk(tree) if isinstance(n, ast.Call)}
    return {n.id for n in ast.walk(tree) if isinstance(n, ast.Name) and id(n) not in called}


def literal(node, source):
    return Fraction(ast.get_source_segment(source, node))


def real(x):
    return mpmath.mpf(x.numerator) / x.denominator if isinstance(x, Fraction) else x


def both(a, b):
    return (a, b) if isinstance(a, Fraction) and isinstance(b, Fraction) else (real(a), real(b))


def evaluate(text, env):
    source = ' '.join(str(text).split())

    def walk(n):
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
                return mpmath.power(real(a), real(b))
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
        if isinstance(n, ast.Call) and n.func.id in FUNCTIONS:
            args = [walk(a) for a in n.args]
            if n.func.id in ('min', 'max'):
                return (min if n.func.id == 'min' else max)(args, key=real)
            if n.func.id == 'abs':
                return abs(args[0])
            return getattr(mpmath, n.func.id)(real(args[0]))
        raise SpecError(f'not allowed in a formula: {ast.unparse(n)}')
    return walk(parse(source).body)


def unit_of(text, units):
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
            return None if n.value == 0 and not isinstance(n.value, bool) else ONE
        if isinstance(n, ast.Name):
            if n.id not in units:
                raise SpecError(f'undeclared name {n.id}')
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
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id in FUNCTIONS:
            args = [walk(a) for a in n.args]
            if n.func.id in ('min', 'max', 'abs'):
                return same(args, n)
            if n.func.id == 'sqrt':
                return power(args[0] or ONE, Fraction(1, 2))
            if args[0] not in (ONE, None):
                raise SpecError(f'argument with a unit: {ast.unparse(n)}')
            return ONE
        raise SpecError(f'not allowed in a formula: {ast.unparse(n)}')
    return walk(parse(source).body)


# --- Components --------------------------------------------------------------------------------------------------
GIVEN = ('constants', 'inputs', 'state')


class Component:
    def __init__(self, data):
        self.data = data
        self.id = data['id']
        self.readings = data.get('readings') or {}

    @classmethod
    def load(cls, name):
        path = Path(name) if str(name).endswith('.yaml') else ROOT / 'components' / f'{name}.yaml'
        # BaseLoader keeps every value as text, so 0.1 stays one tenth.
        return cls(yaml.load(path.read_text(encoding='utf8'), Loader=yaml.BaseLoader))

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
                result[name]['is'] = formula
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
        variants = [{}] + [{key: option} for key, r in self.readings.items() for option in r['options']]
        for options in variants:
            known = {n for s in GIVEN for n in (self.data.get(s) or {})}
            for name, item in (attempt(f'reading {options}', lambda o=options: self.equations(o)) or {}).items():
                missing = names(parse(item['is'])) - known
                if missing:
                    faults.append(f'{self.id}: {name} uses {", ".join(sorted(missing))} before it is known {options or ""}')
                found = attempt(f'{name} {options or ""}', lambda i=item: unit_of(i['is'], units))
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
            attempt('domain', lambda r=rule: unit_of(r['require'], units))
        for prop in self.data.get('properties') or []:
            if 'zero' in prop:
                attempt(f'property {prop["name"]}', lambda p=prop: unit_of(p['zero'], units))
        used = set().union(*(names(parse(i['is'])) for o in variants for i in self.equations(o).values()))
        for section in GIVEN:
            for name in self.data.get(section) or {}:
                if name not in used:
                    faults.append(f'{self.id}: {name} is declared and never used')
        return faults

    def run(self, given, options=None):
        """All values for one set of inputs. Raises SpecError outside the domain."""
        env = {name: Fraction(item['value']) for name, item in (self.data.get('constants') or {}).items()}
        for section in ('inputs', 'state'):
            for name in self.data.get(section) or {}:
                value = given[name]
                env[name] = value if isinstance(value, Fraction) or not re.match(r'^-?[\d.]', str(value)) else Fraction(str(value))
        rules = list(self.data.get('domain') or [])

        def admit():
            for rule in list(rules):
                if names(parse(rule['require'])) <= env.keys():
                    rules.remove(rule)
                    if not evaluate(rule['require'], env):
                        raise SpecError(f'outside the domain: {rule["require"]}')
        admit()
        for name, item in self.equations(options).items():
            env[name] = evaluate(item['is'], env)
            admit()
        return env
