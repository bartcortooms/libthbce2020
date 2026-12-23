"""Check every component: python3 spec/tools/check.py [component ...]"""
import random
import sys
from fractions import Fraction

from thspec import ROOT, Component, SpecError, element, evaluate, parse_unit, real
import samples


def flat(value):
    return [x for v in value for x in flat(v)] if isinstance(value, list) else [value]


def change(value, by):
    return [change(v, by) for v in value] if isinstance(value, list) else by(value)


def close(a, b, size=1):
    a, b = flat(a), flat(b)
    if any(isinstance(x, str) for x in a + b):
        return a == b
    return len(a) == len(b) and all(
        x == y if isinstance(x, Fraction) and isinstance(y, Fraction) else abs(real(x) - real(y)) < 1e-30 * (size + abs(real(x)))
        for x, y in zip(a, b))


def broken_properties(component, given, options=None):
    """Names of the properties that one set of inputs breaks."""
    env = component.run(given, options)
    outputs, broken = component.data['outputs'], []
    given = {n: env[n] for n in given}

    def moved(prop, action):
        return component.run({**given, **{n: change(given[n], action) for n in prop['of']}}, options)

    def rows(prop):
        """The values that a property looks at: once, or once for each element for which its condition holds."""
        index = prop.get('per')
        found = [element(env, component.scope, index, i) for i in range(env['size of ' + index])] if index else [env]
        return [row for row in found if not prop.get('when') or evaluate(prop['when'], row, component.scope)]

    for prop in component.data.get('properties') or []:
        chosen = rows(prop)
        if not chosen:
            continue
        if 'zero' in prop:
            good = all(close(evaluate(prop['zero'], row, component.scope), Fraction(0), 10 ** 6) for row in chosen)
        elif 'true' in prop:
            good = all(evaluate(prop['true'], row, component.scope) for row in chosen)
        elif 'shift' in prop:
            by = Fraction(prop['shift']['by'])
            other = moved(prop['shift'], lambda v: v + by)
            shifted = prop['shift'].get('outputs', outputs)
            good = all(close(other[n], change(env[n], lambda v: v + by) if n in shifted else env[n]) for n in outputs)
        elif 'scale' in prop:
            by = Fraction(prop['scale']['by'])
            other = moved(prop['scale'], lambda v: v * by)
            grows = prop['scale'].get('grows') or []
            grown = Fraction(prop['scale'].get('grows_by', by))
            good = all(close(other[n], change(env[n], lambda v: v * grown) if n in grows else env[n]) for n in outputs)
        elif 'rises' in prop:
            by = Fraction(prop['rises']['by'])
            other = moved(prop['rises'], lambda v: v + by)
            good = all(real(y) >= real(x) - 1e-30 for n in prop['rises'].get('outputs', outputs)
                       for x, y in zip(flat(env[n]), flat(other[n])))
        else:
            raise SpecError(f'unknown kind of property {prop["name"]}')
        if not good:
            broken.append(prop['name'])
    return broken


def cut_texts(component):
    """In { a: b, c } YAML reads c as a name without a value: a text that was cut at a comma."""
    faults = []

    def walk(item, path):
        if isinstance(item, dict):
            for key, value in item.items():
                if value is None or value == '':
                    faults.append(f"{component.id}: {'.'.join(path)}: text cut at a comma before {str(key)!r}: quote it")
                walk(value, (*path, str(key)))
        elif isinstance(item, list):
            for i, value in enumerate(item):
                walk(value, (*path, str(i)))
    walk(component.data, ())
    return faults


def connections(component):
    """An input that names its source must match an output there, in name and unit."""
    faults = []
    for name, item in (component.data.get('inputs') or {}).items():
        source = ROOT / 'components' / f'{item.get("from")}.yaml'
        if not item.get('from') or not source.exists():
            continue
        other = Component.load(source)
        if name not in other.data['outputs']:
            faults.append(f'{component.id}: {other.id} has no output {name}')
        elif parse_unit(other.equations()[name]['unit']) != parse_unit(item['unit']):
            faults.append(f'{component.id}: {name} has another unit in {other.id}')
    return faults


def check(component, tries=None, seed=1):
    # A component that solves a balance is slow to calculate. mutate.py tries it further.
    tries = tries or (60 if any('zero' in item for item in component.data['equations'].values()) else 200)
    faults = cut_texts(component) + component.check() + connections(component)
    if faults:
        return faults
    rng, seen = random.Random(seed), {}
    done = refused = 0
    while done < tries:
        given = samples.of(component.id).draw(rng)
        try:
            for name in broken_properties(component, given):
                seen.setdefault(name, given)
            done += 1
        except SpecError:
            refused += 1
            if refused > 20 * tries:
                return [f'{component.id}: the sampler almost never meets the domain']
    return [f'{component.id}: broken property: {name}, for example with {given}' for name, given in seen.items()]


if __name__ == '__main__':
    wanted = sys.argv[1:] or sorted(p.stem for p in (ROOT / 'components').glob('*.yaml'))
    bad = 0
    for item in wanted:
        faults = check(Component.load(item))
        bad += bool(faults)
        print(f'{item}: ' + ('ok' if not faults else '\n  '.join(['', *faults])))
    sys.exit(bool(bad))
