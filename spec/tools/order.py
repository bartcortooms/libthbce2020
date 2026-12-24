"""The order of the calculations in spec/year/order.yaml: check it, and write it out for one hour.

    python3 spec/tools/order.py                          check it against the links, how_often and the texts of the components, and the files with values.py
    python3 spec/tools/order.py --year cooled --hour 33  the calculations of that hour, one per line, in order. Hour 0 is before the first hour, 8761 the end of the year
    python3 spec/tools/order.py --year cooled --hour 33 --sources    and where each input with a link comes from
    python3 spec/tools/order.py --with-year.py           compare the Bbio with what tools/year.py calculates in its first two days
    python3 spec/tools/order.py --program build/thbce build/data     compare all fourteen years with the Rust program: the order, year/checks.json, and every value taken from the files. rust/run.sh does this

A link means a result from earlier in the same hour, or the last one of a component that runs less often. A calculation that would need a later one is an error,
unless order.yaml names it under `exceptions`. An exception that nothing needs is an error too. An address is component@thing/run, as in given.json.
"""
import argparse
import itertools
import json
import re
import subprocess
import sys

import yaml

from thspec import ROOT, Component, run_there, runs_of, serves

FOLDER = ROOT / 'year'
GROUPS = ('first-hour', 'midnight', 'nine')
FREE = ('hall-gives-air', 'first-is-called', 'second-is-called')
KEYS = {'do', 'in', 'homes', 'at', 'if', 'each', 'for', 'first'}
PARTS = ('ahead', 'ahead_end', 'once', 'hour', 'end')
ELEMENTS, ELEMENT = {'wall': 'k', 'bridge': 'l', 'window': 'w'}, re.compile(r'[klw]\d+')
GROUP = re.compile(r'g\d')
SERVICES = {'heats-rooms': 'heating', 'makes-hot-water': 'hot-water'}
USE = 'id_fonction'      # the input with the service, in a component without runs
END = 8761
components = {}


def component(name):
    if name not in components:
        components[name] = Component.load(name).data
    return components[name]


def listed(value):
    return [] if value is None else [value] if isinstance(value, str) else list(value)


def read(name):
    return json.loads((FOLDER / name).read_text(encoding='utf8'))


def join(a, b):
    """The tag of b inside a. heating inside heating is heating."""
    return b if not a or a == b else a if not b else f'{a}/{b}'


def address(name, tag):
    return f'{name}@{tag}' if tag else name


def surfaces(groups):
    """The walls, thermal bridges and windows of each group. A wall that lies face down sees no sun and no sky."""
    return {g: {'surface': [f'k{n}' for n, w in enumerate(of['walls']) if w['beta_k'] < 180] + [f'l{n}' for n in range(len(of['bridges']))]
                + [f'w{n}' for n in range(len(of['windows']))], 'window': [f'w{n}' for n in range(len(of['windows']))]} for g, of in groups.items()}


def in_order(tag):
    """To sort the elements of a list by their number: w10 comes after w9, not after w1."""
    return [int(part) if part.isdigit() else part for part in re.split(r'(\d+)', tag)]


class Order:
    def __init__(self, data=None):
        self.data = data or yaml.load((FOLDER / 'order.yaml').read_text(encoding='utf8'), Loader=yaml.BaseLoader)
        self.years = self.data['years']
        house, flats = read('house.json'), read('house-flats.json')
        self.surfaces = {}
        for home in {year['home'] for year in self.years.values()}:
            groups = [(f'g{n}', g) for n, g in enumerate(flats['groups'])] if home == 'flats' else [('', house)]
            self.surfaces[home] = surfaces(dict(groups))
        self.clock = None

    def when(self, hour):
        """The words of `at` that are true of this hour."""
        if self.clock is None:
            import fast
            run = fast.compiled(Component.load('legal-time'))
            self.clock = [run({'h': h}) for h in range(1, END)]
        now, true = self.clock[hour - 1], set()
        if hour == 1:
            true |= {'first-hour', 'first-hour-or-nine'}
        if now['IHJ'] == 1:
            true.add('midnight')
        if now['Hleg_deb'] == 9:
            true |= {'nine', 'first-hour-or-nine'} | ({'nine-after-the-first'} if now['j'] > 1 else set())
        if hour == END - 1 or self.clock[hour]['IMOIS'] != now['IMOIS']:
            true.add('last-hour-of-a-month')
        return true

    def expand(self, part, year, true=frozenset(), groups=None, givers=1):
        """The (component, tag) of a part in order. `true` has the words of `at` and `if` that hold, `groups` the order of the groups where it matters. The first `givers` of these give air to the hall."""
        home, kind = self.years[year]['home'], self.years[year]['calculation']
        all_groups, found = list(self.surfaces[home]), []

        def walk(steps, tag, group):
            for step in steps:
                if isinstance(step, str):
                    name, _, run = step.partition('@')
                    found.append((name, join(tag, run)))
                    continue
                if 'homes' in step and home not in listed(step['homes']) or 'in' in step and kind not in listed(step['in']) or 'at' in step and step['at'] not in true:
                    continue
                if step.get('if') and (step['if'] not in true or step['if'] == 'hall-gives-air' and [group] != (groups or all_groups)[givers:givers + 1]):
                    continue
                each = step.get('each')
                if each == 'group':
                    for g in (groups or all_groups) if 'first' in step else all_groups:
                        walk(step['do'], join(tag, g), g)
                elif each in ('surface', 'window'):
                    for one in self.surfaces[home][group or ''][each]:
                        walk(step['do'], join(tag, one), group)
                elif each == 'generation':
                    for one in self.data['each']['generation'][home]:
                        walk(step['do'], join(tag, one), group)
                elif each == 'month':
                    for _ in range(12):
                        walk(step['do'], tag, group)
                else:
                    walk(step['do'], '' if step.get('for') == 'zone' else join(tag, step.get('for', '')), group)
        walk(self.data[part], '', None)
        return found

    def ways(self, year, hour):
        """Every order that this hour can have: which groups give air to the hall, and which heat pumps are called, is known only then."""
        home, true = self.years[year]['home'], self.when(hour)
        if home != 'flats':
            return [self.expand('hour', year, true)]
        return [self.expand('hour', year, true | set(free), list(groups)) for groups in itertools.permutations(self.surfaces[home])
                for n in range(len(FREE) + 1) for free in itertools.combinations(FREE, n)]

    def of_hour(self, year, hour):
        """The order of one hour, with both heat pumps called and air through the hall in `flats`."""
        if hour == 0:
            return self.expand('ahead', year, {'midnight'}) + self.expand('ahead_end', year) + self.expand('once', year)
        return self.expand('end', year) if hour == END else self.expand('hour', year, self.when(hour) | set(FREE))

    # --- The file itself
    def faults(self):
        """Words that the file does not explain, components that do not exist, runs that a component does not have, and what runs at another time than its how_often says."""
        found = []
        allowed = {'once': {'once', 'first-hour', 'ahead_end'}, 'day': {'midnight', 'first-hour-or-nine'},     # the second only without a generation, see YEAR.md
                   'day-at-nine': {'nine', 'nine-after-the-first'}, 'month': {'last-hour-of-a-month', 'month'}, 'year-end': {'end', 'ahead_end'}}

        def walk(steps, part, at):
            for step in steps:
                if isinstance(step, dict):
                    found.extend(f'{part}: {key} is no key of a step' for key in set(step) - KEYS)
                    for key in ('at', 'if', 'each'):
                        if key in step and step[key] not in self.data[key]:
                            found.append(f'{part}: {key}: {step[key]} is not explained')
                    found.extend(f'{part}: no home {home}' for home in listed(step.get('homes')) if home not in self.surfaces)
                    walk(step['do'], part, at | {step.get('at'), step.get('each') if step.get('each') == 'month' else None} - {None})
                    continue
                name, _, run = step.partition('@')
                try:
                    data = component(name)
                except FileNotFoundError:
                    found.append(f'{part}: no component {name}')
                    continue
                often = data['how_often']['is']
                if part != 'ahead' and not at & allowed.get(often, at) and often not in ('hour', 'called'):
                    found.append(f'{part}: {name} runs {often} by its how_often, and here {", ".join(sorted(at))}')
        for part in PARTS:
            walk(self.data[part], part, {part})
        for year in self.years:
            for name, tag in {step for hour in (0, 1, 9, 33, 8760, END) for step in self.of_hour(year, hour)}:
                if tag and name in components and component(name).get('runs') and tag.split('/')[-1] not in component(name)['runs']:
                    found.append(f'{year}: {address(name, tag)} is none of the runs {", ".join(component(name)["runs"])}')
        return sorted(set(found))


class Sources:
    """The words that are true in one year, and what a link then means."""

    def __init__(self, order, year):
        home, kind = order.years[year]['home'], order.years[year]['calculation']
        files = ['house.json'] if kind == 'Th-B' else ['house-dh.json'] if home == 'house' else ['house-cep.json'] + ([f'house-{home}.json'] if home not in ('element', 'heat-pump') else [])
        self.order, self.year, self.words, self.files, last = order, year, {}, None, {}
        for file in files:
            last = read(file)
            self.words |= last.get('arrangements', {})
        # what is true of a pair or of single emitters stands beside the thing itself
        for thing, part in last.items():
            if isinstance(part, dict) and 'part_of' in part:
                for one in (thing, part['part_of']):
                    self.words[one] = [*self.words.get(one, []), 'loop-of-this-tank']
        emitters = last.get('emitters', {})
        self.of_emitters = {word for words in emitters.get('arrangements', []) for word in words}
        self.on_networks = bool(emitters.get('generation'))       # then a list with a value for each network asks each of them
        for one in emitters.get('generation', []):
            self.words[one] = [*self.words.get(one, []), 'emitter-on-this-network']
        self.words['hot-water'] = self.words.get('hot-water', []) + self.words.get(home if home == 'heat-pump' else 'element', [])
        self.given = {(i['component'], i.get('use', ''), i['input']) for i in read('given.json')['inputs'] if 'component' in i and year in i.get('runs', [year])}
        self.steps = {hour: order.of_hour(year, hour) for hour in (0, 1, 2, 9, 25, 33, 8760, END)}
        self.all = {}
        for steps in self.steps.values():
            for name, tag in steps:
                self.all.setdefault(name, set()).add(tag)

    def true(self, word, tag, per=None):
        if per == 'emitter' and word in self.of_emitters or per == 'dp' and word == 'emitter-on-this-network' and self.on_networks:
            return True
        thing = tag.split('/')[0]
        return any(word in self.words.get(part, []) for part in ('house', thing or 'generation', tag))

    def is_given(self, name, tag, key):
        parts = tag.split('/')
        without_group = '/'.join(p for p in parts if not GROUP.fullmatch(p))
        return any((name, use, key) in self.given for use in {tag, without_group, parts[-1]})

    def use(self, name, tag):
        """The service of a component without runs, if its id_fonction in the files names one and the same for every element. `serves` then asks for it. links.rs has the same rule."""
        item = component(name)['inputs'].get(USE)
        if component(name).get('runs') or not item or self.is_given(name, tag, USE):
            return None
        if self.files is None:
            from values import Files
            self.files = Files(self.order, self.year)
        value = self.files.find(name, tag, USE, item)[1]
        uses = set(listed(value))
        return uses.pop() if len(uses) == 1 else None

    def run_of(self, name, tag, now):
        """The run that `run: same` means: this one, or for a component without runs that of its service, by its id_fonction or the only one that the words of this generation say. links.rs has the same rule."""
        if component(name).get('runs') or now in SERVICES.values() or now == 'cooling':
            return now
        words = [SERVICES[w] for w in SERVICES if self.true(w, tag)] if now == tag.split('/')[0] else []
        return self.use(name, tag) or (words[0] if len(words) == 1 else now)

    def belongs(self, other, tag, per):
        """Whether a result of another thing can be an element of a list here: the windows of this group, the generations of the house, the tank beside the collectors."""
        thing, group = tag.split('/')[0], other.split('/')[0]
        last = other.split('/')[-1]
        if per == 'group' and thing in SERVICES.values():        # a service of the whole house, which takes that of each group
            return bool(GROUP.fullmatch(group))
        if per in ELEMENTS or ELEMENT.fullmatch(last):
            return bool(ELEMENT.fullmatch(last)) and last[0] == ELEMENTS.get(per) and (group if GROUP.fullmatch(group) else '') == thing
        if GROUP.fullmatch(thing):
            return group == thing
        return thing == '' or {thing, group} == {'collectors', 'hot-water'}

    def means(self, name, tag, key, item, every=False, words_count=True, serves_count=True):
        """The addresses that the links of this input mean here: [(source, output, tags)]. With `take: one` those of the first source that holds, or of every one. Without `words_count` as if every word were true, without `serves_count` as if every source served every run."""
        now, thing, found = tag.split('/')[-1], tag.split('/')[0], []
        services = [now, self.use(name, tag), *([SERVICES[w] for w in SERVICES if self.true(w, tag)] if now == thing else [])] if item.get('serves') else [now]
        for link in listed(item.get('from')):
            source, _, output = link.partition('.')
            output = output or key
            if source not in self.all or serves_count and not any(serves(item, key, source, output, run) for run in services):
                continue
            only = item.get('only_with') or {}
            words = listed(only.get(f'{source}.{output}', only.get(source, []))) if isinstance(only, dict) else listed(only)
            if words_count and not all(self.true(word, tag, item.get('per')) for word in words):
                continue
            for run, more in runs_of(item, source):
                if words_count and not all(self.true(word, tag, item.get('per')) for word in more):
                    continue
                run = run_there(item, run, now if run != 'same' else self.run_of(name, tag, now))
                near = [join(thing, run), run] if run and component(source).get('runs') else [*([join(thing, run), run] if run in ('heating', 'cooling', 'hot-water') else []), tag, thing, '']
                tags = [t for t in near if t in self.all[source]][:1]
                tags = tags or [t for t in self.all[source] if (not run or t.split('/')[-1] == run) and self.belongs(t, tag, item.get('per'))]
                if not tags and (item.get('collect') or {}).get('sum') == 'run':        # every run of this thing
                    tags = [t for t in self.all[source] if t.startswith(f'{thing}/')]
                if tags:
                    found.append((source, output, sorted(tags, key=in_order)))
            if found and item.get('take') != 'all' and not every:
                break
        return found


def passed_over(order):
    """The lists in which a later source has an element beside those of the first. This program and links.rs take one source for the whole list, and tools/follow.py takes the first for each element."""
    found = {}
    for year in order.years:
        sources = Sources(order, year)
        for name, tags in sources.all.items():
            for key, item in component(name)['inputs'].items():
                if not item.get('from') or item.get('take') != 'one' or not item.get('per'):
                    continue
                for tag in sorted(t for t in tags if not sources.is_given(name, t, key)):
                    first, *later = sources.means(name, tag, key, item, every=True) or [None]
                    served = {t.split('/')[0] for t in first[2]} if first else set()
                    for source, output, theirs in later:
                        # '' is the whole house, of which the others are parts
                        if '' not in served and (beside := {t.split('/')[0] for t in theirs} - served - {''}):
                            label = f'{address(name, tag)}.{key}: takes {first[0]} for {", ".join(sorted(served))} and leaves out {source}.{output} for {", ".join(sorted(beside))}, which follow.py takes too'
                            found.setdefault(label, []).append(year)
    return [f'{label} ({", ".join(years)})' for label, years in found.items()]


def over_time(data, item):
    """Whether an input is a list over hours or days before. Its values are those of earlier steps."""
    index = (data.get('indexes') or {}).get(item.get('per'))
    return isinstance(index, dict) and 'window' in index


def link_faults(order):
    """{address of the input <- source: years}, for every link that means a result that is not there yet."""
    found = {}
    for year in order.years:
        sources = Sources(order, year)
        for hour, steps in sources.steps.items():
            for at, (name, tag) in enumerate(steps):
                for key, item in component(name)['inputs'].items():
                    if not item.get('from') or item.get('step') or over_time(component(name), item) or sources.is_given(name, tag, key):
                        continue
                    for source, output, tags in sources.means(name, tag, key, item):
                        for t in tags:
                            if (source, t) in steps[:at]:
                                continue
                            slow = component(source)['how_often']['is'] not in ('hour', 'called') or (source, t) in sources.steps[0]
                            if slow and (source, t) not in steps[at:]:
                                continue
                            found.setdefault(f'{address(name, tag)}.{key} <- {address(source, t)}.{output}', {}).setdefault(year, hour)
    return found


def exceptions(order):
    """The links of `exceptions` in the notation of link_faults: {input <- source: years}."""
    return {f'{item["input"]} <- {item["not_from"]}': set(listed(item['years'])) for item in order.data['exceptions']}


def check(order):
    faults = order.faults()
    needed, named = {k: set(v) for k, v in link_faults(order).items()}, exceptions(order)
    faults += [f'{k}: this comes later or not in the hour ({", ".join(sorted(needed[k] - named.get(k, set())))})' for k in sorted(needed) if needed[k] - named.get(k, set())]
    faults += [f'{k}: an exception that is not needed ({", ".join(sorted(named[k] - needed.get(k, set())))})' for k in sorted(named) if named[k] - needed.get(k, set())]
    return faults + passed_over(order)


# --- Two programs that are known to be right
def with_program(order, program, folder, write=False):
    """The same calculations in the same order as the Rust program, in every hour of every year. And the check counts of checks.json."""
    from concurrent.futures import ThreadPoolExecutor

    import checks
    import values
    faults, counts = [], checks.read()

    def ask(year):
        return subprocess.run([program, 'year', year, f'{folder}/{year}', 'order', checks.asked(checks.addresses(counts, year))], capture_output=True, text=True, check=True).stdout.splitlines()
    with ThreadPoolExecutor(2) as pool:
        for year, lines in zip(order.years, pool.map(ask, order.years)):
            rows = [line.split(' ') for line in lines if line.startswith(('ahead ', 'hours ', 'end '))]
            optional = {name for item in order.data['optional'] if year in listed(item['years']) for name in listed(item['components'])}
            hours, seen, ahead = 0, {}, set()
            for part, when, *steps in rows:      # `ahead`, `hours` or `end`, the hours, and what they calculate
                when, steps = [int(h) for h in when.split(',')], [s for s in steps if s not in optional]
                if part == 'ahead':
                    ahead |= set(steps)
                    continue
                for h in when:
                    if part == 'end' or h == 0:
                        ways = [[address(*s) for s in order.expand('end' if part == 'end' else 'once', year)]]
                    else:
                        true, hours = frozenset(order.when(h)), hours + 1
                        if true not in seen:
                            seen[true] = [[address(*s) for s in way] for way in order.ways(year, h)]
                        ways = seen[true]
                    if steps not in ways:
                        near = min(ways, key=lambda way: len(set(way) ^ set(steps)))
                        n = next((n for n, (a, b) in enumerate(zip(near, steps)) if a != b), min(len(near), len(steps)))
                        faults.append(f'{year}, {"end" if part == "end" else f"hour {h}"}: calculation {n + 1} is {steps[n:n + 1]} in the program and {near[n:n + 1]} in order.yaml')
                        break
            missing = {address(*s) for s in order.expand('ahead', year, {'midnight'}) + order.expand('ahead_end', year)} - ahead
            faults += [f'{year}: the program does not look ahead with {name}' for name in sorted(missing)]
            results = checks.found(counts, year, checks.columns_of(checks.addresses(counts, year), lines))
            if write:
                for one in counts['checks']:
                    if one['name'] in results:
                        value = results[one['name']]
                        one['values'][year] = [round(x, 3) for x in value] if isinstance(value, list) else round(value, 3)
            else:
                faults += checks.differences(counts, year, results)
            wrong, taken = values.differences(order, year, lines)
            faults += wrong
            print(f'{year}: the order of {hours} hours, {len(results)} check counts and {taken} values of the data')
    if write:
        checks.FILE.write_text(checks.text(counts), encoding='utf8')
    return faults


def with_year_py(order, hours=48):
    """year.py gives names without things. So: the same components, equally often, and each link from something that came before."""
    import year as other
    calls = {}

    class Listening(other.Components):
        def __call__(self, name, given):
            calls.setdefault(self.hour, []).append(name)
            return super().__call__(name, given)
    year = other.Year(Listening())
    for h in range(1, hours + 1):
        year.hour(h)
    once = {'window-factors'}       # once is enough without a venetian blind, see YEAR.md
    faults, count = [], lambda names: {name: names.count(name) for name in names if name not in once}
    for h, names in calls.items():
        wanted = [name for name, _ in (order.expand('once', 'bbio') if h == 0 else order.expand('hour', 'bbio', order.when(h)))]
        names = [name for name in names if h or name != 'outdoor-climate']         # year.py takes the first humidity from it before hour 1
        if count(names) != count(wanted):
            faults.append(f'hour {h} of year.py: {sorted(set(count(names).items()) ^ set(count(wanted).items()))}')
        first = {name: n for n, name in reversed(list(enumerate(names)))}
        last = {name: n for n, name in enumerate(names)}
        for name in set(names) - once:
            for key, item in component(name)['inputs'].items():
                for link in [] if item.get('step') or over_time(component(name), item) else listed(item.get('from')):
                    source = link.partition('.')[0]
                    if source in first and first[source] > last[name] and (name, '', key) not in Sources(order, 'bbio').given:
                        faults.append(f'hour {h} of year.py: {name}.{key} takes {link}, which comes later')
    return faults


def show(order, year, hour, with_sources):
    sources = Sources(order, year) if with_sources else None
    for name, tag in order.of_hour(year, hour):
        print(address(name, tag))
        for key, item in ({**component(name)['inputs'], **(component(name).get('state') or {})}.items() if sources else ()):
            if item.get('from') and not sources.is_given(name, tag, key):
                state = key in (component(name).get('state') or {})
                if item.get('step') == 'run':
                    print(f'    {key} <- {", ".join(link if "." in link else f"{link}.{key}" for link in listed(item["from"]))} (the last run made for the same thing, whatever its name)')
                    continue
                for source, output, tags in sources.means(name, tag, key, item):
                    print(f'    {key} <- {", ".join(address(source, t) + "." + output for t in tags)}{" (earlier)" if state or item.get("step") else ""}')
            elif item.get('from'):
                print(f'    {key}: given.json')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--year')
    parser.add_argument('--hour', type=int, default=2, choices=range(END + 1), metavar='0..8761')
    parser.add_argument('--sources', action='store_true')
    parser.add_argument('--with-year.py', action='store_true', dest='year_py')
    parser.add_argument('--program', nargs=2, metavar=('PROGRAM', 'DATA'))
    parser.add_argument('--write-checks', action='store_true', help='with --program: write the counts into checks.json')
    asked, order = parser.parse_args(), Order()
    if asked.year:
        if asked.year not in order.years:
            parser.error(f'the years are {", ".join(order.years)}')
        return show(order, asked.year, asked.hour, asked.sources)
    faults = with_program(order, *asked.program, asked.write_checks) if asked.program else with_year_py(order) if asked.year_py else check(order)
    if not asked.program and not asked.year_py:
        import values
        faults += values.check(order)
    print('\n'.join(faults) or f'The order of {len(order.years)} years fits')
    return 1 if faults else 0


if __name__ == '__main__':
    sys.exit(main())
