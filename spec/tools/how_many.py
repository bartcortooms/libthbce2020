"""Check that a number of equal machines or tanks comes in once: never forgotten, and never twice.

    python3 spec/tools/how_many.py           fails on a sum of a value for one and a value for all, on a result multiplied twice, and on a link between the two
    python3 spec/tools/how_many.py --list    also the results that are for one machine or one tank

It treats "for one machine" as if it were a unit. R_dim brings it in, and what a component takes and gives is for all of them together.
how_many.yaml names what is for one. The values that a person enters have none until a formula shows it. So a power that is
entered for one machine and never multiplied goes unnoticed if no formula sets it against a value for all.
"""
import argparse
import ast
import sys
from fractions import Fraction
from pathlib import Path

import yaml

from thspec import Component, parsed

SPEC = Path(__file__).resolve().parent.parent
DATA = Path(__file__).with_suffix('.yaml')
LOADER = getattr(yaml, 'CSafeLoader', yaml.SafeLoader)
# A quantity with one of these units does not grow with the number
SAME_FOR_ALL = {'1', 'degC', 'K', 'h', 's', 'choice', 'Pa', 'm/s', 'kg/m**3', 'lx', 'K*h'}
NUMBER = 'the number itself'


def listed(value):
    return [] if not value else [value] if isinstance(value, str) else list(value)


def plus(a, b, times=1):
    """Powers of a product: {name or NUMBER: power}."""
    total = {name: a.get(name, 0) + times * b.get(name, 0) for name in {**a, **b}}
    return {name: power for name, power in total.items() if power}


class Powers:
    """With which power of the number each value of one component grows: 0 for all together, -1 for one."""

    def __init__(self, component, counts, one):
        parts = {**(component.get('constants') or {}), **(component.get('inputs') or {}), **(component.get('state') or {})}
        self.units = {name: field['unit'] for name, field in {**parts, **component['equations']}.items()}
        self.counts, self.known, self.faults = {name for name in counts if name in parts}, {}, []
        self.fixed = {name: {} for name, field in parts.items() if self.units[name] in SAME_FOR_ALL or listed(field.get('from'))}
        self.fixed |= {name: {NUMBER: Fraction(-1)} for name in one if name in parts} | {name: {NUMBER: Fraction(1)} for name in self.counts}
        for name, field in Component(component).equations().items():
            for formula in (field[key] for key in ('is', 'zero') if key in field):
                power = self.of(parsed(' '.join(str(formula).split())).body, name)
                if power is None or 'zero' in field:
                    continue
                if self.units[name] not in SAME_FOR_ALL:
                    self.equal([power, self.name(name)], name)
                elif power and set(power) == {NUMBER}:
                    self.fixed[name] = power    # another name for the number
                elif self.units[name] != 'choice':
                    self.equal([power, {}], name)

    def name(self, name):
        return self.fixed.get(name, {} if self.units[name] in SAME_FOR_ALL else {name: Fraction(1)})

    def reduce(self, power):
        while found := next((name for name in power if name in self.known), None):
            times = power[found]
            power = plus({name: value for name, value in power.items() if name != found}, self.known[found], times)
        return power

    def equal(self, powers, where):
        """All of them must be equal. None is a zero, which fits everything."""
        powers = [power for power in powers if power is not None]
        for other in powers[1:]:
            rest = self.reduce(plus(powers[0], other, -1))
            name = next((name for name in rest if name != NUMBER), None)
            if name:
                self.known[name] = {key: -value / rest[name] for key, value in rest.items() if key != name}
            elif rest:
                self.faults.append(where)
        return powers[0] if powers else None

    def of(self, node, where):
        def part(child):
            return self.of(child, where)

        if isinstance(node, ast.Constant):
            return None if node.value == 0 and not isinstance(node.value, bool) else {}
        if isinstance(node, ast.Name):
            return self.name(node.id)
        if isinstance(node, ast.UnaryOp):
            return part(node.operand)
        if isinstance(node, ast.BinOp):
            return self.of_two(node, part(node.left), part(node.right), where)
        if isinstance(node, ast.IfExp):
            part(node.test)
            return self.equal([part(node.body), part(node.orelse)], where)
        if isinstance(node, ast.Compare):
            sides = [node.left, *node.comparators]
            powers = [part(side) for side in sides]
            if not any(isinstance(side, ast.Constant) for side in sides):
                self.equal(powers, where)
        if isinstance(node, ast.BoolOp):
            for value in node.values:
                part(value)
        if isinstance(node, ast.Call):
            return self.of_call(node, part, where)
        return {}

    def of_two(self, node, a, b, where):
        if isinstance(node.op, (ast.Add, ast.Sub)):
            # R_dim + 1 is a number too
            return a if a == {NUMBER: 1} and isinstance(node.right, ast.Constant) else self.equal([a, b], where)
        if isinstance(node.op, ast.Pow):
            value = node.right.value if isinstance(node.right, ast.Constant) else None
            return {name: power * Fraction(value) for name, power in a.items()} if a and value is not None else None if a else a
        if a is None or b is None:
            return None
        return plus(a, b, 1 if isinstance(node.op, ast.Mult) else -1)

    def of_call(self, node, part, where):
        name = node.func.id
        if name in ('sum_over', 'max_over', 'min_over'):
            return part(node.args[1])
        if name in ('count', 'distinct', 'pi'):
            return {}
        powers = [part(argument) for argument in node.args]
        if name in ('min', 'max', 'abs'):
            return self.equal(powers, where)
        if name == 'sqrt':
            return {key: value / 2 for key, value in (powers[0] or {}).items()}
        return {} if name in ('exp', 'log', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'floor') else None

    def result(self, name):
        """The power of a value, or None if the formulas do not show it."""
        power = self.reduce(self.name(name))
        return None if set(power) - {NUMBER} else power.get(NUMBER, 0)


def check(components, thing, data):
    """What is wrong with the number of one kind of thing, and the results that are for one: ([sentence], [name])."""
    said = {name: set(components[name].get('inputs') or {}) | set(components[name].get('state') or {}) | set(components[name]['outputs']) if chosen == 'all'
            else set(chosen) for name, chosen in data['one'].items()}
    either, faults, for_one, powers = set(listed(data.get('either'))), [], [], {}
    for name, component in components.items():
        if not any((component.get('inputs') or {}).get(count, {}).get('unit') == '1' for count in data['count']):
            continue
        powers[name] = Powers(component, data['count'], said.get(name, ()))
        faults += [f'{name}.{where}: a value for one {thing} meets a value for all of them' for where in dict.fromkeys(powers[name].faults)]
        for result in component['outputs']:
            power = powers[name].result(result)
            if power == -1:
                for_one.append(f'{name}.{result}')
                if result not in said.get(name, ()):
                    faults.append(f'{name}.{result}: is for one {thing}, and how_many.yaml does not say so')
            elif power is not None and result in said.get(name, ()):
                faults.append(f'{name}.{result}: is for all {thing}s, and how_many.yaml says for one')
            elif power:
                faults.append(f'{name}.{result}: grows with the power {power} of the number of {thing}s')
    for name, component in components.items():
        if name in either:
            continue
        for item, field in {**(component.get('inputs') or {}), **(component.get('state') or {})}.items():
            for link in listed(field.get('from')) if field['unit'] not in SAME_FOR_ALL and f'{name}.{item}' not in either else ():
                source, _, result = link.partition('.')
                result = result or item
                power = powers[source].result(result) if source in powers else -1 if result in said.get(source, ()) else None
                wanted = -1 if item in said.get(name, ()) else 0
                if power is not None and power != wanted:
                    faults.append(f'{name}.{item}: takes {source}.{result}, which is for {"one" if power == -1 else "all"}, as if it were for {"all" if wanted == 0 else "one"} (number of {thing}s)')
    return faults, for_one


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--list', action='store_true', help='also the results that are for one')
    parser.add_argument('--spec', type=Path, default=SPEC, help='another folder with components')
    args = parser.parse_args(argv)
    components = {path.stem: yaml.load(path.read_text(encoding='utf8'), Loader=LOADER) for path in sorted((args.spec / 'components').glob('*.yaml'))}
    wrong = 0
    for thing, data in yaml.load(DATA.read_text(encoding='utf8'), Loader=LOADER).items():
        faults, for_one = check(components, thing, data)
        print('\n'.join([*faults, *([f'for one {thing}: {name}' for name in for_one] if args.list else []), f'{thing}: {len(faults)} faults, {len(for_one)} results for one']))
        wrong += len(faults)
    return 1 if wrong else 0


if __name__ == '__main__':
    sys.exit(main())
