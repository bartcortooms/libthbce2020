"""What every option that we did not choose does to the yearly results of invented houses: writes year/effects.json, which doubts.py shows.

    python3 spec/tools/option_effects.py                      all results, all options (over an hour)
    python3 spec/tools/option_effects.py --only DH            one result, the others stay as they are
    python3 spec/tools/option_effects.py --only DH --part FOLDER     the same in FOLDER/DH.json, also if components have changed since: to measure everything in turns
    python3 spec/tools/option_effects.py --join FOLDER        effects.json from the parts of all results
    python3 spec/tools/option_effects.py --questions          the answers of questions.yaml only (ten minutes)
    python3 spec/tools/option_effects.py --compare 5 [component.reading=option ...]    calculate the Bbio of these options, or of 5 of the file, with year.py too

The program is the translation of the components in tools/rust: build it first with spec/tools/rust/run.sh, from the same components.
Each option replaces the chosen one alone, with the options that its `with` names. An answer of questions.yaml replaces those of all its members.
"""
import argparse
import json
import random
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from doubts import load_components, load_questions

SPEC = Path(__file__).resolve().parent.parent
FILE = SPEC / 'year' / 'effects.json'
# The name of a result: the run of the program, and the line that it prints
RUNS = {'Bbio': ('bbio', 'Bbio_pts'), 'Cep-element': ('element', 'O_Cep_annuel'), 'Cep-heat-pump': ('heat-pump', 'O_Cep_annuel'), 'DH': ('dh', 'DH'), 'Cep-stove': ('stove', 'O_Cep_annuel'), 'DH-stove': ('dh-stove', 'DH')}
HOUSES = ('base', 'heavy', 'large-windows')
ABOUT = ('three invented houses in invented weather. base is the house of YEAR.md, heavy the same with thick walls that store much heat, '
         'large-windows the same with windows of twice the size. The results with a stove are those of the home of house-stove.json: '
         'a pellet stove, electric radiators, sun for the hot water, and solar panels.')


def lines(program, run, folder, *what):
    done = subprocess.run([program, 'year', run, folder, *what], capture_output=True, text=True)
    return done.stdout.splitlines() if done.returncode == 0 else None


def value(found, name):
    return next(float(l.split(' = ')[1]) for l in found if l.startswith(f'{name} = '))


def together(option, components):
    """The option, and those that its `with` names."""
    member, choice = option.split('=')
    component, key = member.split('.')
    more = components[component]['readings'][key]['options'][choice].get('with') or {}
    return [option, *(f'{c}.{r}={o}' for c, choices in more.items() for r, o in choices.items() if f'{c}.{r}' != member)]


def answers(questions, components):
    """{question=answer: the options of its members that differ from the chosen ones}."""
    found = {}
    for name, item in questions.items():
        if len(item['members']) == 1:
            continue            # the option itself is measured
        for answer in item['answers']:
            if answer == item['follows']:
                continue
            options = [f'{member}={given[answer]}' for member, given in item['members'].items() if answer in given
                       and components[member.split('.')[0]]['readings'][member.split('.')[1]]['chosen'] != given[answer]]
            found[f'{name}={answer}'] = options
    return found


def measure(program, data, result, components, questions, only_questions, folder):
    """(the usual result per house, {option: {house: change}}, {answer: {house: change}}) for one result."""
    run, name = RUNS[result]
    usual, reached, possible = {}, {}, set()
    for house in HOUSES:
        data.write(SPEC, Path(folder) / f'{run}-{house}', run, house)
        found = lines(program, run, Path(folder) / f'{run}-{house}', 'reached')
        if found is None:
            sys.exit(f'{result}: the house {house} has no result. Does run.sh end without an error?')
        usual[house] = value(found, name)
        for l in found:
            if l.startswith('reached '):
                _, component, reading, option, times = l.split()
                possible.add(f'{component}.{reading}={option}')
                reached[f'{component}.{reading}={option}', house] = int(times) > 0

    def change(job):
        house, options = job
        known = [o for o in options if o in possible]
        if not any(reached.get((o, house)) for o in known):
            return 'not-reached'
        found = lines(program, run, Path(folder) / f'{run}-{house}', *known)
        return 'no-result' if found is None else round(value(found, name) - usual[house], 4)

    chosen = {f'{c}.{k}={r["chosen"]}' for c, d in components.items() for k, r in (d.get('readings') or {}).items()}
    singles = {} if only_questions else {o: together(o, components) for o in sorted(possible - chosen)}
    joint = {a: options for a, options in answers(questions, components).items() if any(o in possible for o in options)}
    with ThreadPoolExecutor(3) as pool:
        jobs = [(house, options) for options in [*singles.values(), *joint.values()] for house in HOUSES]
        changes = iter(list(pool.map(change, jobs)))
    rows = [{house: next(changes) for house in HOUSES} for _ in range(len(singles) + len(joint))]
    return usual, dict(zip(singles, rows)), dict(zip(joint, rows[len(singles):]))


def whole(versions, results, options, joint):
    return {'about': ABOUT, 'versions': versions, 'results': results, 'options': {k: v for k, v in sorted(options.items()) if v}, 'answers': {k: v for k, v in sorted(joint.items()) if v}}


def join(folder):
    """One file from the parts of all results, if they were measured from the same components as those of today."""
    parts = {result: json.loads((folder / f'{result}.json').read_text(encoding='utf8')) for result in RUNS}
    versions = {name: item['version'] for name, item in load_components().items()}
    if old := [result for result, part in parts.items() if part['versions'] != versions]:
        sys.exit(f'measured from other versions of the components: {", ".join(old)}')
    results, options, joint = {}, {}, {}
    for part in parts.values():
        results |= part['results']
        for all_of, found in ((options, part['options']), (joint, part['answers'])):
            for name, changes in found.items():
                all_of.setdefault(name, {}).update(changes)
    write(whole(versions, results, options, joint))
    return 0


def write(data, file=FILE):
    """One option on each line, so that a change is easy to see."""
    def block(items):
        return '{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in items.items()) + '\n }'
    file.write_text('{\n' + ',\n'.join(f' {json.dumps(k)}: ' + (block(v) if isinstance(v, dict) else json.dumps(v, ensure_ascii=False))
                                       for k, v in data.items()) + '\n}\n', encoding='utf8')


def compare(options, some):
    """The same Bbio of the first house from year.py, which shares no code with the Rust program."""
    import year
    data = json.loads(FILE.read_text(encoding='utf8'))
    measured = {o: houses['Bbio']['base'] for o, houses in data['options'].items() if isinstance(houses.get('Bbio', {}).get('base'), float) and houses['Bbio']['base']}
    components, wrong = load_components(), 0
    for option in options or random.Random(1).sample(sorted(measured), min(some, len(measured))):
        run, _ = year.whole_year(year.Components(year.options_of(together(option, components))))
        found = run.result()['year']['Bbio_pts'] - data['results']['Bbio']['base']
        good = abs(found - measured.get(option, 0)) < 1e-3
        wrong += not good
        print(f'{option}: {found:+.4f} here, {measured.get(option, 0):+.4f} in the file' + ('' if good else '  DIFFERENT'), flush=True)
    return wrong


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--rust', type=Path, default=SPEC / 'tools' / 'rust', help='another folder with data.py, which knows the houses')
    parser.add_argument('--program', type=Path, default=SPEC / 'tools' / 'rust' / 'build' / 'thbce')
    parser.add_argument('--only', choices=RUNS, action='append')
    parser.add_argument('--part', type=Path, metavar='FOLDER')
    parser.add_argument('--join', type=Path, metavar='FOLDER')
    parser.add_argument('--questions', action='store_true')
    parser.add_argument('--compare', type=int, metavar='HOW_MANY')
    parser.add_argument('options', nargs='*')
    asked = parser.parse_args()
    if asked.compare is not None:
        return 1 if compare(asked.options, asked.compare) else 0
    if asked.join:
        return join(asked.join)
    if asked.part and asked.questions:
        parser.error('--part has the options and the answers')
    if not asked.program.exists():
        parser.error(f'{asked.program} does not exist: run spec/tools/rust/run.sh first')
    sys.path.insert(0, str(asked.rust.resolve()))
    import data as houses
    components, questions = load_components(), load_questions()
    data = json.loads(FILE.read_text(encoding='utf8')) if FILE.exists() and not asked.part else {}
    versions = {name: item['version'] for name, item in components.items()}
    wanted = asked.only or list(RUNS)
    if not asked.part and (asked.questions or set(wanted) != set(RUNS)) and data.get('versions') != versions:
        parser.error('the components have changed since: measure everything again')
    results, options, joint = data.get('results', {}), {} if set(wanted) == set(RUNS) and not asked.questions or asked.part else data['options'], data.get('answers', {})
    joint = {a: found for a, found in joint.items() if a in answers(questions, components)}
    with tempfile.TemporaryDirectory() as folder:
        for result in wanted:
            if asked.part:
                results, options, joint = {}, {}, {}
            usual, singles, both = measure(asked.program.resolve(), houses, result, components, questions, asked.questions, folder)
            results[result] = {house: round(v, 4) for house, v in usual.items()}
            for old, new, done in ((options, singles, not asked.questions), (joint, both, True)):
                for found in old.values() if done else ():
                    found.pop(result, None)
                for name, houses_of in new.items():
                    old.setdefault(name, {})[result] = houses_of
            print(f'{result}: {results[result]}, {len(singles)} options, {len(both)} answers', flush=True)
            if asked.part:
                asked.part.mkdir(parents=True, exist_ok=True)
                write(whole(versions, results, options, joint), asked.part / f'{result}.json')
    if asked.part:
        return 0
    write(whole(versions, results, options, joint))
    return 0


if __name__ == '__main__':
    sys.exit(main())
