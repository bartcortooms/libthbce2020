"""Check every component: python3 spec/tools/check.py [component ...] [--jobs N]

--jobs N shares the components over N processes. The result is the same.

"missing:" stands before what a component does not say yet, such as the `effect` of an option. The rest is wrong.
"""
import json
import random
import re
import sys
from fractions import Fraction

from doubts import all_faults, doubt_faults
from thspec import ENERGY, ROOT, SERVICES, Component, SpecError, SpecFault, run_of, run_there, runs_of, serves, elements, evaluate, jobs_in, parse_unit, read_yaml, real, side_by_side, words_in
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
        x is y or (x == y if isinstance(x, Fraction) and isinstance(y, Fraction) else abs(real(x) - real(y)) < 1e-30 * (size + abs(real(x))))
        for x, y in zip(a, b))


def no_less(y, x):
    if y is x or isinstance(x, Fraction) and isinstance(y, Fraction) and y >= x:
        return True
    return real(y) >= real(x) - 1e-30


def broken_properties(component, given, options=None, env=None, reached=None):
    """Names of the properties that one set of inputs breaks. Pass env if these inputs were run already.

    `reached` holds all names with another value than in a run where every property held: then the others need no look.
    """
    env = env or component.run(given, options)
    outputs, broken = component.data['outputs'], []
    given = {n: env[n] for n in given}

    def moved(prop, action):
        return component.moved({**given, **{n: change(given[n], action) for n in prop['of']}}, options, env, prop['of'])

    def rows(prop):
        """The values that a property looks at: once, or once for each element for which its condition holds."""
        index = prop.get('per')
        found = list(elements(env, component.scope, index)) if index else [env]
        return [row for row in found if not prop.get('when') or value(prop, 'when', row)]

    def value(prop, part, row):
        """A property holds for all admissible inputs, so it must have a value for them."""
        try:
            return evaluate(prop[part], row, component.scope)
        except SpecError as error:
            raise SpecFault(f'property {prop["name"]}: {error}') from error

    for prop in component.data.get('properties') or []:
        if reached is not None and ('zero' in prop or 'true' in prop):
            if not reached & frozenset().union(*(words_in(prop[part]) for part in ('zero', 'true', 'when') if part in prop)):
                continue
        chosen = rows(prop)
        if not chosen:
            continue
        if 'zero' in prop:
            good = all(close(value(prop, 'zero', row), Fraction(0), 10 ** 6) for row in chosen)
        elif 'true' in prop:
            good = all(value(prop, 'true', row) for row in chosen)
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
            good = all(no_less(y, x) for n in prop['rises'].get('outputs', outputs)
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


# The inputs with a value in the column “Conv.” of the official tables, read in all of them. See FORMAT.md, Links.
CONVENTIONAL = {
    'daylight-autonomy.Seuil_auto_lumi': '300 lx',
    'gas-engine-heat-pump-in-an-hour.theta_ECS_max': '75',
    'gas-engine-heat-pump-in-an-hour.theta_aval_ecs_nom': '55',
    'gas-water-heater.id_raccord_gnr': 'isolated',
    'heat-modules-for-heating-and-hot-water.dT_reseau_mixte': '5',
    'permission-to-cool-with-the-ground.dtheta_hyst': '1 K',
    'permission-to-cool-with-the-ground.dtheta_source': '3 K',
    'solar-loop.I_sr_min': '200 W/m²',
    'solar-loop.UA_hx': '100 W/K for each m² of collector',
    'solar-loop.alpha_p': '0.5',
    'sun-and-sky-on-a-surface.alb': '0.2',
    'sun-and-sky-on-a-surface.alb_ecl': '0.2',
    'temperatures-of-the-heating-pipes.theta_dep_ch_min': '20 °C',
    'temperatures-of-the-heating-pipes.theta_ext_lim_ch': '15 °C',
}


def conventional(component):
    """Which inputs with a conventional value do not say so."""
    faults = []
    for place, value in CONVENTIONAL.items():
        owner, name = place.split('.')
        if owner == component.id and f'{value} by convention' not in component.data['inputs'].get(name, {}).get('meaning', ''):
            faults.append(f'{place}: its meaning must say: {value} by convention')
    return faults


def settled_gaps(component):
    """A gap whose status says that something settles it is none: PROCESS.md, Gaps."""
    return [f'{component.id}: the gap {name} calls itself settled: {reading["status"]}' for name, reading in (component.data.get('readings') or {}).items()
            if reading.get('kind') == 'gap' and re.search(r'(?i)\b(?<!not )settle[sd]?\b(?! in part)', str(reading.get('status')))]


EFFECTS = ('as-printed', 'none', 'elsewhere', 'not-calculated')
STEPS = ('hour', '2 hours', 'day', 'run')
WINDOWS = ('year', 'month', 'day-before', 'nine-to-nine')
COLLECT = ('own', 'each', 'sum')
TAKE = ('one', 'all')
HOW_OFTEN = ('once', 'hour', 'day', 'day-at-nine', 'month', 'year-end', 'called')


def options(component):
    """What is wrong with the `effect` of an option, and which options without a formula lack one."""
    faults, missing = [], []
    for key, reading in component.readings.items():
        printed = not reading['options'][reading['chosen']].get('sets')
        for name, option in reading['options'].items():
            label, effect = f'{component.id}: {key}: {name}', option.get('effect')
            if name == reading['chosen'] or option.get('sets'):
                if effect:
                    faults.append(f'{label}: only an option that is neither chosen nor written out has an effect to name')
            elif not effect:
                missing.append(f'{label}: no effect')
            elif effect not in EFFECTS:
                faults.append(f'{label}: the effect is one of {", ".join(EFFECTS)}')
            elif effect == 'as-printed' and printed:
                faults.append(f'{label}: the chosen option keeps the printed formulas too')
            for other, choices in (option.get('with') or {}).items():
                found = Component.beside(other).readings if (ROOT / 'components' / f'{other}.yaml').exists() else {}
                faults += [f'{label}: with: there is no {other}.{r}={o}' for r, o in choices.items() if o not in found.get(r, {}).get('options', {})]
            places = option.get('in') or []
            places = [places] if isinstance(places, str) else places
            if places and effect != 'elsewhere':
                faults.append(f'{label}: `in` belongs to the effect elsewhere')
            if effect == 'elsewhere' and not places:
                missing.append(f'{label}: no `in`')
            faults += [f'{label}: there is no component {place}' for place in places if place != 'caller' and not (ROOT / 'components' / f'{place}.yaml').exists()]
    return faults, missing


def is_number(text):
    try:
        Fraction(text)
        return True
    except ValueError:
        return False


def times(component):
    """The same for states, lists over time and balances."""
    faults, missing, data = [], [], component.data
    indexes, inputs, state = data.get('indexes') or {}, data.get('inputs') or {}, data.get('state') or {}
    windows = {name: item['window'] for name, item in indexes.items() if isinstance(item, dict) and 'window' in item}
    for name, window in windows.items():
        if window not in WINDOWS and not (isinstance(window, list) and len(window) == 2 and int(window[0]) <= int(window[1])):
            faults.append(f'{component.id}: {name}: the window is one of {", ".join(WINDOWS)}, or [first, last]')
    faults += [f'{component.id}: {name}: {item["per"]} is not in indexes' for name, item in {**inputs, **state, **data['equations']}.items()
               if item.get('per') and item['per'] not in indexes]
    missing += [f'{component.id}: {name}: no window' for name in indexes if name in ('hour', 'day', 'month') and name not in windows]
    for name, item in {**inputs, **state}.items():
        if item.get('step', 'hour') not in STEPS:
            faults.append(f'{component.id}: {name}: the step is one of {", ".join(STEPS)}')
    faults += [f'{component.id}: {name}: a value of an earlier hour or day is a state' for name, item in inputs.items() if item.get('step', 'run') != 'run']
    for name, item in {**state, **{name: item for name, item in inputs.items() if 'initial' in item}}.items():
        first = item.get('initial')
        if item.get('per') in windows:
            if 'initial' in item and (not isinstance(first, dict) or first.get('is') != []):
                faults.append(f'{component.id}: {name}: a list over time starts empty, so its initial value is []')
            continue            # the list is as long as the past
        if not isinstance(first, dict) or 'is' not in first:
            missing.append(f'{component.id}: {name}: no initial value')
        elif item['unit'] == 'choice':
            if first['is'] not in item['one_of']:
                faults.append(f'{component.id}: {name}: the initial value is not in one_of')
        elif not is_number(first['is']) and not first['is'].isidentifier():
            faults.append(f'{component.id}: {name}: the initial value is a number or a name')
        elif first['is'] in inputs and parse_unit(inputs[first['is']]['unit']) != parse_unit(item['unit']):
            faults.append(f'{component.id}: {name}: the initial value has another unit')
    for name, item in data['equations'].items():
        if 'zero' in item:
            missing += [f'{component.id}: {name}: no {field}' for field in ('direction', 'solvable') if field not in item]
    return faults, missing


def how_often(component):
    """The same for `how_often`: when the component runs."""
    item, label = component.data.get('how_often'), component.id
    if item is None:
        return [], [f'{label}: no how_often']
    if not isinstance(item, dict) or item.get('is') not in HOW_OFTEN:
        return [f'{label}: how_often: `is` is one of {", ".join(HOW_OFTEN)}'], []
    faults, missing, caller = [], [], item.get('by')
    if not set(item) <= {'is', 'by', 'page', 'because'}:
        faults.append(f'{label}: how_often has only is, by, page and because')
    if item['is'] == 'called' and caller is None:
        missing.append(f'{label}: how_often: called, but not `by` which component')
    elif caller is not None and item['is'] != 'called':
        faults.append(f'{label}: how_often: `by` belongs to called. The runs of one hour are `runs`')
    elif caller not in (None, 'caller') and (caller == component.id or not (ROOT / 'components' / f'{caller}.yaml').exists()):
        faults.append(f'{label}: how_often: there is no other component {caller}')
    if item['is'] != 'hour' and 'page' not in item and 'because' not in item:
        missing.append(f'{label}: how_often: no page and no reason')
    if 'page' not in item and not item.get('because', 'Ours').startswith('Ours'):
        faults.append(f'{label}: how_often: a reason without a page starts with "Ours"')
    return faults, missing


def serving(component):
    """The same for `serves`: which source counts in which run."""
    faults, missing, runs = [], [], list(component.data.get('runs') or {})
    for name, item in {**component.data['inputs'], **(component.data.get('state') or {})}.items():
        label, links = f'{component.id}: {name}', item.get('from') or []
        links = [links] if isinstance(links, str) else links
        if 'serves' not in item:
            if runs and len(links) > 1:
                missing.append(f'{label}: several sources in a component with runs and no serves: say which source counts in which run, or {{}} if all count in all')
            continue
        if not isinstance(item['serves'], dict):
            faults.append(f'{label}: serves names a run, or a list of runs, for each source')
            continue
        for link, served in item['serves'].items():
            served = [served] if isinstance(served, str) else served
            if link not in links:
                faults.append(f'{label}: serves: {link} is not in `from`')
            if not served or not set(served) <= set(runs or SERVICES):
                faults.append(f'{label}: serves: {link}: the runs are {", ".join(runs or SERVICES)}')
            elif set(served) == set(runs or SERVICES):
                faults.append(f'{label}: serves: {link} serves every run: leave it out')
    for name, item, source, output in component.links():
        path = ROOT / 'components' / f'{source}.yaml'
        if run_of(item, source) == 'same' and 'serves' in item and isinstance(item['serves'], dict) and path.exists():
            theirs = Component.beside(path.stem).data.get('runs') or {}
            faults += [f'{component.id}: {name}: {source} has no run {run}, so serves must leave it out of that run' for run in runs or SERVICES
                       if run not in theirs and run not in (item.get('names') or {}) and serves(item, name, source, output, run)]
    return faults + names_of_runs(component), missing


def names_of_runs(component):
    """What is wrong with `names`: the run of a source for a run here that has another name."""
    faults, runs = [], list(component.data.get('runs') or SERVICES)
    for name, item in {**component.data['inputs'], **(component.data.get('state') or {})}.items():
        if 'names' not in item:
            continue
        label, names = f'{component.id}: {name}: names', item['names']
        if not isinstance(names, dict) or not names:
            faults.append(f'{label} gives the run of the source for a run here')
            continue
        sources = [(source, output) for other, _, source, output in component.links() if other == name and run_of(item, source) == 'same' and (ROOT / 'components' / f'{source}.yaml').exists()]
        if not sources:
            faults.append(f'{label} belongs to run: same')
        for here, there in names.items():
            if here not in runs:
                faults.append(f'{label}: the runs here are {", ".join(runs)}, and not {here}')
            elif here == there:
                faults.append(f'{label}: {here} has the same name: leave it out')
            elif sources and not any(serves(item, name, source, output, here) for source, output in sources):
                faults.append(f'{label}: no source with run: same serves {here}')
            faults += [f'{label}: {source} has no run {there}' for source, output in sources
                       if serves(item, name, source, output, here) and there not in (Component.beside(source).data.get('runs') or SERVICES)]
    return faults


# These run only in the arrangement that a `meaning` names, so without it there is no result to follow
ONLY_THERE = {'default-heating-of-a-home', 'emitter-shares-with-a-stove', 'emitter-shares-with-an-air-unit', 'flue-heat-exchanger-of-a-stove', 'losses-of-the-shared-heating-pipes', 'losses-of-the-shared-cooling-pipes', 'pipes-to-the-hot-water-substations'}
RESTRICTS = re.compile(r'\blinks? (to [\w-]+ )?(holds?|(is|are) (only|that of|those of|for))\b', re.I)


def arrangements():
    return read_yaml(ROOT / 'arrangements.yaml')


def words_of(item):
    """The words of `only_with`, as a list of (source or None for all, words)."""
    given = item.get('only_with', {})
    return [(link, [words] if isinstance(words, str) else words) for link, words in (given.items() if isinstance(given, dict) else [(None, given)])]


def words_of_runs(item):
    """The words of `run`: of each source with several runs."""
    run = item.get('run')
    return [words for source in (run if isinstance(run, dict) else []) for _, words in runs_of(item, source) if isinstance(run[source], dict)]


def arranged(component):
    """The same for `only_with`: in which arrangement a link holds."""
    faults, missing, known = [], [], arrangements()
    for name, item in {**component.data['inputs'], **(component.data.get('state') or {})}.items():
        label, links = f'{component.id}: {name}', item.get('from') or []
        links = [links] if isinstance(links, str) else links
        for words in words_of_runs(item):
            faults += [f'{label}: run: {word} is not in arrangements.yaml' for word in words if word not in known] or ([] if words else [f'{label}: run has a word, or a list of words, for each run'])
        if 'only_with' not in item:
            if links and 'serves' not in item and item.get('step') != 'run' and RESTRICTS.search(item.get('meaning', '')) and not {l.split('.')[0] for l in links} <= ONLY_THERE:
                missing.append(f'{label}: the meaning says when a link holds, and neither only_with nor serves does')
            continue
        given = words_of(item)
        if not given:
            faults.append(f'{label}: only_with is empty: leave it out')
        for link, words in given:
            if not links or link is not None and link not in links:
                faults.append(f'{label}: only_with: {link or "the input"} {"is not in `from`" if links else "has no `from`"}')
            if not words or not isinstance(words, list):
                faults.append(f'{label}: only_with has a word, or a list of words, for each source')
            else:
                faults += [f'{label}: only_with: {word} is not in arrangements.yaml' for word in words if word not in known]
    return faults, missing


def arrangement_faults():
    """Words that no link uses, and words of a house that do not exist."""
    known, used = arrangements(), set()
    for path in (ROOT / 'components').glob('*.yaml'):
        data = Component.beside(path.stem).data
        used |= {word for section in ('inputs', 'state') for item in (data.get(section) or {}).values() for words in [*(w for _, w in words_of(item)), *words_of_runs(item)] for word in words}
    faults = [f'{word}: no link has this word in only_with' for word in known if word not in used]
    for path in sorted((ROOT / 'year').glob('house*.json')):
        parts = json.loads(path.read_text(encoding='utf8')).get('arrangements', {})
        faults += [f'year/{path.name}: arrangements: {word} is not in arrangements.yaml' for part, words in parts.items() if part != 'about' for word in words if word not in known]
    return faults


def circles(component):
    """A result of the end of the year comes too late for a component that runs earlier."""
    often = (component.data.get('how_often') or {}).get('is')
    paths = ((name, source, ROOT / 'components' / f'{source}.yaml') for name, _, source, _ in component.links())
    return [f'{component.id}: {name}: {source} runs at the year-end, too late for a component that runs {often}' for name, source, path in paths
            if often in HOW_OFTEN and often != 'year-end' and path.exists() and (Component.beside(path.stem).data.get('how_often') or {}).get('is') == 'year-end'], []


# The result of a whole year that was calculated before this one. A link means a result of the same calculation
EARLIER_CALCULATION = {'solar-air-heating-need.Cef_ch'}
NAME_OF_A_COMPONENT = re.compile(r'(?<![\w.-])[a-z]+(?:-[a-z]+)+(?![\w-])')


def in_words(component):
    """Energy whose `meaning` names the component that calculates it, and that has no `from`. A program that follows the links would never bring it.

    The name of a component beside an entered value that it has too is no source."""
    faults = []
    for name, item in {**component.data['inputs'], **(component.data.get('state') or {})}.items():
        if item.get('from') or item['unit'] not in ENERGY or f'{component.id}.{name}' in EARLIER_CALCULATION:
            continue
        words = {name, *re.findall(r'\w+', item.get('meaning', ''))}
        for source in dict.fromkeys(NAME_OF_A_COMPONENT.findall(item.get('meaning', ''))):
            if source == component.id or not (ROOT / 'components' / f'{source}.yaml').exists():
                continue
            data = Component.beside(source).data
            entered = {key for key, given in data['inputs'].items() if not given.get('from')}
            if words & set(data['outputs']) or (data.get('how_often') or {}).get('is') != 'once' and not words & entered:
                faults.append(f'{component.id}: {name}: the meaning names {source} as the source of this energy, and there is no `from`')
    return faults, []


def joins(component):
    """The same for `collect`: how a link takes values from a list of another kind."""
    faults, missing = [], []
    for name, item in {**component.data['inputs'], **(component.data.get('state') or {})}.items():
        label, take, several = f'{component.id}: {name}', item.get('take'), isinstance(item.get('from'), list)
        if several and take is None:
            missing.append(f'{label}: several sources and no take')
        elif take is not None and (not several or take not in TAKE):
            faults.append(f'{label}: take is one of {", ".join(TAKE)}, for several sources')
        elif take == 'all' and not item.get('per') and 'sum' not in (item.get('collect') or {}):
            faults.append(f'{label}: a single value cannot take all sources without a sum')
    for name, item, source, output in component.links():
        path = ROOT / 'components' / f'{source}.yaml'
        label, collect = f'{component.id}: {name}', item.get('collect') or {}
        if not isinstance(collect, dict) or not set(collect) <= set(COLLECT):
            faults.append(f'{label}: collect holds {", ".join(COLLECT)}')
        elif path.exists():
            there = Component.beside(path.stem).scope.per.get(output)
            named = {word: index if isinstance(index, list) else [index] for word, index in collect.items()}
            if there and there != item.get('per') and not any(there in indexes for indexes in named.values()):
                missing.append(f'{label}: {source} gives {output} per {there}: no collect')
            wrong = [index for word, indexes in named.items() for index in indexes if word != 'sum' and index != there]
            if collect.get('sum') == 'run' and isinstance(item['from'], str) and not Component.beside(path.stem).data.get('runs'):
                faults.append(f'{label}: {source} has no runs to add up')
            if wrong and isinstance(item['from'], str):
                faults.append(f'{label}: {source} does not give {output} per {", ".join(wrong)}')
    return faults, missing


def doubts(component):
    """The same for `doubt`: where a choice could reasonably change."""
    return doubt_faults(component.id, component.readings), []


def notation(component):
    """What is wrong, and what is missing."""
    found = [part(component) for part in (options, times, joins, in_words, how_often, serving, arranged, circles, doubts)]
    return [text for faults, _ in found for text in faults], [text for _, missing in found for text in missing]


def connections(component):
    """An input or state that names its source must match an output there. A component that is not written yet is no fault."""
    paths = ((link, ROOT / 'components' / f'{link[2]}.yaml') for link in component.links())
    found = (component.broken_link(name, item, output, Component.beside(path.stem)) for (name, item, _, output), path in paths if path.exists())
    return [fault for fault in found if fault]


def check(component, tries=None, seed=1):
    # A component that solves a balance is slow to calculate. mutate.py tries it further.
    tries = tries or (60 if any('zero' in item for item in component.data['equations'].values()) else 200)
    faults = cut_texts(component) + settled_gaps(component) + component.check() + conventional(component)
    if not faults:
        wrong, missing = notation(component)
        faults = [*connections(component), *wrong, *(f'missing: {text}' for text in missing)]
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
        except SpecFault as error:
            return [f'{component.id}: {error}, for example with {given}']
        except SpecError:
            refused += 1
            if refused > 20 * tries:
                return [f'{component.id}: the sampler almost never meets the domain']
    return [f'{component.id}: broken property: {name}, for example with {given}' for name, given in seen.items()]


def check_named(name):
    return check(Component.load(name))


if __name__ == '__main__':
    words = sys.argv[1:]
    jobs = jobs_in(words)
    wanted = words or sorted(p.stem for p in (ROOT / 'components').glob('*.yaml'))
    bad = 0
    for item, faults in zip(wanted, side_by_side(check_named, wanted, jobs)):
        bad += bool(faults)
        print(f'{item}: ' + ('ok' if not faults else '\n  '.join(['', *faults])))
    # A changed choice can break a question, and a changed link an arrangement, so these are checked with one component too
    for file, faults in (('questions.yaml', all_faults()), ('arrangements.yaml', arrangement_faults())):
        bad += bool(faults)
        print(f'{file}: ' + ('ok' if not faults else '\n  '.join(['', *faults])))
    sys.exit(bool(bad))
