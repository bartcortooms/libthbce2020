"""Compare a program with a component: python3 spec/tools/compare.py component [--random N] -- command ...

The program reads one case per line as name=value pairs and prints the outputs the same way, or the word refused.
"""
import json
import random
import subprocess
import sys

import samples
from thspec import ROOT, Component, SpecError


def ask(command, cases):
    lines = ''.join(' '.join(f'{k}={v}' for k, v in case.items()) + '\n' for case in cases)
    answers = subprocess.run(command, input=lines, capture_output=True, text=True, check=True).stdout.splitlines()
    if len(answers) != len(cases):
        raise SystemExit(f'{len(cases)} cases, {len(answers)} answers')
    return [None if a.strip() == 'refused' else {k: float(v) for k, v in (p.split('=') for p in a.split())} for a in answers]


def compare(component, command, count):
    allowed = float(component.data['accuracy']['absolute'])
    cases = json.loads((ROOT / 'vectors' / f'{component.id}.json').read_text(encoding='utf8'))['cases']
    todo = [(c['id'], c['given'], None if c['expect'] == 'refused' else c['expect']) for c in cases if not c.get('readings')]
    written = len(todo)
    rng = random.Random('compare')
    for index in range(count):
        given = samples.DRAW[component.id](rng)
        try:
            values = component.run(given)
            wanted = {n: values[n] if isinstance(values[n], (str, bool)) else float(values[n]) for n in component.data['outputs']}
        except SpecError:
            wanted = None
        todo.append((f'random {index}', given, wanted))
    worst, wrong = 0, []
    for (name, _, wanted), found in zip(todo, ask(command, [given for _, given, _ in todo])):
        if wanted is None or found is None:
            if wanted is not found:
                wrong.append(f'{name}: ' + ('must be refused' if wanted is None else 'refused'))
            continue
        gap = max(abs(found[n] - v) for n, v in wanted.items())
        worst = max(worst, gap)
        if not gap <= allowed:
            wrong.append(f'{name}: off by {gap}')
    refused = sum(w is None for _, _, w in todo)
    print(f'{component.id}: {written} written and {count} random cases, {refused} to refuse, {len(wrong)} wrong, largest difference {worst:.2e}')
    print('\n'.join(wrong[:20]))
    return not wrong


if __name__ == '__main__':
    split = sys.argv.index('--')
    count = int(sys.argv[sys.argv.index('--random') + 1]) if '--random' in sys.argv[:split] else 0
    sys.exit(not compare(Component.load(sys.argv[1]), sys.argv[split + 1:], count))
