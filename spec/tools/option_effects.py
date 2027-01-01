"""What every option that we did not choose does to the yearly results of invented houses: writes year/effects.json, which doubts.py shows.
With --doubts, what the options with a doubt do in the other buildings that have a year: writes year/effects-doubts.json, which doubts.py shows too.

    python3 spec/tools/option_effects.py                      all results, all options (over an hour)
    python3 spec/tools/option_effects.py --only DH            one result, the others stay as they are
    python3 spec/tools/option_effects.py --only DH --part FOLDER     the same in FOLDER/DH.json, also if components have changed since: to measure everything in turns
    python3 spec/tools/option_effects.py --join FOLDER        effects.json from the parts of all results
    python3 spec/tools/option_effects.py --questions          the answers of questions.yaml only (ten minutes)
    python3 spec/tools/option_effects.py --doubts             the other homes (minutes) and the buildings of year/buildings (hours, with join.py)
    python3 spec/tools/option_effects.py --doubts --only Cep-cooled     some of them, the others stay as they are
    python3 spec/tools/option_effects.py --compare 5 [component.reading=option ...]    calculate the Bbio of these options, or of 5 of the file, with year.py too

The program is the translation of the components in tools/rust: build it first with spec/tools/rust/run.sh, from the same components.
Each option replaces the chosen one alone, with the options that its `with` names. An answer of questions.yaml replaces those of all its members.
A change is a number, or a word: `not-reached` if the option changes nothing in its own component in any hour, `not-used` if nothing in the house takes what it changes,
`other-result` if it changes another result of the year and not this one, such as the electricity of the appliances, and `no-result` if the calculation stops.
"""
import argparse
import json
import random
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from functools import cache
from pathlib import Path

from doubts import load_components, load_questions, measured_for

SPEC = Path(__file__).resolve().parent.parent
FILE = SPEC / 'year' / 'effects.json'
# The name of a result: the run of the program, and the line that it prints. The points of the group (Eq. 2386) and those of the building, which follow from the needs and not from
# those points, are the same Bbio: BOTH gives the one that an option changes.
BOTH = {'Bbio_pts': 'Bbio_pts_annuel'}
RUNS = {'Bbio': ('bbio', 'Bbio_pts'), 'Cep-element': ('element', 'O_Cep_annuel'), 'Cep-heat-pump': ('heat-pump', 'O_Cep_annuel'), 'DH': ('dh', 'DH'), 'Cep-stove': ('stove', 'O_Cep_annuel'), 'DH-stove': ('dh-stove', 'DH')}
HOUSES = ('base', 'heavy', 'large-windows')
# The same for --doubts, with one house each: more homes, and the results that a building of year/buildings gives
OTHER_FILE = SPEC / 'year' / 'effects-doubts.json'
OTHER_RUNS = {'Cep-cooled': ('cooled', 'O_Cep_annuel'), 'DH-cooled': ('dh-cooled', 'DH'), 'Cep-buffer': ('buffer', 'O_Cep_annuel'), 'DH-buffer': ('dh-buffer', 'DH'),
              'Cep-flats': ('flats', 'O_Cep_annuel'), 'DH-flats': ('dh-flats', 'DH[0]'), 'DH-flats-second': ('dh-flats', 'DH[1]')}
OFFICE = 'office-with-electric-radiators'       # of the other three only what the houses of effects.json do not reach: a year takes one or two minutes
BUILDINGS = {OFFICE: {'Bbio-office': ('Th-B', 'Bbio_pts'), 'DH-office': ('Th-D', 'DH'), 'Cep-office': ('Th-C', 'O_Cep_annuel')},
             'boiler-with-one-tank-for-both-services': {'Cep-boiler': ('', 'O_Cep_annuel')}, 'reversible-heat-pump-with-a-tank': {'Cep-reversible': ('', 'O_Cep_annuel')},
             'solar-tank-with-a-backup-inside': {'Cep-solar-tank': ('', 'O_Cep_annuel')}}
OTHER_ABOUT = ('seven more invented buildings in invented weather, for the options with a doubt only: a home with cooling, one with a tank for the heating, a small block of flats '
               '(YEAR.md), and the four of year/buildings: an office with electric radiators, and homes with a boiler, a reversible heat pump and a solar tank. '
               'In the last three only the doubts that the first three houses do not reach were measured.')
ABOUT = ('three invented houses in invented weather. base is the house of YEAR.md, heavy the same with thick walls that store much heat, '
         'large-windows the same with windows of twice the size. The results with a stove are those of the home of house-stove.json: '
         'a pellet stove, electric radiators, sun for the hot water, and solar panels.')


def lines(program, run, folder, *what):
    done = subprocess.run([program, 'year', run, folder, *what], capture_output=True, text=True)
    return done.stdout.splitlines() if done.returncode == 0 else None


def value(found, name):
    """The number of a line NAME = NUMBER. NAME[1] is the second one of a list, such as that of the second group of rooms."""
    name, _, at = name.partition('[')
    return next(float(l.split(' = ')[1].split(',')[int(at.rstrip(']') or 0)]) for l in found if l.startswith(f'{name} = '))


def changed(found, usual, name):
    """What an option does to the result `name`: a number, or `other-result` if it changes only other results of the year."""
    change = max((round(value(found, n) - value(usual, n), 4) for n in (name, BOTH.get(name)) if n), key=abs)
    return change or ('other-result' if results_of(found) != results_of(usual) else change)


def results_of(found):
    """Every result of the year that the program prints, rounded as the effects are. Without the values that only tell how the year went."""
    told = ('DH_h', 'changes_of_season', 'first_hour_with_a_window_open', 'reached ')
    return [(l.split(' = ')[0], [round(float(x), 4) for x in l.split(' = ')[1].split(',')]) for l in found if ' = ' in l and not l.startswith(told)]


@cache
def takers(program, run, folder):
    """(the address of every result, the results that something in this house takes)."""
    names = [l[5:] for l in lines(program, run, folder, 'names') if l.startswith('name ')]
    return names, {name for l in lines(program, run, folder, 'links') if l.startswith('link ') for name in l.split(' <- ')[1].split()}


def not_used(program, run, folder, options):
    """Whether these options change only values that nothing in the house takes, such as the flow for a heat pump on extracted air in a house without one."""
    components, (every, taken) = {o.split('.')[0] for o in options}, takers(program, run, folder)
    names = [n for n in every if n.split('.')[0].split('@')[0] in components]
    if not names:
        return False            # it runs at the end of the year only
    hours, others = ([l for l in lines(program, run, folder, 'rows=' + ','.join(names), *of) if ' = ' not in l] for of in ((), options))
    return not taken & {name for a, b in zip(hours, others) if a != b for name, x, y in zip(names, a.split(' '), b.split(' ')) if x != y}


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


def measure(program, data, result, components, questions, only_questions, folder, houses=HOUSES, wanted=None):
    """(the usual result per house, {option: {house: change}}, {answer: {house: change}}) for one result. `wanted` leaves out all other options and answers."""
    run, name = {**RUNS, **OTHER_RUNS}[result]
    usual, year, reached, possible = {}, {}, {}, set()
    for house in houses:
        data.write(SPEC, Path(folder) / f'{run}-{house}', run, house)
        found = lines(program, run, Path(folder) / f'{run}-{house}', 'reached')
        if found is None:
            sys.exit(f'{result}: the house {house} has no result. Does run.sh end without an error?')
        usual[house], year[house] = value(found, name), found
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
        if found is None:
            return 'no-result'
        return changed(found, year[house], name) or ('not-used' if not_used(program, run, Path(folder) / f'{run}-{house}', known) else 0.0)

    chosen = {f'{c}.{k}={r["chosen"]}' for c, d in components.items() for k, r in (d.get('readings') or {}).items()}
    singles = {} if only_questions else {o: together(o, components) for o in sorted(possible - chosen) if wanted is None or o in wanted}
    joint = {a: options for a, options in answers(questions, components).items() if any(o in possible for o in options) and (wanted is None or a in wanted)}
    with ThreadPoolExecutor(3) as pool:
        jobs = [(house, options) for options in [*singles.values(), *joint.values()] for house in houses]
        changes = iter(list(pool.map(change, jobs)))
    rows = [{house: next(changes) for house in houses} for _ in range(len(singles) + len(joint))]
    return usual, dict(zip(singles, rows)), dict(zip(joint, rows[len(singles):]))


# --- The buildings of year/buildings, with join.py
def in_building(name, kind, options, before, tries=()):
    """(the results at the end of the year, the `tries` that give another result in their component in any hour), or None if the calculation stops."""
    import fast
    import join
    from thspec import Component, SpecError
    chosen, others = {}, {}
    for option in options:
        member, choice = option.split('=')
        chosen.setdefault(member.split('.')[0], {})[member.split('.')[1]] = choice
    for option in tries:
        others.setdefault(option.split('.')[0], []).append(option)
    reached = set()

    class Joined(join.Join):
        def load(self, component):
            new = component not in self.items
            items = super().load(component)
            if new and (component in chosen or component in others):
                c = Component.load(component)
                usual = self.made[component] = fast.compiled(c, chosen.get(component))
                left = {o: fast.compiled(c, {o.split('=')[0].split('.')[1]: o.split('=')[1]}) for o in others.get(component, ())}
                if left:
                    def run(given):
                        found = usual(given)
                        for option, other in list(left.items()):
                            try:
                                same = other(given) == found
                            except fast.Refused:
                                same = False
                            if not same:
                                reached.add(option)
                                del left[option]
                        return found
                    self.made[component] = run
            return items
    home = join.Joined(join.calculations(join.read(name))[kind])
    try:
        year = Joined(home)
        year.before = before
        end = year.whole()
    except (join.NoValue, fast.Refused, SpecError, IndexError):      # IndexError: a week or a month that a timetable does not have
        return None
    return {'year': {join.full_address(home, *step): join.tidy(end[join.address(*step)]) for step in home.steps('end')}}, reached


def result_of(end, key):
    return next(found[key] for found in end['year'].values() if key in found)


def usual_building(name):
    """({calculation: results}, {calculation: the options that it reaches}) with the chosen options."""
    components, before, reached = load_components(), {}, {}
    single, both = with_formula(components, load_questions())
    tries = sorted({o for of in (*single.values(), *both.values()) for o in of})
    for kind, _ in BUILDINGS[name].values():
        before[kind], reached[kind] = in_building(name, kind, (), before, tries)
    return before, reached


def has_formula(option):
    from thspec import Component
    member, choice = option.split('=')
    component, key = member.split('.')
    c = Component.load(component)
    return c.equations({key: choice}) != c.equations()


def with_formula(components, questions):
    """({option: the options to calculate}, {answer: the same}) of the doubts, as far as they have a formula."""
    options, wanted = measured_for(components, questions)
    single = {o: [x for x in together(o, components) if has_formula(x)] for o in options if has_formula(o)}
    both = {a: [o for o in of if has_formula(o)] for a, of in answers(questions, components).items() if a in wanted}
    return single, {a: of for a, of in both.items() if of}


def changed_building(job):
    """{result: change} of one building with some options. The summer comfort goes into the energy use, so that one follows if the first changes."""
    name, options, usual, reached = job
    before, found = dict(usual), {}
    for result, (kind, key) in BUILDINGS[name].items():
        if not reached[kind] & set(options) and before == usual:
            found[result] = 'not-reached'
            continue
        end = in_building(name, kind, options, before)
        if end is None:
            found[result] = 'no-result'
            continue
        found[result] = round(result_of(end[0], key) - result_of(usual[kind], key), 4)
        if found[result]:
            before[kind] = end[0]
    return found


def buildings(names, components, questions, workers):
    """The parts of the file for these buildings: (results, options, answers)."""
    results, options, joint = {}, {}, {}
    single, both = with_formula(components, questions)
    houses = json.loads(FILE.read_text(encoding='utf8'))
    known = {what for of in (houses['options'], houses['answers']) for what, found in of.items() if any(not isinstance(c, str) for h in found.values() for c in h.values())}
    with ProcessPoolExecutor(workers) as pool:
        for name, (usual, reached) in zip(names, pool.map(usual_building, names)):
            results |= {r: {'base': round(result_of(usual[kind], key), 4)} for r, (kind, key) in BUILDINGS[name].items()}
            any_of = set().union(*reached.values())
            print(f'{name}: {({r: results[r]["base"] for r in BUILDINGS[name]})}, {len(any_of)} options reached', flush=True)
            jobs = [(target, what, of) for target, all_of in ((options, single), (joint, both)) for what, of in all_of.items() if any_of & set(of) and (name == OFFICE or what not in known)]
            for (target, what, _), found in zip(jobs, pool.map(changed_building, [(name, of, usual, reached) for *_, of in jobs])):
                print(f'  {what}: {found}', flush=True)
                for result, change in found.items():
                    target.setdefault(what, {})[result] = {'base': change}
    return results, options, joint


def doubts(asked, components, questions):
    """year/effects-doubts.json."""
    data = json.loads(OTHER_FILE.read_text(encoding='utf8')) if OTHER_FILE.exists() else {}
    versions, wanted = {name: item['version'] for name, item in components.items()}, set().union(*measured_for(components, questions))
    everything = [*OTHER_RUNS, *(r for b in BUILDINGS.values() for r in b)]
    if asked.only and data.get('versions') != versions:
        print('the components have changed since: what is not measured now is left out')
    keep = data if asked.only and data.get('versions') == versions else {}
    now = asked.only or everything
    results, options, joint = keep.get('results', {}), keep.get('options', {}), keep.get('answers', {})
    for found in (*options.values(), *joint.values()):
        for result in now:
            found.pop(result, None)
    parts = []
    homes = [r for r in now if r in OTHER_RUNS]
    if homes:
        sys.path.insert(0, str(asked.rust.resolve()))
        import data as houses
        with tempfile.TemporaryDirectory() as folder:
            for result in homes:
                usual, singles, both = measure(asked.program.resolve(), houses, result, components, questions, False, folder, ('base',), wanted)
                parts.append(({result: {h: round(v, 4) for h, v in usual.items()}}, {o: {result: c} for o, c in singles.items()}, {o: {result: c} for o, c in both.items()}))
                print(f'{result}: {parts[-1][0][result]}, {len(singles)} options, {len(both)} answers', flush=True)
    names = [name for name, of in BUILDINGS.items() if set(of) & set(now)]
    if names:
        parts.append(buildings(names, components, questions, asked.workers))
    for part in parts:
        results |= part[0]
        for all_of, new in ((options, part[1]), (joint, part[2])):
            for what, changes in new.items():
                all_of.setdefault(what, {}).update(changes)
    # an option that no building reaches says nothing here
    seen = lambda all_of: {k: v for k, v in all_of.items() if any(c != 'not-reached' for of in v.values() for c in of.values())}
    write({**whole(versions, {r: results[r] for r in everything if r in results}, seen(options), seen(joint)), 'about': OTHER_ABOUT}, OTHER_FILE)
    return 0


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
        result = run.result()
        points = result['year']['Bbio_pts'], run.run('bbio-of-a-group', {}, **result['months'])['Bbio_pts_annuel']
        found = max((x - data['results']['Bbio']['base'] for x in points), key=abs)
        good = abs(found - measured.get(option, 0)) < 1e-3
        wrong += not good
        print(f'{option}: {found:+.4f} here, {measured.get(option, 0):+.4f} in the file' + ('' if good else '  DIFFERENT'), flush=True)
    return wrong


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--rust', type=Path, default=SPEC / 'tools' / 'rust', help='another folder with data.py, which knows the houses')
    parser.add_argument('--program', type=Path, default=SPEC / 'tools' / 'rust' / 'build' / 'thbce')
    parser.add_argument('--only', choices=[*RUNS, *OTHER_RUNS, *(r for b in BUILDINGS.values() for r in b)], action='append')
    parser.add_argument('--doubts', action='store_true')
    parser.add_argument('--workers', type=int, default=2, help='so many years of year/buildings side by side')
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
    if any((r in RUNS) == asked.doubts for r in asked.only or ()):
        parser.error('--doubts has other results than the usual run')
    if not asked.program.exists() and not (asked.doubts and asked.only and not set(asked.only) & set(OTHER_RUNS)):
        parser.error(f'{asked.program} does not exist: run spec/tools/rust/run.sh first')
    if asked.doubts:
        return doubts(asked, load_components(), load_questions())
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
