"""Join the components into a year by the data alone: the order of year/order.yaml or of a building, the links, and the rule of YEAR.md (Which value counts).

    python3 spec/tools/join.py BUILDING            a building of year/buildings: its year, compared with the results
    python3 spec/tools/join.py BUILDING --hours    only its three hours, each from its start
    python3 spec/tools/join.py BUILDING --sources  where every input of the building comes from
    python3 spec/tools/join.py BUILDING --write    write the results

No component is known here by what it means, but for lists over time (LISTS, SINCE) and rounding (ROUND).
"""
import argparse
import json
import re
import sys

import yaml

import fast
from follow import ADDRESS, BELONGS, Building, component_of
from order import ELEMENT, Order, Sources, address, component, listed
from order import join as inside_of, surfaces
from order import read as read_json
from thspec import ROOT, Component, serves
from values import ELEMENTS, OF_HOUSE, Files, own
from year import weather as mild_weather

FOLDER = ROOT / 'year' / 'buildings'
TINY = 1e-9
TIMETABLE = 'scenarios.json or weather.json'
ENVELOPE = 'extract-fan'       # in order.yaml every step before this one is the house itself, and not its equipment
TEMPERATURES = [f'theta_{x}_{when}' for when in ('mean', 'end') for x in ('i', 's', 'mq', 'rm', 'op')]
# Lists over time. The seasons need the hours since 9 h and the days that they make
SINCE = {'i_occ_zone': ('zone-schedules', 'i_occ_zone'), **{k: ('comfort-gaps', k) for k in ('dtheta_op_inc_cons_ch', 'dtheta_op_inc_cons_fr', 'dtheta_op_inc_C1_fr')},
         'Q_sys_ch': ('heating-and-cooling-need', 'Q_sys_ch_brut'), 'Q_sys_fr': ('heating-and-cooling-need', 'Q_sys_fr_brut'),
         **{k: ('demand-of-a-group-on-the-generators', k) for k in ('Q_req_gen_ch', 'Q_req_gen_fr')}}
DAYS = ('Nb_h_occ_jour', 'DH_ch_jour', 'DH_fr_jour', 'B_ch_jour', 'B_fr_jour', 'Aut_ch_pro', 'Aut_ch_eff')
OF_A_GROUP = ('group', 'ds', 'ensemble')      # a list with one for each of these has one for each group: the group itself, its network or its set of tanks. A group with two networks is refused
LISTS = {
    'season-day-totals': lambda j: {key: [row[key] for row in j.since[j.group]] for key in SINCE},
    'season-running-sums': lambda j: {'age': list(range(len(j.days[j.group]))), **{key: [day[key] for day in j.days[j.group]] for key in DAYS}},
    'running-mean-outdoor-temperature': lambda j: {'T_e': j.day_before},
    'restart-of-heating': lambda j: {'n_ahead': list(range(7))} | {key: [j.ahead[(j.h - 1 + n) % 8760][key] for n in range(7)] for key in ('p_ch', 'p_fr')},
    'monthly-needs-of-a-group': lambda j: {key: [*past, j.of_group(j.of_month(key))[key]] for key, past in j.month[j.group].items()},
    'bbio-of-a-group': lambda j: {key: [found[key] for _, found in sorted(j.daily['monthly-needs-of-a-group', j.group].items())] for key in ('B_Ch_mois', 'B_Fr_mois', 'B_Ecl_mois')},
    'long-heat-storage': lambda j: {'theta_mq_past': j.mass[j.group], 'age': list(range(1, len(j.mass[j.group]) + 1)), 'hour': j.h},
    'adaptive-comfort-period': lambda j: {'j': list(range(1, 366)), 'theta_rm': j.means},
    'summer-degree-hours': lambda j: {'is_confort_adaptatif': [j.now['adaptive-comfort-period', '']['is_confort_adaptatif'][day - 1] for day in j.day_of]},
    'imaginary-hall': lambda j: {'theta_i': [j.now['group-heat-balance', f'{g}/real-power']['theta_i_end'] if g in j.giving else 0 for g in j.home.groups]},      # a group that takes this air is not calculated yet, and any number does
}
MONTH = {'Q_sys_ch': 'heating-and-cooling-need', 'Q_sys_fr': 'heating-and-cooling-need', 'C_ECL_GR': 'artificial-lighting'}
OTHER_USES = 'artificial-lighting-of-other-uses'
FIRST = {'theta_i_first': lambda j: 19, 'theta_mq_first': lambda j: 18, 'theta_op_first': lambda j: 19, 'omega_i_first': lambda j: j.first_omega}
# The rules that given.json has in words
RULES = [
    ('air-entering-a-group', '', 'omega_o', 'all_of(0, 0, 0)'),
    ('air-entering-a-group', '', 'theta_o', 'all_of(0, own([zone-air-balance.T_neuf_EA]), 0)'),       # given.json has theta_ext here. Nothing reads this number for an inlet
    ('air-entering-a-group', '', 'q_m', 'all_of(own([zone-air-balance.q_m_neuf_def]), own([zone-air-balance.q_m_neuf_EA]), [window-airflow.Qma_j])'),
]
FROM_THE_HALL = {'origin': lambda j: 'hall', 'q_m': lambda j: j.now['zone-air-balance', '']['q_m_hall'][j.home.groups.index(j.group)],      # and one more for a group that takes air from the hall
                 'theta_o': lambda j: j.now['imaginary-hall', '']['theta_hall'], 'omega_o': lambda j: j.now['imaginary-hall', '']['omega_hall']}
OF_THE_HALL = {'zone-air-balance.q_m_hall', 'imaginary-hall.theta_hall', 'imaginary-hall.omega_hall'}      # what these add to the rules above
IN_BBIO = {'omega_o': '[bbio-ventilation.omega_air_souffle]', 'theta_o': '[bbio-ventilation.T_air_souffle]', 'q_m': '[bbio-ventilation.q_m_spec_souffle]'}      # the fourth flow there


def weather(kind):
    """weather.json, and for the summer comfort with the hot spell of house-dh.json."""
    if kind != 'Th-D':
        return mild_weather()
    data, more = read_json('weather.json'), read_json('house-dh.json')['weather']
    equations = {}
    for name, formula in data['equations'].items():
        equations |= more['new_equation'] if name == 'c' else {}
        equations[name] = more['changed_equations'].get(name, formula)
    unit = {'unit': '1'}
    run = fast.compiled(Component({'id': 'weather', 'inputs': {'h': unit}, 'outputs': data['outputs'], 'tables': data['tables'], 'equations': {name: {**unit, 'is': formula} for name, formula in equations.items()}}))
    return lambda h: run({'h': h})


def small(x):
    return 0 if abs(x) < TINY else x


def rounded(name, tag, r, setpoint):
    """The rules of YEAR.md (Rounding)."""
    if name == 'season-running-sums':
        return {**r, **{k: 0 if -TINY < r[k] < 0 else r[k] for k in ('MG_dh_ch', 'MG_dh_fr', 'MG_bch', 'MG_bfr')}}
    near = {'tank-draw': ['Q_w_sto_unit_report'], 'tank-totals': ['Q_fou_ECS', 'Q_fou_CH'], 'heat-of-several-heaters': ['Q_rep', 'Q_fou_tot']}
    if name in near:
        return {**r, **{k: small(r[k]) for k in near[name]}}
    if name == 'tank-zones' and tag.split('/')[-1] == 'heating' or name == 'tank-zones' and tag == 'heating':
        return {**r, **{k: r[k] if abs(r[k] - setpoint) >= TINY else setpoint for k in ('theta_b1', 'theta_b2', 'theta_b3', 'theta_b4')}}
    return r


def flat(values):
    return [x for v in values for x in (v if isinstance(v, list) else [v])]


class NoValue(Exception):
    pass


class Several(list):
    """A result with one number for each heater or group. Compared with one number it would be unequal without a word, so that stops."""
    __hash__ = None

    def __eq__(self, other):
        if not isinstance(other, list):
            raise NoValue(f'a list, {list(self)}, compared with {other}. Say which element, as in [a@b.c][0]')
        return list.__eq__(self, other)

    def __ne__(self, other):
        return not self == other


class Rule:
    """A value that a file gives by a formula: numbers, and results in [brackets]."""

    def __init__(self, text):
        """[a@b.c] is a result. year('a@b.c') is its sum over the year, hours('a@b.c') its 8760 values, both only at the end of the year.
        own([a.b]) is the number of this group in a list with one for each group. ahead('zone-schedules.b') has the 8760 values that are known before the first hour."""
        self.text = text
        self.code = compile(re.sub(r'\[([\w-]+(?:@[\w/-]+)?\.\w+)\]', lambda m: f'_({m[1]!r})', text), text, 'eval')

    def __call__(self, get):
        def result(label):
            found = get(label)
            return Several(found) if isinstance(found, list) else found
        value = eval(self.code, {'_': result, 'small': small, 'max': max, 'min': min, 'all_of': lambda *v: flat(v), 'year': get.year, 'hours': get.hours_of, 'of': get.of, 'own': get.own, 'ahead': get.years_ahead, 'total': lambda v: sum(flat(v)), 'highest': lambda v: max(flat(v))})
        return list(value) if isinstance(value, Several) else value


class OwnFiles(Files):
    """The house and the timetables of a building that is no known home. Nothing of a known home counts for it."""

    def __init__(self, order, year, house, timetables):
        self.year, self.home, self.kind, self.heater, self.equipment = year, None, order.years[year]['calculation'], None, []
        self.house, self.scenarios, self.label = read_json(f'buildings/{house}'), read_json(f'buildings/{timetables}'), house
        self.special = {'groups': [{'components': {}, 'house': {}, **one} for one in self.house['groups']]} if 'groups' in self.house else {}
        self.hourly = {f'{table[0]}_{x}_{table[2:]}' for table in self.scenarios['tables'] for x in 'as'} | set(read_json('weather.json')['outputs'])
        self.general = {part: own(self.house[part].get('values', self.house[part])) for part in OF_HOUSE}
        self.general['scenarios'] = own(self.scenarios['values'])
        self.every = {f'every_{one}': dict(self.house[f'every_{one}']) for one in ELEMENTS}
        self.faults = []
        for key, value in self.house.get('replaced', {}).get(self.kind, {}).items():
            self.general[next((part for part, values in self.general.items() if key in values), 'house')][key] = value


class Home:
    """What a known home says: its order, its links and its data."""

    def __init__(self, name, house=None, timetables=None):
        self.name, self.order = name, Order()
        self.groups = []
        if house:                      # the walls and windows of this building, and not of the known home
            whole = read_json(f'buildings/{house}')
            self.groups = [f'g{n}' for n in range(len(whole.get('groups', [])))]
            if len(self.groups) == 1 or len(self.groups) > 10:
                raise SystemExit(f'{house}: this program knows a building of one group, without `groups`, and one of two to ten')
            self.order.surfaces[self.order.years[name]['home']] = surfaces(dict(zip(self.groups, whole['groups'])) if self.groups else {'': whole})
        self.files, self.sources = OwnFiles(self.order, name, house, timetables) if house else Files(self.order, name), Sources(self.order, name)
        self.sources.files = self.files         # Sources.use looks for id_fonction in the files of this building
        self.given = {(i.get('component', ''), i.get('use', ''), i['input']): i['value'] for i in read_json('given.json')['inputs'] if name in i.get('runs', [name]) and 'value' in i}
        self.kind = kind = self.order.years[name]['calculation']
        self.given |= {(c, use, key): Rule(f'{text[:-1]}, {IN_BBIO[key]})' if kind == 'Th-B' else text) for c, use, key, text in RULES}
        self.kept, self.first, self.idle = {}, {}, {}

    def steps(self, part, flags=frozenset(), groups=None, givers=1):
        return list(self.order.expand(part, self.name, flags, groups, givers))

    def of_hour(self, h, giving=None):
        """The steps of the hour. `giving` names the groups that give air to the hall, if another one takes it: they come first (p. 134)."""
        giving = self.groups[:1] if giving is None else giving
        flags = frozenset(self.order.when(h)) | ({'hall-gives-air'} if giving else set())
        if (flags, *giving) not in self.kept:
            self.kept[flags, *giving] = self.steps('hour', flags, giving + [g for g in self.groups if g not in giving] or None, len(giving))
        return self.kept[flags, *giving]

    def group_of(self, tag):
        first = tag.partition('/')[0]
        return first if first in self.groups else ''

    def every(self):
        return [s for part in ('once', 'end') for s in self.steps(part)] + [s for h in (1, 2, 9, 25, 33, 8760) for s in self.of_hour(h)]

    def walls_of(self, group):
        return (self.files.special['groups'][self.groups.index(group)] if group in self.groups else self.files.house)['walls']

    def rule(self, name, tag, key):
        parts = tag.split('/')
        return next((self.given[name, use, key] for use in dict.fromkeys((tag, parts[-1], '')) if (name, use, key) in self.given), None)

    def emitters(self, name, tag, key):
        """Things that each have their own number of this input. A known home has none: its files give the lists."""
        return []

    def links(self, name, tag, key, item, emitter=None):
        return [(source, t, output) for source, output, tags in self.sources.means(name, tag, key, item) for t in tags]

    def value(self, name, tag, key, item, emitter=None):
        return self.files.find(name, tag, key, item)


class Joined(Home):
    """A building of year/buildings: a known home and, in place of its equipment, the things of spec/buildings with data and an order of their own."""

    def __init__(self, data):
        super().__init__(data['home'], data.get('house'), data.get('timetables'))
        self.data = data
        if self.kind == 'Th-B':                 # nothing of the equipment counts in the Bbio
            building = {'things': {thing: {**one, 'runs': {}} for thing, one in yaml.safe_load((ROOT / 'buildings' / f'{data["building"]}.yaml').read_text(encoding='utf8'))['things'].items()}}
        else:
            building = yaml.safe_load((ROOT / 'buildings' / f'{data["building"]}.yaml').read_text(encoding='utf8'))
        for thing, runs in (data.get('runs') or {}).items():
            building['things'][thing]['runs'] = {**building['things'][thing]['runs'], **runs}
        building['things'].update(data.get('things') or {})
        self.building = Building(data['building'], building)
        if faults := self.building.faults():
            raise SystemExit('\n'.join(faults))
        for one in listed(data.get('without')):         # the links of the building do not see these, so that an input with several sources takes the next one
            name, _, at = one.partition('@')
            thing, _, run = at.partition('/')
            places = self.building.places.get(name, [])
            if not any(t == thing and (run or None) in runs for t, runs in places):
                raise SystemExit(f'{data["building"]}: without: the building has no {one}')
            left = [(t, [r for r in runs if t != thing or r != (run or None)]) for t, runs in places]
            self.building.places[name] = [(t, runs) for t, runs in left if runs]
        self.rooms, self.own = data['rooms'], {}
        self.named = dict(zip([one['name'] for one in self.files.special.get('groups', [])] if self.groups else [], self.groups))      # the thing of each group
        if absent := [name for name in self.named if name not in self.building.things]:
            raise SystemExit(f'{data["building"]}: no thing has the name of this group: {", ".join(absent)}')
        named = [self.named[thing] for thing in self.building.things if thing in self.named]
        if named != sorted(named):
            raise SystemExit(f'{data["building"]}: the groups stand in another order in the file of the house')
        self.absent = {self.step(one) for one in listed(data.get('without'))}       # calculations of the building that this one has not: nothing takes a result of them
        self.takes, self.not_from, self.passed = {}, {}, set()
        for item in data.get('given') or []:       # a rule of the building, before every link
            if 'all_0' in item:                    # not calculated in an hour in which this holds: every result is 0
                self.idle[self.step(item['all_0'])] = Rule(re.sub(r"(?<=\[)([\w-]+(?:@[\w/-]+)?\.\w+)(?=\])", self.inside, item['if']))
                continue
            if 'takes' in item:                    # which of several calculations of one component every link of this one means
                self.takes[self.step(item['for'])] = dict(self.step(one) for one in listed(item['takes']))
                continue
            for label in listed(item['input']):
                head, _, key = label.rpartition('.')
                for run in head.partition('/')[2].split('|'):
                    name, tag = self.step(head.partition('/')[0] + (f'/{run}' if run else ''))
                    if 'is' in item:
                        self.own[name, tag, key] = Rule(re.sub(r"(?<=[\['])([\w-]+(?:@[\w/-]+)?\.\w+)(?=[\]'])", self.inside, str(item['is'])))
                    for source in listed(item.get('not_from')):        # a source that the known home keeps away, and why that is right here
                        self.not_from[name, tag, key, source] = str(item.get('because') or '').strip()
                    if 'first_pass' in item:
                        first = item['first_pass']
                        self.first[name, tag, key] = Rule(re.sub(r"(?<=[\['])([\w-]+(?:@[\w/-]+)?\.\w+)(?=[\]'])", self.inside, first)) if isinstance(first, str) else first
        self.values = {}
        for row in data.get('data') or []:
            thing, _, runs = row['at'].partition('/')
            for run in runs.split('|'):
                for key, value in row['values'].items():
                    at = f'{thing}/{run}' if run else thing, row['component'], key
                    if at in self.values:
                        raise SystemExit(f'{data["building"]}: {at} has two values')
                    self.values[at] = value, row['source']
        self.calculated = {step for step in [*self.steps('ahead'), *self.steps('ahead_end'), *self.every()]}
        if 'house' in data:                    # what this building calculates, in place of what the known home does
            self.sources.all = {}
            for name, tag in self.calculated:
                self.sources.all.setdefault(name, set()).add(tag)

    def inside(self, match):
        """An address of the building as one of the calculation, in brackets or quotes. [a@radiators.b] becomes [a.b][1]."""
        head, _, output = match[1].rpartition('.')
        name, _, tag = head.partition('@')
        thing, _, run = tag.partition('/')
        if thing not in self.building.emitters:
            return f'{address(*self.step(head))}.{output}'
        source, tag, output = self.of_emitter(name, thing, run, output)
        if match.string[match.start() - 1] != '[' or not output.endswith(']'):
            raise SystemExit(f'{self.data["building"]}: {match[0]}: an emitter only in [brackets], and only where each emitter has its own number')
        return f'{address(source, tag)}.{output[:-1].replace("[", "][")}'

    def of_emitter(self, name, thing, run, output):
        """(component, tag, output) of a result of one emitter: b[1] is the number of the second emitter in the list b. The order is that of the things in spec/buildings."""
        host = next(one for one in self.building.above(thing) if one in self.building.running(name))
        return *self.step(f'{name}@{host}' + (f'/{run}' if run else '')), f'{output}[{self.building.each(host, name, output).index(thing)}]'

    def emitters(self, name, tag, key):
        full = self.full(name, tag)
        return [one for one in self.building.each(full[0], name, key) if one in self.building.emitters] if full else []

    def step(self, text):
        """(component, tag). The house and its group have no name in a tag."""
        name, _, tag = text.partition('@')
        thing, _, run = tag.partition('/')
        return name, run if thing in self.rooms else inside_of(self.named[thing], run) if thing in self.named else tag

    def full(self, name, tag):
        """(thing, run) in spec/buildings, or None."""
        for thing, runs in self.building.places.get(name, []):
            for run in runs:
                if self.step(f'{name}@{thing}/{run}' if run else f'{name}@{thing}')[1] == tag:
                    return thing, run
        return None

    def of_the_house(self, thing):
        return thing in self.rooms or thing in self.named

    def place_of(self, tag):
        """(thing, run) of a step of the house itself."""
        group = self.group_of(tag)
        return next((thing for thing, g in self.named.items() if g == group), self.rooms[-1]), tag[len(group):].lstrip('/') if group else tag

    def steps(self, part, flags=frozenset(), groups=None, givers=1):
        if part in ('ahead', 'ahead_end'):
            return super().steps(part, flags)
        order, shared = self.data['order'], []
        own = [step for step in (self.step(s) for s in listed(order.get(part) or part == 'end' and self.data.get('end') or [])) if step not in self.absent]
        if part == 'end':
            return own
        done = False
        for name, tag in super().steps(part, flags, groups, givers):
            if name == ENVELOPE and part == 'hour':
                break
            if name in ('season-of-a-generation', 'running-season-of-a-group') and part == 'hour' and 'midnight' in order:
                shared += [] if done else [step for step in map(self.step, order['midnight']) if step not in self.absent]
                done = True
            elif part == 'hour' and (at := next((one for one in order.get('instead', {}) if self.step(one) == (name, tag)), name)) in order.get('instead', {}):       # other components for the same step, or for one group
                shared += [self.step(s) for s in order['instead'][at]]
            elif (name, tag) not in self.absent and not (part == 'once' and (tag and tag not in self.groups or (name, tag) in own)) and name not in order.get('without', []):
                shared.append((name, tag))
        return shared + own

    def rule(self, name, tag, key):
        if (name, tag, key) in self.own:
            return self.own[name, tag, key]
        full = self.full(name, tag)
        return None if full and not self.of_the_house(full[0]) else super().rule(name, tag, key)

    def links(self, name, tag, key, item, emitter=None):
        full, places, takes = self.full(name, tag), self.building.places, self.takes.get((name, tag), {})
        for link in listed(item['from']):
            source, _, output = link.partition('.')
            if source in takes:
                return [(source, takes[source], output or key)]
        if full and any(link.partition('.')[0] in places for link in listed(item['from'])):
            found = []
            for one in self.building.follow(component_of(name), emitter or full[0], full[1], key, item):
                at = ADDRESS.fullmatch(one)
                found.append(self.of_emitter(*at.group('component', 'thing', 'run', 'name')) if at['thing'] in self.building.emitters else (*self.step(f'{at["component"]}@{at["thing"]}' + (f'/{at["run"]}' if at['run'] else '')), at['name']))
            found = [one for one in found if one[:2] not in self.absent]
            if found or not all(link.partition('.')[0] in places for link in listed(item['from'])):
                if found:
                    return found
            else:
                return []
        if tag.partition('/')[0] and not self.group_of(tag) and not ELEMENT.fullmatch(tag) and tag not in (component(name).get('runs') or {}):
            # a thing: the house itself gives what no thing of the building does, such as the weather
            run, only = item['run'] if isinstance(item.get('run'), str) else '', item.get('only_with') or []
            if BELONGS & {word for words in (only.values() if isinstance(only, dict) else [only]) for word in listed(words)}:      # which walls lie at this thing nothing says here: a rule in given has to
                return []
            return [(s, run, o or key) for s, _, o in (link.partition('.') for link in listed(item['from'])) if (s, run) in self.calculated and (s not in places or item.get('per') == 'group' and not self.groups and self.of_the_house(places[s][0][0]))][:1]
        found = [(source, self.where(source, t), output) for source, t, output in super().links(name, tag, key, item)]
        away = {one for one in found if (name, tag, key, f'{one[0]}.{one[2]}') in self.not_from}       # the building says that this one does not count, such as a buffer space through which no pipes run
        self.passed |= {(name, tag, key, f'{one[0]}.{one[2]}') for one in away}
        return list(dict.fromkeys(one for one in found if one[1] is not None and one not in away))      # two generations of the home can be one here

    def where(self, source, tag):
        """The tag here of a result that the known home has under `tag`."""
        if (source, tag) in self.calculated:
            return tag
        tags = {t for s, t in self.calculated if s == source and self.group_of(t) in ('', self.group_of(tag))}
        return tags.pop() if len(tags) == 1 else None

    def value(self, name, tag, key, item, emitter=None):
        """A thing takes what the file of the building says, for its run or for all its runs. Only the rooms then take what the known home says, and never for an emitter."""
        full = self.full(name, tag) or self.place_of(tag)
        for scope in (emitter, f'{full[0]}/{full[1]}' if full[1] else None, full[0], *(self.rooms if self.of_the_house(full[0]) else ())):
            if (scope, name, key) in self.values:
                return f'{self.data["building"]}.yaml: {scope}', self.values[scope, name, key][0]
        if self.of_the_house(full[0]) and not emitter:
            return self.files.find(name, tag, key, item)
        return (TIMETABLE, None) if key in self.files.hourly else (None, None)


    def kept_away(self, name, tag, key, item, emitter=None):
        """(what keeps them away, sources): what this building has for an input, while a file of the known homes decides and does not take it. Nothing if the building's own file gives the input.

        The words of `only_with` do not count here: a word that is missing in the building is a way to lose a source."""
        rule, sources = self.rule(name, tag, key), listed(item.get('from'))
        if (name, tag, key) in self.own or not sources:
            return '', []
        links = self.links(name, tag, key, item, emitter) if rule is None else []
        place, value = self.value(name, tag, key, item, emitter) if rule is None and not links else (None, None)
        if rule is not None:
            by = 'a rule of given.json'
            taken = {f'{source}.{output}' for source, output in re.findall(r'\[([\w-]+)(?:@[\w/-]+)?\.(\w+)\]', rule.text)} if isinstance(rule, Rule) else set()
            taken |= OF_THE_HALL if name == 'air-entering-a-group' else set()
        elif links and not any(source in self.building.places for source, *_ in links):
            by, taken = 'a step of order.yaml', {f'{source}.{output}' for source, _, output in links}
        elif value is not None and place.startswith('house') and not place.startswith(f'{self.data["building"]}.yaml'):
            by, taken = place, set()
        else:
            return '', []
        calculated = {source for source, _ in self.calculated}
        if rule is not None:
            here = calculated | set(self.building.places)
        else:          # a number or a step of the home can be right beside what the house itself has, but not without a word beside a machine of this building
            here = {source for source, places in self.building.places.items() if source in calculated and not all(self.of_the_house(thing) for thing, _ in places)}
        full = [(source, output or key) for source, _, output in (one.partition('.') for one in sources)]
        return by, [f'{source}.{output}' for source, output in full if source in here and f'{source}.{output}' not in taken and serves(item, key, source, output, tag.rpartition('/')[2])]


class Join:
    def __init__(self, home):
        self.home, self.made, self.items, self.plans = home, {}, {}, {}
        self.now, self.stamp, self.prev, self.prev2, self.last, self.daily = {}, {}, {}, {}, {}, {}
        self.weather, self.hours, self.ahead = weather(home.kind), {}, []
        self.setpoint, self.series, self.before = {}, {}, {}
        self.start, self.taken_before, self.made_now, self.from_before = {}, {}, set(), False
        self.group, self.giving, groups = '', [], home.groups or ['']      # the lists over time are kept for each group
        self.since, self.days, self.day_before, self.today = {g: None for g in groups}, {g: [] for g in groups}, [], []
        self.month, self.mass, self.means, self.day_of = {g: {key: [] for key in MONTH} for g in groups}, {g: [] for g in groups}, [], []
        self.h, self.j, self.hourly, self.first_omega = 0, 0, {}, 0
        self.table = home.files.scenarios['tables']
        self.look_ahead()

    def load(self, name):
        if name not in self.items:
            c = component_of(name)
            self.items[name] = {**c.data['inputs'], **(c.data.get('state') or {})}
            self.made[name] = fast.compiled(c)
        return self.items[name]

    # --- one input
    def year(self, label):
        rows = self.series[label]
        return [sum(column) for column in zip(*rows)] if isinstance(rows[0], list) else sum(rows)

    def of(self, calculation, label):
        """A result at the end of the year of a calculation that came before this one."""
        name, _, output = label.rpartition('.')
        found = [one for key, one in self.before[calculation]['year'].items() if name in (key, address(*self.home.step(key))) or '@' not in name and key.startswith(f'{name}@')]
        if len(found) != 1:
            raise NoValue(f'{calculation}: {len(found)} results named {name}')
        return found[0][output]

    def hours_of(self, label):
        return self.series[label]

    def years_ahead(self, label):
        source, _, output = label.rpartition('.')
        if source != 'zone-schedules':
            raise NoValue(f'{label}: only zone-schedules is known before the first hour')
        return [row[output] for row in self.ahead]

    def own(self, values):
        """Of a list with a number for each group, that of the group that is calculated now."""
        if not self.home.groups:
            return values
        if not self.group or len(values) != len(self.home.groups):
            raise NoValue(f'own({values}): not one for each group, or asked by no group')
        return values[self.home.groups.index(self.group)]

    def of_group(self, name, run=''):
        """The results of a component for this group, or for all groups together."""
        return next((self.now[name, tag] for tag in (inside_of(self.group, run), run) if (name, tag) in self.now), None)

    def of_all_runs(self, source, output):
        """The sum over the runs of a component, such as heating and cooling, for this group or for all groups together."""
        found = [(tag, one[output]) for (name, tag), one in self.now.items() if name == source and self.home.group_of(tag) in ('', self.group)]
        if not found and self.home.kind != 'Th-B':       # the Bbio has no generation
            raise NoValue(f'hour {self.h}: {source} is not calculated, and the seasons need it')
        return sum(value for _, value in found)

    def plan(self, name, tag, key, emitter=None):
        """(rule, links, place, value, declaration): what the files say of this input, or of one emitter in it. It is the same all year."""
        if (name, tag, key, emitter) not in self.plans:
            item = self.items[name][key]
            rule = self.home.rule(name, tag, key)
            links = self.home.links(name, tag, key, item, emitter) if rule is None and item.get('from') else []
            place, value = self.home.value(name, tag, key, item, emitter) if rule is None else (None, None)
            self.plans[name, tag, key, emitter] = rule, links, place, value, item
        return self.plans[name, tag, key, emitter]

    @staticmethod
    def thing(source, tag):
        """The tag without the run."""
        head, _, run = tag.rpartition('/')
        return head if run in (component(source).get('runs') or {}) else tag

    def result(self, source, tag, output, item, state):
        """One result of now or before, as the input says. None if there is none yet. An output b[1] is the second number of b."""
        if output.endswith(']'):
            output, _, place = output[:-1].partition('[')
            found = self.result(source, tag, output, item, state)
            return None if found is None else found[int(place)]
        step = item.get('step')
        before = self.last.get((source, self.thing(source, tag))) if step == 'run' else None
        self.from_before |= state and step != 'run' or step in ('2 hours', 'day') or before is not None and id(before) not in self.made_now
        if step == 'day':
            return self.daily.get((source, tag), {}).get(self.j - 1, {}).get(output)
        if step == 'run':
            return (self.last.get((source, self.thing(source, tag))) or {}).get(output)
        if self.h > 8760 and component(source)['how_often']['is'] == 'hour':        # the end of the year: every hour
            return self.series[f'{address(source, tag)}.{output}']
        if step == '2 hours' or state:
            return ((self.prev2 if step else self.prev).get((source, tag)) or {}).get(output)
        return self(f'{address(source, tag)}.{output}', (source, tag, output))

    def __call__(self, label, at=None):
        """A result of this hour, or the last one of a component that runs less often."""
        if at is None:
            head, _, output = label.rpartition('.')
            source, _, tag = head.partition('@')
            at = source, tag, output
            if self.group and at[:2] not in self.now and not self.home.group_of(tag):       # the house itself: that of this group
                at = source, inside_of(self.group, tag), output
        found = self.now.get(at[:2])
        if found is None and at[1] and at[0] == 'tank-zones':
            found = self.last.get(at[:2])           # without a run: what the tank is now, after its last run
        elif found is None or component(at[0])['how_often']['is'] == 'hour' and self.stamp[at[:2]] != self.h and self.h <= 8760 and at[0] not in ONCE_IS_ENOUGH:
            raise NoValue(f'hour {self.h}: {label} is not calculated, or comes later')
        return found[at[2]]

    def input(self, name, tag, key):
        if (name, tag, key) in self.start:
            return self.start[name, tag, key]
        rule, *_ = self.plan(name, tag, key)
        if (name, tag, key) in self.home.first and self.stamp.get((name, tag)) != self.h:
            first = self.home.first[name, tag, key]
            return first(self) if isinstance(first, Rule) else first
        if rule is not None:
            return rule(self) if isinstance(rule, Rule) else rule
        if emitters := self.home.emitters(name, tag, key):
            return [self.of_one(name, tag, key, emitter, n, len(emitters)) for n, emitter in enumerate(emitters)]
        return self.taken(name, tag, key)

    def of_one(self, name, tag, key, emitter, n, many):
        """The number of one emitter. A list in the file of the building has one for each."""
        found = self.taken(name, tag, key, emitter)
        if isinstance(found, list):
            if len(found) not in (1, many) or len(found) == 1 and not self.plan(name, tag, key, emitter)[1]:
                raise NoValue(f'{address(name, tag)}.{key}: {len(found)} values for {many} emitters')
            found = found[n if len(found) == many else 0]
        return found

    def taken(self, name, tag, key, emitter=None):
        """An input that no rule gives: from its links, or else from the files."""
        _, links, place, value, item = self.plan(name, tag, key, emitter)
        if key == 'h' and 'from' not in item:
            return self.h
        if links:
            parts = [self.result(*link, item, key in (component(name).get('state') or {})) for link in links]
            if None not in parts:
                return self.shape(parts, item, links, tag)
        if value is not None and place != TIMETABLE:
            return value
        if key in self.hourly:
            return self.hourly[key]
        if 'initial' in item:
            first = item['initial']['is']
            own = self.home.value(name, tag, first, item, emitter)[1]
            return FIRST[first](self) if first in FIRST else float(first) if own is None else own
        raise NoValue(f'{address(name, tag)}.{key}: nothing gives {emitter or "it"} a value ({links or item.get("from") or "no link"})')

    def shape(self, parts, item, links, tag):
        collect = item.get('collect') or {}
        if self.home.groups and self.group:
            whole = [not self.home.group_of(t) and isinstance(part, list) and len(part) == len(self.home.groups) for part, (_, t, _) in zip(parts, links)]
            if collect.get('own') == 'group':
                parts = [self.own(part) if one else part for one, part in zip(whole, parts)]
            elif 'sum' in collect and any(whole):
                raise NoValue(f'{links}: a sum that also holds the other groups. Name those of this group in given, with own')
        if collect.get('own') == 'temperature':
            found = [part[TEMPERATURES.index('theta_op_end')] for part in parts]
            return found if len(found) > 1 else found[0]         # a unit for several groups has the temperature of each
        if collect.get('own') == 'day':
            return parts[0][self.j - 1]
        if item.get('per') == 'wall' and ELEMENT.fullmatch(links[0][1].split('/')[-1]):         # the floor sees no sun and no sky (given.json)
            walls = {int(tag.split('/')[-1][1:]): value for (_, tag, _), value in zip(links, parts)}
            return [walls.get(n, 0) for n in range(len(self.home.walls_of(self.group)))]
        if 'sum' in collect and collect['sum'] != 'group' and item.get('per') in OF_A_GROUP and self.home.groups and not self.group:
            return [self.sum_for(group, parts, links) for group in self.home.groups]
        if 'sum' in collect:
            total = sum(flat(parts))
            return [total] if item.get('per') else total
        if item.get('per'):         # one number of the whole building holds for each of its groups, such as the outdoor air at the inlets
            return parts[0] if item.get('take') != 'all' and len(parts) == 1 and not links[0][1] else flat(parts)
        if len(parts) > 1:
            raise NoValue(f'several sources and no list: {links}')
        return parts[0]

    def sum_for(self, group, parts, links):
        """What all sources give for one group: those of the group itself, and its number in a list of the whole building."""
        total = 0
        for part, (_, tag, _) in zip(parts, links):
            where = self.home.group_of(tag)
            if not where and not (isinstance(part, list) and len(part) == len(self.home.groups)):
                raise NoValue(f'{links}: a sum for each group, and not known for which one')
            if where in ('', None, group):
                total += sum(flat([part])) if where else part[self.home.groups.index(group)]
        return total

    # --- one calculation
    def inputs(self, name, tag):
        items = self.load(name)
        given = LISTS[name](self) if name in LISTS else {}
        if given.get('theta_mq_past'):
            self.taken_before[name, tag, 'theta_mq_past'] = list(given['theta_mq_past'])
        for key in items:
            if key not in given:
                self.from_before = False
                given[key] = self.input(name, tag, key)
                if self.from_before:
                    self.taken_before[name, tag, key] = given[key]
        if name == 'air-entering-a-group' and self.giving and self.group not in self.giving:
            given |= {key: [*given[key], more(self)] for key, more in FROM_THE_HALL.items()}
        size = {}
        for key, item in items.items():
            if item.get('per') and isinstance(given[key], list):
                size[item['per']] = max(size.get(item['per'], 0), len(given[key]))
        for key, item in items.items():         # one number holds for every element, and a list with one element is that element
            if item.get('per') and not isinstance(given[key], list):
                given[key] = [given[key]] * size.get(item['per'], 1)
            elif not item.get('per') and isinstance(given[key], list) and len(given[key]) == 1:
                given[key] = given[key][0]
            elif not item.get('per') and isinstance(given[key], list) and key not in (LISTS[name](self) if name in LISTS else ()):
                raise NoValue(f'{address(name, tag)}.{key}: one value is asked, and {len(given[key])} are given')
        return given

    def run(self, name, tag, watch=None):
        self.load(name)
        self.group = self.home.group_of(tag)
        idle = (name, tag) in self.home.idle and self.home.idle[name, tag](self)
        given = {} if idle else self.inputs(name, tag)
        try:
            found = dict.fromkeys(component(name)['outputs'], 0) if idle else rounded(name, tag, self.made[name](given), self.setpoint.get(tag.rpartition('/')[0]))
        except fast.Refused as error:
            raise NoValue(f'hour {self.h}: {address(name, tag)}: {error}') from error
        self.made_now.add(id(found))
        self.now[name, tag], self.stamp[name, tag], self.last[name, self.thing(name, tag)] = found, self.h, found
        if component(name)['how_often']['is'] != 'hour':
            self.daily.setdefault((name, tag), {})[self.j] = found
        if name.startswith('tank-thermostat'):
            self.setpoint[tag] = given['theta_c_base'] if 'theta_c_base' in given else given['theta_c_ap']
        if watch is not None:
            watch.append((name, tag, given, found))
        return found

    # --- the year
    def of_month(self, key):
        """The component that gives this result in this building."""
        return OTHER_USES if key == 'C_ECL_GR' and self.of_group(OTHER_USES) else MONTH[key]

    def look_ahead(self):
        steps = [name for name, _ in self.home.steps('ahead')]
        for h in range(1, 8761):
            self.h, self.hourly = h, {}
            clock = self.run('legal-time', '')
            month, week = (int(clock['m']), int(clock['s'])) if clock['m'] else (1, 1)
            for name, rows in self.table.items():
                kind, what = name.split('_')
                a, s = zip(*((one['year'][month - 1][week - 1], one['week'][int(clock['jsem']) - 1][int(clock['h_jour']) - 1]) for one in rows.get('rooms', [rows])))
                self.hourly[f'{kind}_a_{what}'], self.hourly[f'{kind}_s_{what}'] = (list(a), list(s)) if 'rooms' in rows else (a[0], s[0])
            self.hourly |= self.weather(h)
            self.hours[h] = self.hourly
            self.ahead.append(self.run('zone-schedules', ''))
            self.day_of.append(int(clock['j']))
            if h == 1:
                self.first_omega = self.run('outdoor-climate', '')['we']
            if 'outdoor-climate' in steps:
                self.j = int(clock['j'])
                if clock['IHJ'] == 1:
                    self.day_before, self.today = self.today, []
                    self.means.append(self.run('running-mean-outdoor-temperature', '')['theta_rm'])
                self.today.append(self.run('outdoor-climate', '')['T_e'])
        known = {step: self.run(*step) for step in self.home.steps('ahead_end')}
        self.h, self.j, self.day_before, self.today = 0, 0, [], []
        self.now, self.stamp, self.last, self.daily = dict(known), dict.fromkeys(known, 0), dict(known), {}
        first = {'Aut_ch_pro': 1, 'Aut_fr_pro': 0, 'Saison_gr': 3}         # before 9 h on day 1 (given.json)
        for g in self.home.groups or ['']:
            self.now['season-of-the-day', g] = self.last['season-of-the-day', g] = first
            self.stamp['season-of-the-day', g] = 0

    def once(self):
        self.hourly = {'p_s_occ': [v for day in self.table['p_occ']['week'] for v in day]}
        for step in self.home.steps('once'):
            self.run(*step)

    def hour(self, h, watch=None):
        self.h, self.hourly, self.made_now, self.taken_before = h, dict(self.hours[h]), set(), {}
        steps, at, self.giving = self.home.of_hour(h, []), 0, []
        while at < len(steps):
            (name, tag), at = steps[at], at + 1
            g = self.home.group_of(tag)
            if name == 'season-running-sums' and self.since[g] is None:
                self.since[g] = []
            if name == 'running-mean-outdoor-temperature':
                self.day_before, self.today = self.today, []
            if name == 'occupancy-for-shutters':
                self.hourly['p_s_occ'] = self.table['p_occ']['week'][int(self.now['legal-time', '']['jsem']) - 1]
            season = self.now.get(('season-of-the-day', g))
            found = self.run(name, tag, watch)
            if name == 'legal-time':
                self.j = int(found['j'])
            if name == 'occupancy-for-shutters':
                self.hourly['p_s_occ'] = self.hours[h]['p_s_occ']
            if name == 'season-day-totals':
                running = self.daily.get(('running-season-of-a-group', g))
                self.days[g] = [{**found, 'Aut_ch_pro': season['Aut_ch_pro'], 'Aut_ch_eff': running[self.j - 1]['Aut_ch_eff'] if running else season['Aut_ch_pro']}, *self.days[g][:28]]
                self.since[g] = []
            if name == 'zone-air-balance' and self.home.groups:      # who gives air to the hall is known only now. The steps so far are the same
                flows = {one: small(x) for one, x in zip(self.home.groups, found['q_m_hall'], strict=True)}
                if min(flows.values()) < 0 < max(flows.values()):
                    self.giving = [one for one, x in flows.items() if x < 0]
                    steps = self.home.of_hour(h, self.giving)
                    if steps[at - 1] != (name, tag):
                        raise NoValue(f'hour {h}: zone-air-balance is not at the same place in both orders')
        self.today.append(self.now['outdoor-climate', '']['T_e'])
        for self.group in self.home.groups or ['']:
            g = self.group
            if self.since[g] is not None:
                self.since[g].append({key: self.of_all_runs(source, output) for key, (source, output) in SINCE.items()})
            for key, past in self.month[g].items():
                past.append(self.of_group(self.of_month(key))[key])
                if self.stamp.get(('monthly-needs-of-a-group', g)) == h:
                    past.clear()
            self.mass[g] = [self.of_group('group-heat-balance', 'real-power')['theta_mq_end'], *self.mass[g][:336]]
        self.group = ''
        self.prev2, self.prev = self.prev, dict(self.now)


    def whole(self, more=(), each_hour=None):
        """The year. `each_hour(h, watch, standing)` gets every calculation of each hour. `more` names results whose 8760 values to keep."""
        self.once()
        end = self.home.steps('end')
        wanted = {label: self.series.setdefault(label, []) for label in more}
        for name, tag in end:
            for key, item in self.load(name).items():
                rule, links, *_ = self.plan(name, tag, key)
                for label in re.findall(r"'([\w-]+(?:@[\w/-]+)?\.\w+)'", re.sub(r'\bof\([^()]*\)', '', rule.text)) if isinstance(rule, Rule) else [f'{address(s, t)}.{o}' for s, t, o in links if component(s)['how_often']['is'] == 'hour']:
                    wanted[label] = self.series.setdefault(label, [])
        for h in range(1, 8761):
            standing = {k: v for k, v in self.now.items() if component(k[0])['how_often']['is'] not in ('hour', 'once') or k[0] in ONCE_IS_ENOUGH}
            watch = [] if each_hour else None
            self.hour(h, watch)
            if each_hour:
                each_hour(h, watch, {k: v for k, v in standing.items() if self.now[k] is v})
            for label, rows in wanted.items():
                rows.append(self(label))
        self.h, self.hourly = 8761, {}
        return {address(*step): self.run(*step) for step in end}


ONCE_IS_ENOUGH = {'window-factors', 'zone-wind-leaks'}
LABEL = re.compile(r"(?<=\[)([\w-]+(?:@[\w/-]+)?\.\w+)(?=\])")


# --- The buildings of year/buildings
def tidy(x):
    return [tidy(v) for v in x] if isinstance(x, list) else {k: tidy(v) for k, v in x.items()} if isinstance(x, dict) else float(f'{x:.12g}') if isinstance(x, float) else x


def read(name):
    data = yaml.safe_load((FOLDER / f'{name}.yaml').read_text(encoding='utf8'))
    return changed(merged(read(data.pop('like')), data)) if 'like' in data else data


def changed(data):
    """The rows of `changed` in the place of the values that the other building has there. A row of `data` cannot do that: two values for one input are a fault."""
    rows = data.pop('changed', [])
    for new in rows:
        there = [row for row in data['data'] if row['at'] == new['at'] and row['component'] == new['component']]
        for key in new['values']:
            if not (found := [row for row in there if key in row['values']]):
                raise SystemExit(f"changed: {new['at']}: {new['component']}.{key}: the other building has no such value")
            for row in found:
                row['values'] = {k: v for k, v in row['values'].items() if k != key}
    for new in rows:          # `null` leaves the input to its link or to a rule
        new['values'] = {k: v for k, v in new['values'].items() if v is not None}
    data['data'] = [row for row in data['data'] + rows if row['values']]
    return data


def merged(first, more):
    """A building that is another one with changes: a table takes the new rows, a list goes on, and anything else is replaced."""
    if isinstance(first, dict) and isinstance(more, dict):
        return {**first, **{key: merged(first[key], value) if key in first else value for key, value in more.items()}}
    return first + more if isinstance(first, list) and isinstance(more, list) else more


def calculations(data):
    """{name: data} of each calculation of a building. Most have only the energy use, without a name. With `calculations` each has its own home, order, hours and checks, and what is written beside them holds for all, or for those that `in` names."""
    if 'calculations' not in data:
        return {'': data}
    shared = {k: v for k, v in data.items() if k not in ('calculations', 'given', 'data')}
    of = lambda key, name, one: [row for row in data.get(key) or [] if name in listed(row.get('in', name))] + (one.get(key) or [])
    return {name: {**shared, **one, **{key: of(key, name, one) for key in ('given', 'data')}} for name, one in data['calculations'].items()}


def full_address(home, name, tag):
    """The address with its thing, also for the house."""
    thing, run = home.full(name, tag) or home.place_of(tag)
    return address(name, '/'.join(filter(None, (thing, run))))


def shown(home, watch):
    """The calculations of the equipment, with every input and result. Of the house itself only the results, and nothing of a single wall or window."""
    order = home.data['order']
    own, rows = {home.step(s) for s in [*order.get('hour', []), *(one for steps in order.get('instead', {}).values() for one in steps)]}, []
    for name, tag, given, found in watch:
        if (name, tag) in own:
            rows.append({'step': full_address(home, name, tag), 'inputs': given, 'results': found})
        elif not ELEMENT.fullmatch(tag.rpartition('/')[2]):
            rows.append({'step': full_address(home, name, tag), 'results': found})
    return tidy(rows)


def one_hour(home, h, start, standing):
    """The hour h from the state that the file gives for it."""
    join, watch = Join(home), []
    join.once()
    names = {full_address(home, *step): step for step in [*home.every(), *home.of_hour(h)]}
    for label, value in start.items():
        head, _, key = label.rpartition('.')
        join.start[(*names[head], key)] = value
        if key == 'theta_mq_past':
            join.mass[home.group_of(names[head][1])] = list(value)
    for label, found in standing.items():
        join.now[names[label]] = join.last[names[label]] = found
        join.stamp[names[label]] = 0
    join.hour(h, watch)
    return shown(home, watch)


def calculate(name):
    """The results of each calculation: its three hours, the end of its year and its counts."""
    found = {}
    for kind, data in calculations(read(name)).items():
        found[kind] = one_year(name, data, found)
    return found


def one_number(found):
    if len(found) != 1:
        raise NoValue(f'a check that counts hours takes one number, and not {found}')
    return found[0]


def one_year(name, data, before):
    import checks
    home, hours = Joined(data), {}
    join = Join(home)
    join.before = before
    first = {k: Rule(LABEL.sub(home.inside, v['first_with'])) for k, v in data['hours'].items()}
    of = {c['name']: [f'{address(*home.step(o.rpartition(".")[0]))}.{o.rpartition(".")[2]}' for o in c['of']] for c in data['checks']}
    rules = {c['name']: checks.RULES[c['rule']] for c in data['checks']}

    def each_hour(h, watch, standing):
        for kind, rule in first.items():
            if kind not in hours and h > data['hours'][kind]['after'] and not {'nine', 'midnight'} & set(home.order.when(h)) and rule(join):
                hours[kind] = {'h': h, 'start': {f'{full_address(home, n, t)}.{key}': tidy(v) for (n, t, key), v in join.taken_before.items()},
                               'standing': {full_address(home, *k): tidy(v) for k, v in standing.items()}, 'expected': shown(home, watch)}
    end = join.whole({o for one in of.values() for o in one}, each_hour)
    if missing := data['hours'].keys() - hours.keys():
        raise SystemExit(f'{name}: no such hour: {missing}')
    amount = {c['name']: sum if c['rule'] == 'kWh' else one_number for c in data['checks']}         # energy with one number for each group is added up
    counts = {c: tidy(rules[c](*([amount[c](flat([x])) for x in join.series[o]] for o in one))) for c, one in of.items()}
    return {'hours': {k: hours[k] for k in data['hours']}, 'year': {full_address(home, *k): tidy(end[address(*k)]) for k in home.steps('end')}, 'checks': counts}


def far(a, b, where, limit=1e-6):
    """Where two results differ, by their path."""
    if isinstance(a, dict) and isinstance(b, dict):
        for key in dict.fromkeys([*a, *b]):
            yield from far(a.get(key), b.get(key), f'{where}.{key}', limit)
    elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        for n, (x, y) in enumerate(zip(a, b)):
            yield from far(x, y, f'{where} {x["step"]}' if isinstance(x, dict) and 'step' in x else f'{where}[{n}]', limit)
    elif isinstance(a, (int, float)) and isinstance(b, (int, float)):
        if abs(a - b) > limit * max(1, abs(b)):
            yield f'{where}: {a} is not {b}'
    elif a != b:
        yield f'{where}: {str(a)[:60]} is not {str(b)[:60]}'


def written(found):
    """One calculation or value on a line. `found` has the results of each calculation, under '' if there is only one."""
    line = lambda x: json.dumps(x, ensure_ascii=False)

    def part(one, pad):
        hours = []
        for kind, hour in one['hours'].items():
            rows = [f'{pad} {line(kind)}: {{', f'{pad}  "h": {hour["h"]},']
            for state in ('start', 'standing'):
                rows += [f'{pad}  {line(state)}: {{', ',\n'.join(f'{pad}   {line(k)}: {line(v)}' for k, v in hour[state].items()), f'{pad}  }},']
            hours.append('\n'.join([*rows, f'{pad}  "expected": [', ',\n'.join(f'{pad}   {line(row)}' for row in hour['expected']), f'{pad}  ]', f'{pad} }}']))
        out = [f'{pad}"hours": {{', ',\n'.join(hours), f'{pad}}},']
        for name, mark in (('year', ','), ('checks', '')):
            out += [f'{pad}{line(name)}: {{', ',\n'.join(f'{pad} {line(k)}: {line(v)}' for k, v in one[name].items()), f'{pad}}}{mark}']
        return '\n'.join(out)
    body = [part(found[''], ' ')] if '' in found else [' "calculations": {', ',\n'.join(f'  {line(k)}: {{\n{part(one, "   ")}\n  }}' for k, one in found.items()), ' }']
    return '\n'.join(['{', ' "about": "Results of spec/tools/join.py for the building of the .yaml file beside this one. FORMAT.md (Buildings with data) explains the parts.",', *body, '}', ''])


def results(name):
    """What the .json file of the building says, for each calculation."""
    data = json.loads((FOLDER / f'{name}.json').read_text(encoding='utf8'))
    return data.get('calculations') or {'': data}


def sources(name):
    """(a line for every input of the building, what is wrong): where each input comes from, without calculating."""
    lines, faults = [], []
    for kind, data in calculations(read(name)).items():
        for all_of, new in zip((lines, faults), sources_of(data)):
            all_of += [f'{kind} {one}'.strip() for one in new]
    return lines, faults


def asked(home, name, tag, c):
    """(input, its declaration, emitter) for all inputs of a calculation. The emitter is None unless the building describes each one, and no rule gives the list."""
    for key, item in {**c['inputs'], **(c.get('state') or {})}.items():
        emitters = home.emitters(name, tag, key) if home.rule(name, tag, key) is None else []
        yield from ((key, item, emitter) for emitter in emitters or [None])


def sources_of(data):
    home, lines, faults, used, needed = Joined(data), [], [], set(), set()
    for part, hour in (('once', 0), ('hour', 1), ('hour', 9), ('hour', 33), ('hour', 25), ('end', 0)):
        steps = home.of_hour(hour) if part == 'hour' else home.steps(part)
        for at, (step, tag) in enumerate(steps):
            c, here = component(step), full_address(home, step, tag)
            things = here.partition('@')[2]
            beside = {}
            for key, item, emitter in asked(home, step, tag, c):
                where = f'{step}@{emitter}' if emitter else here
                if key == 'h' and 'from' not in item or step in LISTS and item.get('per') or (step, key) == ('long-heat-storage', 'hour'):
                    continue
                state, rule = key in (c.get('state') or {}), home.rule(step, tag, key)
                links = home.links(step, tag, key, item, emitter) if rule is None and item.get('from') else []
                place, value = home.value(step, tag, key, item, emitter) if rule is None else (None, None)
                if place and hasattr(home.files, 'label'):
                    place = place.replace('house-flats.json', home.files.label).replace('house.json', home.files.label)
                by, away = home.kept_away(step, tag, key, item, emitter)
                by = by.replace('house-flats.json', home.files.label).replace('house.json', home.files.label) if hasattr(home.files, 'label') else by
                needed |= {(step, tag, key, source) for source in away}
                faults += [f'{where}.{key}: {by} keeps away {source}, which this building has. Give the input in given with `is`, or say there with `not_from` and `because` why it does not count' for source in away if not home.not_from.get((step, tag, key, source))]
                first_pass = (step, tag, key) in home.first and (step, tag) in steps[at + 1:]
                if part == 'hour' and not state and not item.get('step') and not first_pass:
                    faults += [f'{where}.{key}: {full_address(home, source, t)}.{output} comes later in the hour, or not at all' for source, t, output in links
                               if component(source)['how_often']['is'] == 'hour' and source not in ONCE_IS_ENOUGH and (source, t) not in steps[:at]]
                if state:       # without this the first value would hold all year
                    faults += [f'{where}.{key}: {full_address(home, source, t)}.{output} is never calculated' for source, t, output in links if (source, t) not in home.calculated]
                if part == 'once' and not first_pass:
                    faults += [f'{where}.{key}: {full_address(home, source, t)}.{output} comes later' for source, t, output in links if (source, t) not in steps[:at]]
                if rule is None and not links and value is None and ('initial' not in item or item.get('from')) and key not in home.files.hourly:
                    faults.append(f'{where}.{key}: no value')
                if value is not None and rule is None and not links and 'one_of' in item and place != TIMETABLE and not all(one in item['one_of'] for one in flat([value])):
                    faults.append(f'{where}.{key}: {value} is none of its words')
                first = str((item.get('initial') or {}).get('is'))
                if first.endswith('_first') and first not in FIRST:
                    if home.value(step, tag, first, item)[1] is None:
                        faults.append(f'{where}.{key}: no first value, {first}')
                    used |= {at for at in home.values if at[1:] == (step, first)}
                words = [k for k, i in c['inputs'].items() if len({(source, output) for source, _, output in links}) > 1 and i.get('per') == item.get('per') and 'one_of' in i and not i.get('from') and home.rule(step, tag, k) is None]
                if item.get('per') and words:
                    faults.append(f'{where}.{key}: only the order of its {len(links)} links says which of them belongs to a word of {", ".join(words)}. Name them in given')
                if item.get('per') and len(links) > 1 and 'sum' not in (item.get('collect') or {}):
                    beside.setdefault(item['per'], {})[key] = [full_address(home, s, t).partition('@')[2].partition('/')[0] for s, t, _ in links]
                thing = things.partition('/')[0]
                scope = next((one for one in (emitter, things, thing, *(home.rooms if home.of_the_house(thing) else ())) if (one, step, key) in home.values), None)
                if scope:
                    used.add((scope, step, key))
                    if (rule is not None or links) and 'initial' not in item:
                        faults.append(f'{where}.{key}: a value in data, and also {"a rule" if rule is not None else "a link that holds"}')
                text = f'rule: {rule.text if isinstance(rule, Rule) else rule}' if rule is not None else 'link: ' + ', '.join(f'{full_address(home, s, t)}.{o}' for s, t, o in links) if links else f'{place}: {value}'
                lines.append(f'{where}.{key} <- {text}')
            for per, lists in beside.items():        # Q_fou[1] and Q_cef[1] must mean the same heater
                for n, key in enumerate(lists):
                    if first := next((one for one in list(lists)[:n] if sorted(lists[key]) == sorted(lists[one]) and lists[key] != lists[one]), None):
                        faults.append(f'{where}.{key}: its links stand in the order {", ".join(lists[key])}, and those of {first} in the order {", ".join(lists[first])}. Name them in given')
    faults += [f'data: {one}@{scope}.{key} is used by nothing' for scope, one, key in home.values.keys() - used]
    faults += [f'given: {full_address(home, step, tag)}.{key}: there is no such input' for step, tag, key in {**home.own, **home.first} if key not in component(step)['inputs'] and key not in (component(step).get('state') or {})]
    faults += [f'given: {full_address(home, step, tag)}.{key}: not_from {source}, and nothing keeps it away' for step, tag, key, source in home.not_from.keys() - needed - home.passed]
    faults += [f'data: {row["at"]}, {row["component"]}: no source' for row in home.data['data'] if not str(row.get('source', '')).strip()]
    return list(dict.fromkeys(lines)), sorted(set(faults))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('name')
    for flag in ('sources', 'hours', 'write'):
        parser.add_argument(f'--{flag}', action='store_true')
    args = parser.parse_args()
    file = FOLDER / f'{args.name}.json'
    if not file.with_suffix('.yaml').exists():
        raise SystemExit(f'{args.name}: not in {FOLDER}')
    lines, faults = sources(args.name)
    if args.sources:
        print('\n'.join(lines))
    if faults or args.sources:
        print('\n'.join([*faults, f'{len(lines)} inputs, {sum(f.endswith("no value") for f in faults)} without a value']))
        sys.exit(bool(faults))
    if args.write:
        file.write_text(written(calculate(args.name)), encoding='utf8')
    right, parts = results(args.name), calculations(read(args.name))
    wrong = [f'{part} {d}'.strip() for part, one in right.items() for home in [Joined(parts[part])] for kind, hour in one['hours'].items() for d in far(one_hour(home, hour['h'], hour['start'], hour['standing']), hour['expected'], kind)]
    if not (args.hours or args.write):
        for part, one in calculate(args.name).items():
            wrong += [f'{part} {d}'.strip() for d in far({k: one[k] for k in ('year', 'checks')}, {k: right[part][k] for k in ('year', 'checks')}, args.name)]
    print('\n'.join([*wrong[:40], f'{args.name}: {sum(len(one["hours"]) for one in right.values())} hours{"" if args.hours or args.write else " and the year"}, {len(wrong)} differences']))
    sys.exit(bool(wrong))


if __name__ == '__main__':
    main()
