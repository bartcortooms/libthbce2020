"""Check every component: python3 spec/tools/check.py [component ...]"""
import random
import sys
from fractions import Fraction

from thspec import ROOT, Component, SpecError, element, evaluate, real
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

    for prop in component.data.get('properties') or []:
        if prop.get('when') and not evaluate(prop['when'], env, component.scope):
            continue
        if 'zero' in prop:
            index = prop.get('per')
            rows = [element(env, component.scope, index, i) for i in range(env['size of ' + index])] if index else [env]
            good = all(close(evaluate(prop['zero'], row, component.scope), Fraction(0), 10 ** 6) for row in rows)
        elif 'true' in prop:
            index = prop.get('per')
            rows = [element(env, component.scope, index, i) for i in range(env['size of ' + index])] if index else [env]
            good = all(evaluate(prop['true'], row, component.scope) for row in rows)
        elif 'shift' in prop:
            by = Fraction(prop['shift']['by'])
            other = moved(prop['shift'], lambda v: v + by)
            shifted = prop['shift'].get('outputs', outputs)
            good = all(close(other[n], change(env[n], lambda v: v + by) if n in shifted else env[n]) for n in outputs)
        elif 'scale' in prop:
            by = Fraction(prop['scale']['by'])
            other = moved(prop['scale'], lambda v: v * by)
            grows = prop['scale'].get('grows') or []
            good = all(close(other[n], change(env[n], lambda v: v * by) if n in grows else env[n]) for n in outputs)
        else:
            raise SpecError(f'unknown kind of property {prop["name"]}')
        if not good:
            broken.append(prop['name'])
    return broken


def check(component, tries=200, seed=1):
    faults = component.check()
    if faults or component.id not in samples.DRAW:
        return faults or [f'{component.id}: no sampler in samples.py, so its properties were not tried']
    rng, seen = random.Random(seed), {}
    done = refused = 0
    while done < tries:
        given = samples.DRAW[component.id](rng)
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
