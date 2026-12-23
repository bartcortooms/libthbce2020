"""Turn the components into ordinary Python functions with ordinary floating-point numbers, for a whole year of hours.

thspec.py evaluates the same formulas exactly, and takes about a thousand times longer. python3 spec/tools/year.py --exact compares the two.
"""
import ast
import math
from fractions import Fraction

from thspec import FUNCTIONS, REDUCE, Component, names_in


class Refused(Exception):
    """The inputs lie outside the domain of a component."""


def power(base, exponent):
    if base < 0 and exponent != math.floor(exponent):
        raise ValueError('no real value')
    return base ** exponent


def root(at, low, high, sign=0):
    """Where a function that rises (sign 1) or falls (-1) through zero between the ends is zero: halve the distance until floating point ends it.

    There is a solution, so an end that lies on the wrong side of zero, by rounding, is the solution.
    """
    at_low, at_high = at(low), at(high)
    if sign and (sign * at_low >= 0 or sign * at_high <= 0):
        return low if sign * at_low >= 0 else high
    if at_low == 0 or at_high == 0:
        return low if at_low == 0 else high
    if (at_low > 0) == (at_high > 0):
        raise ValueError('no change of sign between the given ends')
    while abs(high - low) > 1e-15 * (1 + abs(low)):
        middle = (low + high) / 2
        if middle in (low, high):
            break
        if (at(middle) > 0) == (at_low > 0):
            low = middle
        else:
            high = middle
    return (low + high) / 2


HELP = {'_power': power, '_root': root, '_entry': lambda key: key if isinstance(key, str) else str(int(key)),
        **{'_' + f: getattr(math, f) for f in FUNCTIONS - {'min', 'max', 'abs', 'pi'}}, '_pi': lambda: math.pi}


class Python(ast.NodeTransformer):
    """One formula in the notation of FORMAT.md as a Python expression. A name x becomes v_x, or v_x[i_wall] for one wall."""

    def __init__(self, scope, index=None):
        self.scope, self.index = scope, index

    def visit_Name(self, node):
        index = self.scope.per.get(node.id)
        return ast.Name(f'v_{node.id}[i_{index}]' if index and index == self.index else f'v_{node.id}')

    def visit_BinOp(self, node):
        self.generic_visit(node)
        if isinstance(node.op, ast.Pow) and not isinstance(node.right, ast.Constant):
            return ast.Call(ast.Name('_power'), [node.left, node.right], [])
        return node

    def visit_Subscript(self, node):
        text = f't_{node.value.id}'
        for key in node.slice.elts if isinstance(node.slice, ast.Tuple) else [node.slice]:
            text += f'[_entry({ast.unparse(self.visit(key))})]'
        return ast.Name(text)

    def visit_Call(self, node):
        name = node.func.id
        if name == 'distinct':
            return ast.Name(f'(len(set(v_{node.args[0].id})) == len(v_{node.args[0].id}))')
        if name in REDUCE:
            index = node.args[0].id
            if name == 'count':
                return ast.Name(f'n_{index}')
            inner = ast.unparse(Python(self.scope, index).visit(node.args[1]))
            return ast.Name(f'{name[:3]}([{inner} for i_{index} in range(n_{index})])')
        return ast.Call(ast.Name(f'f_{name}' if name in self.scope.functions else name if name in ('min', 'max', 'abs') else f'_{name}'),
                        [self.visit(a) for a in node.args], [])


def floats(table):
    return {key: floats(value) if isinstance(value, dict) else float(Fraction(str(value))) for key, value in table.items()}


def source_of(component, options=None):
    """The text of a Python function that calculates the component."""
    scope, data, lines = component.scope, component.data, []

    def python(formula, index=None):
        return ast.unparse(Python(scope, index).visit(ast.parse(' '.join(str(formula).split()), mode='eval').body))
    for name, item in scope.functions.items():
        lines.append(f"def f_{name}({', '.join('v_' + a for a in item['of'])}): return {python(item['is'])}")
    lines.append('def run(given):')
    given = {**data['inputs'], **(data.get('state') or {})}
    lines += [f'    v_{name} = given[{name!r}]' for name in given]
    seen = {}
    for name, item in given.items():
        index = item.get('per')
        if index:
            lines.append(f'    n_{index} = len(v_{name})' if index not in seen else f"    if len(v_{name}) != n_{index}: raise Refused('{name} has another number of elements')")
            seen[index] = name
    known, rules = {*given, *(data.get('constants') or {}), *scope.tables}, list(data.get('domain') or [])

    def admit():
        for rule in list(rules):
            if names_in(rule['require']) <= known:
                rules.remove(rule)
                index = rule.get('per')
                test = python(rule['require'], index)
                test = f'all([{test} for i_{index} in range(n_{index})])' if index else f'({test})'
                lines.append(f"    if not {test}: raise Refused({rule['require']!r})")
    admit()
    for name, item in component.equations(options).items():
        index = item.get('per')
        if 'zero' in item:
            low, high = map(python, item['between'])
            if 'solvable' in item:
                lines.append(f"    if not ({python(item['solvable'])}): raise Refused({name + ' has no solution'!r})")
            sign = {'rises': 1, 'falls': -1}.get(item.get('direction'), 0)
            lines.append(f"    v_{name} = _root(lambda v_{name}: {python(item['zero'])}, {low}, {high}, {sign})")
        elif index:
            lines.append(f"    v_{name} = [{python(item['is'], index)} for i_{index} in range(n_{index})]")
        else:
            lines.append(f"    v_{name} = {python(item['is'])}")
        known.add(name)
        admit()
    lines.append(f"    return {{{', '.join(f'{name!r}: v_{name}' for name in data['outputs'])}}}")
    return '\n'.join(lines)


def compiled(component, options=None):
    """A function from a dict of inputs to a dict of outputs. It raises Refused outside the domain."""
    data = component.data
    space = {**HELP, 'Refused': Refused, **{f't_{k}': floats(v['values']) for k, v in component.scope.tables.items()},
             **{f'v_{k}': float(Fraction(str(v['value']))) for k, v in (data.get('constants') or {}).items()}}
    exec(compile(source_of(component, options), component.id, 'exec'), space)
    given = {**data['inputs'], **(data.get('state') or {})}
    words = {name: set(item['one_of']) for name, item in given.items() if item['unit'] == 'choice'}

    def run(values):
        if values.keys() != given.keys():
            raise Refused(f'{component.id}: missing or unknown: {sorted(values.keys() ^ given.keys())}')
        for name, value in values.items():
            for one in value if isinstance(value, list) else [value]:
                if one not in words[name] if name in words else not math.isfinite(one):
                    raise Refused(f'{component.id}: {name} = {one}')
        try:
            return space['run'](values)
        except (Refused, ZeroDivisionError, ValueError, KeyError, OverflowError) as error:
            raise Refused(f'{component.id}: {error}') from error
    return run


def load(name, options=None):
    return compiled(Component.load(name), options)
