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
from follow import ADDRESS, Building, component_of
from order import ELEMENT, Order, Sources, address, component, listed
from order import read as read_json
from thspec import ROOT, Component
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
LISTS = {
    'season-day-totals': lambda j: {key: [row[key] for row in j.since] for key in SINCE},
    'season-running-sums': lambda j: {'age': list(range(len(j.days))), **{key: [day[key] for day in j.days] for key in DAYS}},
    'running-mean-outdoor-temperature': lambda j: {'T_e': j.day_before},
    'restart-of-heating': lambda j: {'n_ahead': list(range(7))} | {key: [j.ahead[(j.h - 1 + n) % 8760][key] for n in range(7)] for key in ('p_ch', 'p_fr')},
    'monthly-needs-of-a-group': lambda j: {key: [*past, j.now[j.of_month(key), ''][key]] for key, past in j.month.items()},
    'bbio-of-a-group': lambda j: {key: [j.daily['monthly-needs-of-a-group', ''][day][key] for day in sorted(j.daily['monthly-needs-of-a-group', ''])] for key in ('B_Ch_mois', 'B_Fr_mois', 'B_Ecl_mois')},
    'long-heat-storage': lambda j: {'theta_mq_past': j.mass, 'age': list(range(1, len(j.mass) + 1)), 'hour': j.h},
    'adaptive-comfort-period': lambda j: {'j': list(range(1, 366)), 'theta_rm': j.means},
    'summer-degree-hours': lambda j: {'is_confort_adaptatif': [j.now['adaptive-comfort-period', '']['is_confort_adaptatif'][day - 1] for day in j.day_of]},
}
MONTH = {'Q_sys_ch': 'heating-and-cooling-need', 'Q_sys_fr': 'heating-and-cooling-need', 'C_ECL_GR': 'artificial-lighting'}
OTHER_USES = 'artificial-lighting-of-other-uses'
FIRST = {'theta_i_first': lambda j: 19, 'theta_mq_first': lambda j: 18, 'theta_op_first': lambda j: 19, 'omega_i_first': lambda j: j.first_omega}
# The rules that given.json has in words
RULES = [
    ('air-entering-a-group', '', 'omega_o', 'all_of(0, 0, 0)'),
    ('air-entering-a-group', '', 'theta_o', 'all_of(0, [outdoor-climate.theta_ext], 0)'),
    ('air-entering-a-group', '', 'q_m', 'all_of([zone-air-balance.q_m_neuf_def], [zone-air-balance.q_m_neuf_EA], [window-airflow.Qma_j])'),
]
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
        """[a@b.c] is a result. year('a@b.c') is its sum over the year, hours('a@b.c') its 8760 values, both only at the end of the year."""
        self.text = text
        self.code = compile(re.sub(r'\[([\w-]+(?:@[\w/-]+)?\.\w+)\]', lambda m: f'_({m[1]!r})', text), text, 'eval')

    def __call__(self, get):
        def result(label):
            found = get(label)
            return Several(found) if isinstance(found, list) else found
        value = eval(self.code, {'_': result, 'small': small, 'max': max, 'min': min, 'all_of': lambda *v: flat(v), 'year': get.year, 'hours': get.hours_of, 'of': get.of})
        return list(value) if isinstance(value, Several) else value


class OwnFiles(Files):
    """The house and the timetables of a building that is no known home. Nothing of a known home counts for it."""

    def __init__(self, order, year, house, timetables):
        self.year, self.home, self.kind, self.heater, self.special, self.equipment = year, None, order.years[year]['calculation'], None, {}, []
        self.house, self.scenarios, self.label = read_json(f'buildings/{house}'), read_json(f'buildings/{timetables}'), house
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
        self.files, self.sources = OwnFiles(self.order, name, house, timetables) if house else Files(self.order, name), Sources(self.order, name)
        self.given = {(i.get('component', ''), i.get('use', ''), i['input']): i['value'] for i in read_json('given.json')['inputs'] if name in i.get('runs', [name]) and 'value' in i}
        self.kind = kind = self.order.years[name]['calculation']
        self.given |= {(c, use, key): Rule(f'{text[:-1]}, {IN_BBIO[key]})' if kind == 'Th-B' else text) for c, use, key, text in RULES}
        self.kept, self.first, self.idle = {}, {}, {}

    def steps(self, part, flags=frozenset()):
        return list(self.order.expand(part, self.name, flags))

    def of_hour(self, h):
        flags = frozenset(self.order.when(h))
        if flags not in self.kept:
            self.kept[flags] = self.steps('hour', flags)
        return self.kept[flags]

    def every(self):
        return [s for part in ('once', 'end') for s in self.steps(part)] + [s for h in (1, 2, 9, 25, 33, 8760) for s in self.of_hour(h)]

    def rule(self, name, tag, key):
        parts = tag.split('/')
        return next((self.given[name, use, key] for use in dict.fromkeys((tag, parts[-1], '')) if (name, use, key) in self.given), None)

    def links(self, name, tag, key, item):
        return [(source, t, output) for source, output, tags in self.sources.means(name, tag, key, item) for t in tags]

    def value(self, name, tag, key, item):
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
        self.rooms, self.own = data['rooms'], {}
        self.takes = {}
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
        head, _, output = match[1].rpartition('.')
        return f'{address(*self.step(head))}.{output}'

    def step(self, text):
        """(component, tag). The house and its group have no name in a tag."""
        name, _, tag = text.partition('@')
        thing, _, run = tag.partition('/')
        return name, run if thing in self.rooms else tag

    def full(self, name, tag):
        """(thing, run) in spec/buildings, or None."""
        for thing, runs in self.building.places.get(name, []):
            for run in runs:
                if self.step(f'{name}@{thing}/{run}' if run else f'{name}@{thing}')[1] == tag:
                    return thing, run
        return None

    def steps(self, part, flags=frozenset()):
        if part in ('ahead', 'ahead_end'):
            return super().steps(part, flags)
        order, shared = self.data['order'], []
        own = [self.step(s) for s in listed(order.get(part))]
        if part == 'end':
            return own
        done = False
        for name, tag in super().steps(part, flags):
            if name == ENVELOPE and part == 'hour':
                break
            if name in ('season-of-a-generation', 'running-season-of-a-group') and part == 'hour' and 'midnight' in order:
                shared += [] if done else [self.step(s) for s in order['midnight']]
                done = True
            elif part == 'hour' and name in order.get('instead', {}):       # other components for the same step
                shared += [self.step(s) for s in order['instead'][name]]
            elif not (part == 'once' and (tag or (name, tag) in own)) and name not in order.get('without', []):
                shared.append((name, tag))
        return shared + own

    def rule(self, name, tag, key):
        if (name, tag, key) in self.own:
            return self.own[name, tag, key]
        full = self.full(name, tag)
        return None if full and full[0] not in self.rooms else super().rule(name, tag, key)

    def links(self, name, tag, key, item):
        full, places, takes = self.full(name, tag), self.building.places, self.takes.get((name, tag), {})
        for link in listed(item['from']):
            source, _, output = link.partition('.')
            if source in takes:
                return [(source, takes[source], output or key)]
        if full and any(link.partition('.')[0] in places for link in listed(item['from'])):
            found = []
            for one in self.building.follow(component_of(name), full[0], full[1], key, item):
                at = ADDRESS.fullmatch(one)
                found.append((*self.step(f'{at["component"]}@{at["thing"]}' + (f'/{at["run"]}' if at['run'] else '')), at['name']))
            if found or not all(link.partition('.')[0] in places for link in listed(item['from'])):
                if found:
                    return found
            else:
                return []
        if tag.partition('/')[0] and not ELEMENT.fullmatch(tag) and tag not in (component(name).get('runs') or {}):
            # a thing: the house itself gives what no thing of the building does, such as the weather
            return [(s, '', o or key) for s, _, o in (link.partition('.') for link in listed(item['from'])) if (s, '') in self.calculated and s not in places][:1]
        found = [(source, self.where(source, t), output) for source, t, output in super().links(name, tag, key, item)]
        return list(dict.fromkeys(one for one in found if one[1] is not None))      # two generations of the home can be one here

    def where(self, source, tag):
        """The tag here of a result that the known home has under `tag`."""
        if (source, tag) in self.calculated:
            return tag
        tags = {t for s, t in self.calculated if s == source}
        return tags.pop() if len(tags) == 1 else None

    def value(self, name, tag, key, item):
        """A thing takes what the file of the building says, for its run or for all its runs. Only the rooms then take what the known home says."""
        full = self.full(name, tag) or (self.rooms[-1], tag)
        for scope in (f'{full[0]}/{full[1]}' if full[1] else None, full[0], *(self.rooms if full[0] in self.rooms else ())):
            if (scope, name, key) in self.values:
                return f'{self.data["building"]}.yaml: {scope}', self.values[scope, name, key][0]
        if full[0] in self.rooms:
            return self.files.find(name, tag, key, item)
        return (TIMETABLE, None) if key in self.files.hourly else (None, None)


class Join:
    def __init__(self, home):
        self.home, self.made, self.items, self.plans = home, {}, {}, {}
        self.now, self.stamp, self.prev, self.prev2, self.last, self.daily = {}, {}, {}, {}, {}, {}
        self.weather, self.hours, self.ahead = weather(home.kind), {}, []
        self.setpoint, self.series, self.before = {}, {}, {}
        self.start, self.taken_before, self.made_now, self.from_before = {}, {}, set(), False
        self.since, self.days, self.day_before, self.today = None, [], [], []
        self.month, self.mass, self.means, self.day_of = {key: [] for key in MONTH}, [], [], []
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
        found = [one for key, one in self.before[calculation]['year'].items() if key == name or '@' not in name and key.startswith(f'{name}@')]
        if len(found) != 1:
            raise NoValue(f'{calculation}: {len(found)} results named {name}')
        return found[0][output]

    def hours_of(self, label):
        return self.series[label]

    def plan(self, name, tag, key):
        """(rule, links, place, value, declaration): what the files say of this input. It is the same all year."""
        if (name, tag, key) not in self.plans:
            item = self.items[name][key]
            rule = self.home.rule(name, tag, key)
            links = self.home.links(name, tag, key, item) if rule is None and item.get('from') else []
            place, value = self.home.value(name, tag, key, item) if rule is None else (None, None)
            self.plans[name, tag, key] = rule, links, place, value, item
        return self.plans[name, tag, key]

    @staticmethod
    def thing(source, tag):
        """The tag without the run."""
        head, _, run = tag.rpartition('/')
        return head if run in (component(source).get('runs') or {}) else tag

    def result(self, source, tag, output, item, state):
        """One result of now or before, as the input says. None if there is none yet."""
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
        found = self.now.get(at[:2])
        if found is None and at[1] and at[0] == 'tank-zones':
            found = self.last.get(at[:2])           # without a run: what the tank is now, after its last run
        elif found is None or component(at[0])['how_often']['is'] == 'hour' and self.stamp[at[:2]] != self.h and self.h <= 8760 and at[0] not in ONCE_IS_ENOUGH:
            raise NoValue(f'hour {self.h}: {label} is not calculated, or comes later')
        return found[at[2]]

    def input(self, name, tag, key):
        if (name, tag, key) in self.start:
            return self.start[name, tag, key]
        rule, links, place, value, item = self.plan(name, tag, key)
        if (name, tag, key) in self.home.first and self.stamp.get((name, tag)) != self.h:
            first = self.home.first[name, tag, key]
            return first(self) if isinstance(first, Rule) else first
        if rule is not None:
            return rule(self) if isinstance(rule, Rule) else rule
        if key == 'h' and 'from' not in item:
            return self.h
        if links:
            parts = [self.result(*link, item, key in (component(name).get('state') or {})) for link in links]
            if None not in parts:
                return self.shape(parts, item, links)
        if value is not None and place != TIMETABLE:
            return value
        if key in self.hourly:
            return self.hourly[key]
        if 'initial' in item:
            first = item['initial']['is']
            own = self.home.value(name, tag, first, item)[1]
            return FIRST[first](self) if first in FIRST else float(first) if own is None else own
        raise NoValue(f'{address(name, tag)}.{key}: nothing gives it a value ({links or item.get("from") or "no link"})')

    def shape(self, parts, item, links):
        collect = item.get('collect') or {}
        if collect.get('own') == 'temperature':
            return parts[0][TEMPERATURES.index('theta_op_end')]
        if collect.get('own') == 'day':
            return parts[0][self.j - 1]
        if item.get('per') == 'wall' and ELEMENT.fullmatch(links[0][1].split('/')[-1]):         # the floor sees no sun and no sky (given.json)
            walls = {int(tag.split('/')[-1][1:]): value for (_, tag, _), value in zip(links, parts)}
            return [walls.get(n, 0) for n in range(len(self.home.files.house['walls']))]
        if 'sum' in collect:
            total = sum(flat(parts))
            return [total] if item.get('per') else total
        if item.get('per'):
            return flat(parts)
        if len(parts) > 1:
            raise NoValue(f'several sources and no list: {links}')
        return parts[0]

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
        size = {}
        for key, item in items.items():
            if item.get('per') and isinstance(given[key], list):
                size[item['per']] = max(size.get(item['per'], 0), len(given[key]))
        for key, item in items.items():         # one number holds for every element, and a list with one element is that element
            if item.get('per') and not isinstance(given[key], list):
                given[key] = [given[key]] * size.get(item['per'], 1)
            elif not item.get('per') and isinstance(given[key], list) and len(given[key]) == 1:
                given[key] = given[key][0]
        return given

    def run(self, name, tag, watch=None):
        self.load(name)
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
        return OTHER_USES if key == 'C_ECL_GR' and (OTHER_USES, '') in self.now else MONTH[key]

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
        self.now['season-of-the-day', ''] = self.last['season-of-the-day', ''] = first
        self.stamp['season-of-the-day', ''] = 0

    def once(self):
        self.hourly = {'p_s_occ': [v for day in self.table['p_occ']['week'] for v in day]}
        for step in self.home.steps('once'):
            self.run(*step)

    def hour(self, h, watch=None):
        self.h, self.hourly, self.made_now, self.taken_before = h, dict(self.hours[h]), set(), {}
        for name, tag in self.home.of_hour(h):
            if name == 'season-running-sums' and self.since is None:
                self.since = []
            if name == 'running-mean-outdoor-temperature':
                self.day_before, self.today = self.today, []
            if name == 'occupancy-for-shutters':
                self.hourly['p_s_occ'] = self.table['p_occ']['week'][int(self.now['legal-time', '']['jsem']) - 1]
            season = self.now.get(('season-of-the-day', ''))
            found = self.run(name, tag, watch)
            if name == 'legal-time':
                self.j = int(found['j'])
            if name == 'occupancy-for-shutters':
                self.hourly['p_s_occ'] = self.hours[h]['p_s_occ']
            if name == 'season-day-totals':
                self.days = [{**found, 'Aut_ch_pro': season['Aut_ch_pro'], 'Aut_ch_eff': self.daily['running-season-of-a-group', ''][self.j - 1]['Aut_ch_eff'] if ('running-season-of-a-group', '') in self.daily else season['Aut_ch_pro']}, *self.days[:28]]
                self.since = []
        self.today.append(self.now['outdoor-climate', '']['T_e'])
        if self.since is not None:
            self.since.append({key: self.now[source, ''][output] if (source, '') in self.now else 0 for key, (source, output) in SINCE.items()})      # the Bbio has no generation
        for key, past in self.month.items():
            past.append(self.now[self.of_month(key), ''][key])
            if self.stamp.get(('monthly-needs-of-a-group', '')) == h:
                past.clear()
        self.mass = [self.now['group-heat-balance', 'real-power']['theta_mq_end'], *self.mass[:336]]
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
    return yaml.safe_load((FOLDER / f'{name}.yaml').read_text(encoding='utf8'))


def calculations(data):
    """{name: data} of each calculation of a building. Most have only the energy use, without a name. With `calculations` each has its own home, order, hours and checks, and what is written beside them holds for all, or for those that `in` names."""
    if 'calculations' not in data:
        return {'': data}
    shared = {k: v for k, v in data.items() if k not in ('calculations', 'given', 'data')}
    of = lambda key, name, one: [row for row in data.get(key) or [] if name in listed(row.get('in', name))] + (one.get(key) or [])
    return {name: {**shared, **one, **{key: of(key, name, one) for key in ('given', 'data')}} for name, one in data['calculations'].items()}


def full_address(home, name, tag):
    """The address with its thing, also for the house."""
    thing, run = home.full(name, tag) or (home.rooms[-1], tag)
    return address(name, '/'.join(filter(None, (thing, run))))


def shown(home, watch):
    """The calculations of the equipment, with every input and result. Of the house itself only the results, and nothing of a single wall or window."""
    order = home.data['order']
    own, rows = {home.step(s) for s in [*order.get('hour', []), *(one for steps in order.get('instead', {}).values() for one in steps)]}, []
    for name, tag, given, found in watch:
        if (name, tag) in own:
            rows.append({'step': full_address(home, name, tag), 'inputs': given, 'results': found})
        elif not ELEMENT.fullmatch(tag):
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
            join.mass = list(value)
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
    counts = {c: tidy(rules[c](*([flat([x])[0] for x in join.series[o]] for o in one))) for c, one in of.items()}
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


def sources_of(data):
    home, lines, faults, used = Joined(data), [], [], set()
    for part, hour in (('once', 0), ('hour', 1), ('hour', 9), ('hour', 33), ('hour', 25), ('end', 0)):
        steps = home.of_hour(hour) if part == 'hour' else home.steps(part)
        for at, (step, tag) in enumerate(steps):
            c, where = component(step), full_address(home, step, tag)
            things = where.partition('@')[2]
            for key, item in {**c['inputs'], **(c.get('state') or {})}.items():
                if key == 'h' and 'from' not in item or step in LISTS and item.get('per') or (step, key) == ('long-heat-storage', 'hour'):
                    continue
                state, rule = key in (c.get('state') or {}), home.rule(step, tag, key)
                links = home.links(step, tag, key, item) if rule is None and item.get('from') else []
                place, value = home.value(step, tag, key, item) if rule is None else (None, None)
                if place and hasattr(home.files, 'label'):
                    place = place.replace('house.json', home.files.label)
                first_pass = (step, tag, key) in home.first and (step, tag) in steps[at + 1:]
                if part == 'hour' and not state and not item.get('step') and not first_pass:
                    faults += [f'{where}.{key}: {full_address(home, source, t)}.{output} comes later in the hour, or not at all' for source, t, output in links
                               if component(source)['how_often']['is'] == 'hour' and source not in ONCE_IS_ENOUGH and (source, t) not in steps[:at]]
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
                thing = things.partition('/')[0]
                scope = next((one for one in (things, thing, *(home.rooms if thing in home.rooms else ())) if (one, step, key) in home.values), None)
                if scope:
                    used.add((scope, step, key))
                    if (rule is not None or links) and 'initial' not in item:
                        faults.append(f'{where}.{key}: a value in data, and also {"a rule" if rule is not None else "a link that holds"}')
                text = f'rule: {rule.text if isinstance(rule, Rule) else rule}' if rule is not None else 'link: ' + ', '.join(f'{full_address(home, s, t)}.{o}' for s, t, o in links) if links else f'{place}: {value}'
                lines.append(f'{where}.{key} <- {text}')
    faults += [f'data: {one}@{scope}.{key} is used by nothing' for scope, one, key in home.values.keys() - used]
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
