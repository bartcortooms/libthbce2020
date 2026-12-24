"""What each option that is not chosen does to the result of a year: effects.py SPEC PROGRAM FOLDER RUN [HOUSE ...]
RUN is bbio, element, heat-pump, stove, dh, or dh- and one of these homes, HOUSE one of data.HOUSES (default: base). Writes FOLDER/effects-RUN.md. Two years are calculated at a time.
An option that gives no other result in its own component in any hour is not calculated again: it is not reached."""
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import yaml

import data

spec, program, folder, run = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3]), sys.argv[4]
houses = sys.argv[5:] or ['base']
here = Path(__file__).parent
main = 'DH' if run.startswith('dh') else 'Bbio_pts' if run == 'bbio' else 'O_Cep_annuel'


def year(house, *what):
    done = subprocess.run([program, 'year', run, folder / f'{run}-{house}', *what], capture_output=True, text=True)
    return done.stdout.splitlines() if done.returncode == 0 else done.stderr.strip()


def change(job):
    """The change of the result, or why there is none."""
    house, options = job
    lines = year(house, *options)
    return lines if isinstance(lines, str) else result(lines) - base[house]


def result(lines): return next(float(l.split(' = ')[1]) for l in lines if l.startswith(f'{main} = '))


base, reached = {}, {}
for house in houses:
    data.write(spec, folder / f'{run}-{house}', run, house)
    lines = year(house, 'reached')
    if isinstance(lines, str):
        sys.exit(f'{house}: {lines}')
    base[house] = result(lines)
    for l in lines:
        if l.startswith('reached '):
            _, component, reading, option, n = l.split()
            reached.setdefault((component, reading, option), {})[house] = int(n)

runs, missed, unknown, without = [], [], [], []
for component in sorted({k[0] for k in reached}):
    for reading, r in (yaml.load((spec / 'components' / f'{component}.yaml').read_text(encoding='utf8'), Loader=getattr(yaml, 'CBaseLoader', yaml.BaseLoader)).get('readings') or {}).items():
        for option, x in r['options'].items():
            key = component, reading, option
            if option == r['chosen']:
                continue
            if any(reached.get(key, {}).values()):
                runs.append((' | '.join(key), [f'{component}.{reading}={option}']))
            elif key in reached:
                missed.append(key)
            else:
                (without if x.get('effect') == 'none' else unknown).append((*key, ' '.join(x.get('says', '').split())))
pairs = [l.rstrip('\n').split('\t') for l in open(here / 'pairs.tsv')]
pairs = [(what, options.split()) for what, options in pairs if all(tuple(o.replace('=', '.').split('.')) in reached for o in options.split())]

with ThreadPoolExecutor(2) as pool:
    found = list(pool.map(change, [(h, options) for _, options in runs + pairs for h in houses]))
    rows = [(name, options, found[n * len(houses):(n + 1) * len(houses)]) for n, (name, options) in enumerate(runs + pairs)]
    refused = [(name, options, h, c) for name, options, changes in rows for h, c in zip(houses, changes) if isinstance(c, str)]
    hours = list(pool.map(lambda r: year(r[2], *r[1], 'refusals'), refused))


def size(row): return max([abs(c) for c in row[2] if not isinstance(c, str)], default=0)
def cell(c): return 'no result' if isinstance(c, str) else '0' if abs(c) < 1e-6 else f'{c:+.2f}' if abs(c) >= 0.01 else f'{c:+.0e}'
def table(head, rows): return ['', '| ' + ' | '.join(head) + ' |', '|' + ' --- |' * len(head), *('| ' + ' | '.join(map(str, r)) + ' |' for r in rows)]


single, together = rows[:len(runs)], rows[len(runs):]
single.sort(key=size, reverse=True)
quiet = [r for r in single if size(r) < 1e-6 and not any(isinstance(c, str) for c in r[2])]
lacks = dict(l.rstrip('\n').split('\t') for l in open(here / 'lacks.tsv'))
def lack(c, r): return lacks.get(f'{run}:{c}.{r}') or lacks.get(f'{c}.{r}') or lacks.get(r) or ''
place = ['Component', 'Reading', 'Option']
out = [f'# What each option does to {main}', '', 'One option at a time, in place of the chosen one. The house and the weather are invented. **The numbers say where an answer matters most for these houses, not which option is right.**', '',
       ', '.join(f'{h}: {main} {b:.2f}' for h, b in base.items()) + '.',
       '', f'## {len(single) - len(quiet)} options that change it, or give no result', *table([*place, *houses], [(name, *map(cell, c)) for name, o, c in single if (name, o, c) not in quiet]),
       '', '## Options that belong together', *table(['Together', *houses], [(name, *map(cell, c)) for name, _, c in together]),
       '', '## Without a result', '', 'Hours refused: each hour taken beside the year with the chosen readings.',
       *table([*place, 'House', 'Why', 'Hours refused'], [(name if ' | ' in name else f'{name} | | ', h, why, n[-1].split(',')[0] if isinstance(n, list) else n) for (name, _, h, why), n in zip(refused, hours)]),
       '', f'## {len(quiet)} options that change another result only', *table(place, [(r[0],) for r in quiet]),
       '', f'## {len(missed)} options that these houses do not reach', '', 'The formula differs, and in no hour does a result. In another house it can.', *table([*place, 'What the houses lack'], [(*k, lack(*k[:2])) for k in missed]),
       '', f'## {len(unknown)} options that are not calculated', '', '**Their effect is unknown, not zero.**', *table([*place, 'What it says'], [(*k, t[:160].replace('|', '/')) for *k, t in unknown]),
       '', f'## {len(without)} options without effect on any result, as the component says', *table([*place, 'What it says'], [(*k, t[:160].replace('|', '/')) for *k, t in without])]
(folder / f'effects-{run}.md').write_text('\n'.join(out) + '\n')
print(f'{folder}/effects-{run}.md: {len(single) - len(quiet)} change it or give no result, {len(quiet)} another result only, {len(missed)} not reached, {len(unknown)} not calculated')
