"""Check every component: python3 spec/tools/check.py [component ...]"""
import random
import sys
from fractions import Fraction

from thspec import ROOT, Component, SpecError, evaluate, real
import samples


def close(a, b):
    return a == b if isinstance(a, Fraction) and isinstance(b, Fraction) else abs(real(a) - real(b)) < 1e-40 * (1 + abs(real(a)))


def broken_properties(component, given, options=None):
    """Names of the properties that one set of inputs breaks."""
    env = component.run(given, options)
    outputs, broken = component.data['outputs'], []
    for prop in component.data.get('properties') or []:
        if 'zero' in prop:
            good = close(evaluate(prop['zero'], env), Fraction(0))
        elif 'shift' in prop:
            by = Fraction(prop['shift']['by'])
            moved = component.run({**given, **{n: Fraction(str(given[n])) + by for n in prop['shift']['of']}}, options)
            good = all(close(moved[n], env[n] + by) for n in prop['shift'].get('outputs', outputs))
        elif 'scale' in prop:
            by = Fraction(prop['scale']['by'])
            larger = component.run({**given, **{n: Fraction(str(given[n])) * by for n in prop['scale']['of']}}, options)
            grows = set(prop['scale'].get('grows') or [])
            good = all(close(larger[n], env[n] * (by if n in grows else 1)) for n in outputs)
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
