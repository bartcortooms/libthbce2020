"""Where an input takes its value from, in the known years: the rule of precedence of spec/YEAR.md (Which value counts), as a program.

    python3 spec/tools/values.py                                       check the files: no name twice in one place, no replacement of nothing
    python3 spec/tools/values.py --year cooled window-opening@w0       every input of this calculation, with its place and its value
    python3 spec/tools/values.py --program build/thbce build/data      compare every value that the Rust program takes from the files. order.py --program does it too

It calculates nothing. The order of the places is in `places`, and nowhere else in this file.
"""
import argparse
import re
import subprocess
import sys

from order import GROUP, Order, Sources, address, component, listed, read

ELEMENTS = {'wall': ('walls', 'k'), 'bridge': ('bridges', 'l'), 'window': ('windows', 'w')}
KINDS = {letter: (rows, f'every_{one}') for one, (rows, letter) in ELEMENTS.items()}
OF_HOUSE = ('house', 'bbio', 'not_there', 'without_effect')
# A thing that stands in two parts of a file: the narrower part comes first
PARTS = {'second': ['second', 'heating'], 'heating/cooling': ['cooling', 'heating']}
NOT_VALUES = {'about', 'in', 'name'}


def own(values):
    return {k: v for k, v in (values or {}).items() if k not in NOT_VALUES}


class Files:
    """The files of one year, the first of which counts before the others."""

    def __init__(self, order, year):
        self.year, self.home, self.kind = year, order.years[year]['home'], order.years[year]['calculation']
        self.heater = 'heat-pump' if self.home == 'heat-pump' else 'element'
        self.house, self.scenarios = read('house.json'), read('scenarios.json')
        self.hourly = {f'{table[0]}_{x}_{table[2:]}' for table in self.scenarios['tables'] for x in 'as'} | set(read('weather.json')['outputs'])
        cep, dh = read('house-cep.json'), read('house-dh.json')
        self.special = read(f'house-{self.home}.json') if self.home not in ('house', 'element', 'heat-pump') else {}
        equipment = [] if self.kind == 'Th-B' else [('house-dh.json', dh)] if self.home == 'house' else [(f'house-{self.home}.json', self.special)] * bool(self.special) + [('house-cep.json', cep)]
        if self.home != 'house' and self.kind == 'Th-D':       # only the components that house-cep.json does not have
            there = {**cep['house'], **cep['not_there']['house']}
            equipment.append(('house-dh.json', {'house': {k: v for k, v in dh['house'].items() if k not in there}, 'not_there': {}}))
        if self.home == 'stove':                               # it has no heating pipes, and no heat pump
            cep['heating'] = cep['not_there']['heating'] = {}
            cep['house'] = {k: v for k, v in cep['house'].items() if k not in ('temperatures-of-the-heating-pipes', 'losses-of-the-heating-pipes')}
        if self.home == 'flats':                               # its heater of the tank is the first heat pump
            cep['element'] = cep['not_there']['element'] = {}
        self.equipment = equipment
        # `replaced` goes into house.json before anything is looked up. The home comes after the file for the calculation, so it wins
        self.general = {part: own(self.house[part].get('values', self.house[part])) for part in OF_HOUSE}
        self.general['scenarios'] = own(self.scenarios['values'])
        self.every = {part: dict(self.house[part]) for part in ('every_wall', 'every_bridge', 'every_window')}
        self.faults = []
        for name, file in ([('house-dh.json', dh)] if self.kind == 'Th-D' else [('house-cep.json', cep)] if self.kind == 'Th-C' else []) + [(f'house-{self.home}.json', self.special)] * bool(self.special):
            replaced = file.get('replaced', {})
            if 'replaced' in file and not listed(replaced.get('in')):
                self.faults.append(f'{name}: replaced has no `in`: in which calculations does it count?')
            for key, value in own(replaced).items() if self.kind in listed(replaced.get('in')) else ():
                if key in self.every:
                    self.faults += [f'{name}: replaced.{key}.{k} is not in house.json' for k in value if k not in self.every[key]]
                    self.every[key].update(value)
                    continue
                places = [part for part, values in self.general.items() if key in values]
                self.faults += [f'{name}: replaced.{key} also stands in {part} of house.json: give it there' for part, values in self.every.items() if key in values]
                if not places and self.kind != 'Th-D':
                    self.faults.append(f'{name}: replaced.{key} is not in house.json')
                self.general[places[0] if places else 'house'][key] = value

    def places(self, name, tag, key, item):
        """Where this value can stand, the first place first: (place, value). FORMAT.md says what comes before: given.json, a link that holds, and `initial` in its first step."""
        parts = [p for p in tag.split('/') if p]
        group = parts.pop(0) if parts and GROUP.fullmatch(parts[0]) else None
        rows = self.special['groups'][int(group[1])] if group else self.house
        thing, now = parts[0] if parts else '', '/'.join(parts)
        # 1. For this component: in the part of the thing, in that of the group, in `house`. In each the home comes before the older files
        for part in PARTS.get(now, PARTS.get(thing, [self.heater, 'hot-water'] if thing == 'hot-water' else [thing] if thing else [])):
            if part == self.heater:
                continue
            for file, data in self.equipment:
                for one in [self.heater, part] if part == 'hot-water' else [part]:
                    yield from self.in_file(file, data, one, name, key)
        if group:
            yield f'house-flats.json: groups, {rows["name"]}, {name}', rows['components'].get(name, {}).get(key)
        for file, data in self.equipment:
            yield from self.in_file(file, data, 'house', name, key)
        # 2. Of the wall, bridge or window itself, or of every one. Of the plane of the collectors or panels. Of the group
        per = ELEMENTS.get(item.get('per'))
        if per:
            values = [self.element(rows, per[1], n, key) for n in range(len(rows[per[0]]))]
            yield f'house.json: {per[0]}', None if any(v is None for v in values) else values
        elif thing and re.fullmatch(r'[klw]\d+', thing):
            yield f'house.json: {KINDS[thing[0]][0]}', self.element(rows, thing[0], int(thing[1:]), key)
        elif 'plane' in self.special.get(thing, {}):
            yield f'house-{self.home}.json: {thing}, plane', self.special[thing]['plane'].get(key)
        if group:
            yield f'house-flats.json: groups, {rows["name"]}, house', rows['house'].get(key)
        # 3. Of the hour, from the timetables or the weather
        yield 'scenarios.json or weather.json', 'of the hour' if key in self.hourly else None
        # 4. Of the whole house, after `replaced`
        for part, values in self.general.items():
            yield f'house.json: {part}', values.get(key)

    @staticmethod
    def in_file(file, data, part, name, key):
        for where, values in ((part, data.get(part, {})), (f'not_there, {part}', data.get('not_there', {}).get(part, {}))):
            yield f'{file}: {where}, {name}', values.get(name, {}).get(key) if isinstance(values.get(name), dict) else None

    def element(self, rows, letter, n, key):
        kind, every = KINDS[letter]
        for values in (rows[kind][n], self.every[every]):
            for one in (key, *((f'{key}_k', f'{key}_b') if key in ('alpha', 'beta') else ())):
                if one in values:
                    return values[one]
        return self.general['without_effect'].get(key) if key in ('S_f_c_v_k', 'S_f_e_v_k') else None      # one number for every wall

    def find(self, name, tag, key, item):
        return next(((place, value) for place, value in self.places(name, tag, key, item) if value is not None), (None, None))

    def check(self):
        """No name twice in one place, where no rule could choose."""
        found = list(self.faults)
        seen = {}
        for part, values in [*self.general.items(), *(((every, v)) for every, v in self.every.items())]:
            for key in values:
                if key in seen and key not in NOT_VALUES and {part, seen[key]} & set(self.general):
                    found.append(f'house.json: {key} stands in {seen[key]} and in {part}')
                seen[key] = part
        for file, data in self.equipment:
            for part in [p for p in data if p not in ('replaced', 'arrangements', 'weather', 'emitters', 'groups', 'not_there') and isinstance(data[p], dict)]:
                absent = data.get('not_there', {}).get(part, {})
                found += [f'{file}: {part}, {name}.{key} stands in {part} and in not_there' for name, values in data[part].items() if isinstance(values, dict) and name != 'plane'
                          for key in values if key in (absent.get(name) or {})]
            if 'hot-water' in data and self.heater in data:
                found += [f'{file}: {name}.{key} stands in hot-water and in {self.heater}' for name, values in {**data['hot-water']}.items() if isinstance(values, dict)
                          for key in values if key in (data[self.heater].get(name) or {})]
        return found


def check(order):
    return sorted({fault for year in order.years for fault in Files(order, year).check()}) + without_value(order)


def without_value(order):
    """Inputs for which nothing brings a value: no entry of given.json (also in_place_of_a_component), no source that is calculated in this year, no file and no `initial`. A step that is missing in order.yaml shows here,
    and so does a word that is missing in the `arrangements` of a house, or a source that `serves` keeps for another run: then the source runs, and the input may not take it."""
    found = {}
    for year in order.years:
        files, sources = Files(order, year), Sources(order, year)
        known = {*sources.all, *(item['result'].partition('.')[0] for item in read('given.json')['in_place_of_a_component'] if year in item.get('runs', []))}
        known |= {name for item in order.data['optional'] if year in listed(item['years']) for name in listed(item['components'])}
        for name, tag in sorted({step for steps in sources.steps.values() for step in steps}):
            for key, item in {**component(name)['inputs'], **(component(name).get('state') or {})}.items():
                if key == 'h' or 'initial' in item or sources.is_given(name, tag, key) or files.find(name, tag, key, item)[0] is not None:
                    continue
                here = {link.partition('.')[0] for link in listed(item.get('from'))} & known
                if not here:
                    found.setdefault(f'{name}.{key}: nothing gives it a value', []).append(year)
                elif here <= set(sources.all) and item.get('step') != 'run' and not sources.means(name, tag, key, item):
                    kept_out = sources.means(name, tag, key, item, every=True, words_count=False)
                    if kept_out:
                        found.setdefault(f'{name}.{key}: {", ".join(dict.fromkeys(source for source, _, _ in kept_out))} runs, but a word of only_with is not true here. Is it missing in `arrangements` of the house?', []).append(year)
                    elif kept_out := sources.means(name, tag, key, item, every=True, words_count=False, serves_count=False):
                        found.setdefault(f'{name}.{key}: {", ".join(dict.fromkeys(source for source, _, _ in kept_out))} runs, but `serves` keeps it for another run than {address(name, tag)}, and nothing else gives a value', []).append(year)
                    else:
                        found.setdefault(f'{name}.{key}: {", ".join(sorted(here))} runs, but not in the run that the link of {address(name, tag)} means, and nothing else gives a value', []).append(year)
    return [f'{name} ({", ".join(sorted(set(years)))})' for name, years in sorted(found.items())]


def show(order, year, calculation):
    """Every input of a calculation: what counts, and every other place where the name stands."""
    name, _, tag = calculation.partition('@')
    files, sources = Files(order, year), Sources(order, year)
    states = component(name).get('state') or {}
    for key, item in {**component(name)['inputs'], **states}.items():
        links = sources.means(name, tag, key, item) if item.get('from') else []
        rest = [f'{place} = {value}' for place, value in files.places(name, tag, key, item) if value is not None]
        first = [f'{source}{"@" + tags[0] if tags[0] else ""}.{output}' for source, output, tags in links]
        if first and item.get('initial'):
            first[0] += f'. In the first step {item["initial"]["is"]}'
        places = (['given.json'] if sources.is_given(name, tag, key) else []) + (['link: ' + ', '.join(first)] if first else []) + rest
        print(f'{key}: {places[0] if places else "initial: " + str(item["initial"]["is"]) if places or item.get("initial") else "NOTHING"}')
        for other in places[1:]:
            print(f'    does not count: {other}')


def same(text, value):
    a, b = text.split(',') if text else [], ['nan' if v is None else str(v) for v in (value if isinstance(value, list) else [value])]

    def plain(x):
        try:
            return repr(float(x))
        except ValueError:
            return x
    return [plain(x) for x in a] == [plain(x) for x in b]


def differences(order, year, lines):
    """Every value that the program took from the files, against the rule."""
    files, faults, count = Files(order, year), [], 0
    for line in lines:
        if not line.startswith('data '):
            continue
        label, _, text = line[5:].partition(' ')
        at = re.fullmatch(r'([\w-]+)(?:@([\w/-]+))?\.(\w+)', label)
        item = {**component(at[1])['inputs'], **(component(at[1]).get('state') or {})}[at[3]]
        place, value = files.find(at[1], at[2] or '', at[3], item)
        if place is None and not text:      # a list over time before its first entry
            continue
        count += 1
        if place is None or not same(text, value):
            faults.append(f'{year}: {label} is {text[:60]} in the program, and by the rule {str(value)[:60]} ({place})')
    return faults, count


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('calculation', nargs='?', help='component@thing/run, as in order.yaml')
    parser.add_argument('--year')
    parser.add_argument('--program', nargs=2, metavar=('PROGRAM', 'DATA'))
    asked, order = parser.parse_args(), Order()
    if asked.calculation:
        return show(order, asked.year or parser.error('--year is missing'), asked.calculation)
    faults = check(order)
    if asked.program:
        for year in order.years:
            done = subprocess.run([asked.program[0], 'year', year, f'{asked.program[1]}/{year}', 'order'], capture_output=True, text=True, check=True)
            more, count = differences(order, year, done.stdout.splitlines())
            faults += more
            print(f'{year}: {count} values')
    print('\n'.join(faults) or 'Every value has one place')
    return 1 if faults else 0


if __name__ == '__main__':
    sys.exit(main())
