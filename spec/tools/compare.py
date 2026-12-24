"""Compare a program with a component: python3 spec/tools/compare.py component [--random N] -- command ...

The program reads one case per line as name=value pairs and prints the outputs the same way, or the word refused.
A list is written with commas and without spaces.
"""
import json
import random
import re
import subprocess
import sys
from decimal import Decimal, InvalidOperation
from fractions import Fraction

import samples
from check import flat
from thspec import ROOT, Component, SpecError
from vectors import number

NUDGE = Decimal('1e-9')


def write(value):
    return ','.join(map(str, value)) if isinstance(value, list) else str(value)


def read(text, like):
    if isinstance(like, list):
        return [read(t, like[0] if like else 0.0) for t in text.split(',')] if text else []
    return text if isinstance(like, str) else float(text)


def decimal(value):
    """A drawn value as a program can read it: a fraction such as 1/3 becomes the nearest double. Both sides then calculate with that."""
    if isinstance(value, list):
        return [decimal(v) for v in value]
    return repr(float(Fraction(value))) if isinstance(value, str) and re.fullmatch(r'-?\d+/\d+', value) else value


def ask(command, cases):
    lines = ''.join(' '.join(f'{k}={write(v)}' for k, v in case.items()) + '\n' for case in cases)
    answers = subprocess.run(command, input=lines, capture_output=True, text=True, check=True).stdout.splitlines()
    if len(answers) != len(cases):
        raise SystemExit(f'{len(cases)} cases, {len(answers)} answers')
    return [None if a.strip() == 'refused' else dict(p.split('=') for p in a.split()) for a in answers]


def distance(found, wanted):
    if isinstance(wanted, list):
        return max([0.0, *map(distance, found, wanted)]) if len(found) == len(wanted) else float('inf')
    if isinstance(wanted, str):
        return 0.0 if found == wanted else float('inf')
    return abs(found - wanted)


def neighbours(given):
    """The same case with one number moved a little to either side. Only numbers without an exact binary form: rounding cannot move the others."""
    for name, value in given.items():
        for place, one in enumerate(value if isinstance(value, list) else [value]):
            try:
                moved = [str(Decimal(str(one)) + step) for step in (NUDGE, -NUDGE)]
                if Fraction(str(one)) == Fraction(float(one)):
                    continue
            except InvalidOperation:
                continue
            for new in moved:
                yield {**given, name: [*value[:place], new, *value[place + 1:]] if isinstance(value, list) else new}


def at_a_limit(component, given, agrees):
    """Whether the program gives the result of the specification just beside this case. Then rounding may have decided a comparison."""
    for near in neighbours(given):
        try:
            values = component.run(near)
        except SpecError:
            continue
        if agrees({n: number(values[n]) for n in component.data['outputs']}):
            return True
    return False


def compare(component, command, count):
    allowed = float(component.data['accuracy']['absolute'])
    cases = json.loads((ROOT / 'vectors' / f'{component.id}.json').read_text(encoding='utf8'))['cases']
    todo = [(c['id'], c['given'], None if c['expect'] == 'refused' else c['expect']) for c in cases if not c.get('readings')]
    other = len(cases) - len(todo)
    partial = sum(expect == {} for _, _, expect in todo)
    todo = [case for case in todo if case[2] != {}]
    written = len(todo)
    rng = random.Random('compare')
    for index in range(count):
        given = {k: decimal(v) for k, v in samples.of(component.id).draw(rng).items()}
        try:
            values = component.run(given)
            wanted = {n: number(values[n]) for n in component.data['outputs']}
        except SpecError:
            wanted = None
        todo.append((f'random {index}', given, wanted))
    relative = component.data['accuracy'].get('relative') == 'yes'

    def scale(value):
        numbers = [abs(v) for v in flat(value) if not isinstance(v, str)]
        return max([1.0, *numbers]) if relative else 1.0
    worst, wrong, limits = 0, [], []
    for (name, given, wanted), found in zip(todo, ask(command, [given for _, given, _ in todo])):
        if wanted is None or found is None:
            if wanted is not found:
                wrong.append(f'{name}: ' + ('must be refused' if wanted is None else 'refused'))
            continue
        def far(expected, found=found):
            return max(distance(read(found[n], v), v) / scale(v) for n, v in expected.items())
        gap = far(wanted)
        if not gap <= allowed and name.startswith('random ') and at_a_limit(component, given, lambda near: far(near) <= 10 * float(NUDGE) + allowed):
            limits.append(name)
            continue
        worst = max(worst, gap)
        if not gap <= allowed:
            wrong.append(f'{name}: off by {gap}')
    refused = sum(w is None for _, _, w in todo)
    print(f'{component.id}: {written} written and {count} random cases, {refused} to refuse, {len(wrong)} wrong, largest difference {worst:.2e}')
    if other:
        print(f'{other} written cases left out: they follow options that are not chosen')
    if partial:
        print(f'{partial} written cases left out: they only hold intermediate values')
    if limits:
        print(f'{len(limits)} random cases lie exactly at a limit, where rounding can decide: ' + ', '.join(limits[:5]))
    print('\n'.join(wrong[:20]))
    return not wrong


if __name__ == '__main__':
    split = sys.argv.index('--')
    count = int(sys.argv[sys.argv.index('--random') + 1]) if '--random' in sys.argv[:split] else 0
    sys.exit(not compare(Component.load(sys.argv[1]), sys.argv[split + 1:], count))
