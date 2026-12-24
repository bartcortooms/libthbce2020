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
from thspec import ROOT
from values import Files
from year import weather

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
    'restart-of-heating': lambda j: {key: [j.ahead[(j.h - 1 + n) % 8760][key] for n in range(7)] for key in ('p_ch', 'p_fr')},
}
FIRST = {'theta_i_first': lambda j: 19, 'theta_mq_first': lambda j: 18, 'theta_op_first': lambda j: 19, 'omega_i_first': lambda j: j.first_omega}
# The rules that given.json has in words
RULES = [
    ('air-entering-a-group', '', 'omega_o', 'all_of(0, 0, 0)'),
    ('air-entering-a-group', '', 'theta_o', 'all_of(0, [outdoor-climate.theta_ext], 0)'),
    ('air-entering-a-group', '', 'q_m', 'all_of([zone-air-balance.q_m_neuf_def], [zone-air-balance.q_m_neuf_EA], [window-airflow.Qma_j])'),
]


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
        value = eval(self.code, {'_': result, 'small': small, 'max': max, 'min': min, 'all_of': lambda *v: flat(v), 'year': get.year, 'hours': get.hours_of})
        return list(value) if isinstance(value, Several) else value


class Home:
    """What a known home says: its order, its links and its data."""

    def __init__(self, name):
        self.name, self.order = name, Order()
        self.files, self.sources = Files(self.order, name), Sources(self.order, name)
        self.given = {(i.get('component', ''), i.get('use', ''), i['input']): i['value'] for i in read_json('given.json')['inputs'] if name in i.get('runs', [name]) and 'value' in i}
        self.given |= {(c, use, key): Rule(text) for c, use, key, text in RULES}
        self.kept, self.first, self.idle = {}, {}, {}

    def steps(self, part, flags=frozenset()):
        return list(self.order.expand(part, self.name, flags))

    def of_hour(self, h):
        flags = frozenset(self.order.when(h))
        if flags not in self.kept:
            self.kept[flags] = self.steps('hour', flags)
        return self.kept[flags]

    def every(self):
        return [s for part in ('once', 'end') for s in self.steps(part)] + [s for h in (1, 2, 9, 25, 33) for s in self.of_hour(h)]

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
        super().__init__(data['home'])
        self.data = data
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
        self.calculated = {step for step in [*self.steps('ahead'), *self.every()]}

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
            if name in ('season-of-a-generation', 'running-season-of-a-group') and part == 'hour':
                shared += [] if done else [self.step(s) for s in order['midnight']]
                done = True
            elif not (part == 'once' and tag) and name not in order.get('without', []):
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
        self.weather, self.hours, self.ahead = weather(), {}, []
        self.setpoint, self.series = {}, {}
        self.start, self.taken_before, self.made_now, self.from_before = {}, {}, set(), False
        self.since, self.days, self.day_before, self.today = None, [], [], []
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
            return FIRST[first](self) if first in FIRST else float(first)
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
    def look_ahead(self):
        for h in range(1, 8761):
            self.h, self.hourly = h, {}
            clock = self.run('legal-time', '')
            month, week = (int(clock['m']), int(clock['s'])) if clock['m'] else (1, 1)
            for name, rows in self.table.items():
                kind, what = name.split('_')
                self.hourly[f'{kind}_a_{what}'] = rows['year'][month - 1][week - 1]
                self.hourly[f'{kind}_s_{what}'] = rows['week'][int(clock['jsem']) - 1][int(clock['h_jour']) - 1]
            self.hourly |= self.weather(h)
            self.hours[h] = self.hourly
            self.ahead.append(self.run('zone-schedules', ''))
            if h == 1:
                self.first_omega = self.run('outdoor-climate', '')['we']
        self.h, self.j = 0, 0
        self.now, self.stamp, self.last, self.daily = {}, {}, {}, {}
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
                self.days = [{**found, 'Aut_ch_pro': season['Aut_ch_pro'], 'Aut_ch_eff': self.daily['running-season-of-a-group', ''][self.j - 1]['Aut_ch_eff']}, *self.days[:28]]
                self.since = []
        self.today.append(self.now['outdoor-climate', '']['T_e'])
        if self.since is not None:
            self.since.append({key: self.now[source, ''][output] for key, (source, output) in SINCE.items()})
        self.prev2, self.prev = self.prev, dict(self.now)


    def whole(self, more=(), each_hour=None):
        """The year. `each_hour(h, watch, standing)` gets every calculation of each hour. `more` names results whose 8760 values to keep."""
        self.once()
        end = self.home.steps('end')
        wanted = {label: self.series.setdefault(label, []) for label in more}
        for name, tag in end:
            for key, item in self.load(name).items():
                rule, links, *_ = self.plan(name, tag, key)
                for label in re.findall(r"'([\w-]+(?:@[\w/-]+)?\.\w+)'", rule.text) if isinstance(rule, Rule) else [f'{address(s, t)}.{o}' for s, t, o in links if component(s)['how_often']['is'] == 'hour']:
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


def full_address(home, name, tag):
    """The address with its thing, also for the house."""
    thing, run = home.full(name, tag) or (home.rooms[-1], tag)
    return address(name, '/'.join(filter(None, (thing, run))))


def shown(home, watch):
    """The calculations of the equipment, with every input and result. Of the house itself only the results, and nothing of a single wall or window."""
    own, rows = {home.step(s) for s in home.data['order']['hour']}, []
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
    for label, found in standing.items():
        join.now[names[label]] = join.last[names[label]] = found
        join.stamp[names[label]] = 0
    join.hour(h, watch)
    return shown(home, watch)


def calculate(name):
    """The three hours, the end of the year and the counts."""
    import checks
    data = read(name)
    home, hours = Joined(data), {}
    join = Join(home)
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
    """One calculation or value on a line."""
    line = lambda x: json.dumps(x, ensure_ascii=False)
    out = ['{', ' "about": "Results of spec/tools/join.py for the building of the .yaml file beside this one. FORMAT.md (Buildings with data) explains the parts.",', ' "hours": {']
    hours = []
    for kind, hour in found['hours'].items():
        rows = [f'  {line(kind)}: {{', f'   "h": {hour["h"]},']
        for part in ('start', 'standing'):
            rows += [f'   {line(part)}: {{', ',\n'.join(f'    {line(k)}: {line(v)}' for k, v in hour[part].items()), '   },']
        hours.append('\n'.join([*rows, '   "expected": [', ',\n'.join(f'    {line(row)}' for row in hour['expected']), '   ]', '  }']))
    out += [',\n'.join(hours), ' },']
    for part, mark in (('year', ','), ('checks', '')):
        out += [f' {line(part)}: {{', ',\n'.join(f'  {line(k)}: {line(v)}' for k, v in found[part].items()), ' }' + mark]
    return '\n'.join([*out, '}', ''])


def sources(name):
    """(a line for every input of the building, what is wrong): where each input comes from, without calculating."""
    home, lines, faults, used = Joined(read(name)), [], [], set()
    for part, hour in (('once', 0), ('hour', 1), ('hour', 9), ('hour', 33), ('hour', 25), ('end', 0)):
        steps = home.of_hour(hour) if part == 'hour' else home.steps(part)
        for at, (step, tag) in enumerate(steps):
            c, where = component(step), full_address(home, step, tag)
            things = where.partition('@')[2]
            for key, item in {**c['inputs'], **(c.get('state') or {})}.items():
                if key == 'h' and 'from' not in item or step in LISTS and item.get('per'):
                    continue
                state, rule = key in (c.get('state') or {}), home.rule(step, tag, key)
                links = home.links(step, tag, key, item) if rule is None and item.get('from') else []
                place, value = home.value(step, tag, key, item) if rule is None else (None, None)
                first_pass = (step, tag, key) in home.first and (step, tag) in steps[at + 1:]
                if part == 'hour' and not state and not item.get('step') and not first_pass:
                    faults += [f'{where}.{key}: {full_address(home, source, t)}.{output} comes later in the hour, or not at all' for source, t, output in links
                               if component(source)['how_often']['is'] == 'hour' and source not in ONCE_IS_ENOUGH and (source, t) not in steps[:at]]
                if rule is None and not links and value is None and ('initial' not in item or item.get('from')) and key not in home.files.hourly:
                    faults.append(f'{where}.{key}: no value')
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
    right, home = json.loads(file.read_text(encoding='utf8')), Joined(read(args.name))
    wrong = [d for kind, hour in right['hours'].items() for d in far(one_hour(home, hour['h'], hour['start'], hour['standing']), hour['expected'], kind)]
    if not (args.hours or args.write):
        found = calculate(args.name)
        wrong += far({k: found[k] for k in ('year', 'checks')}, {k: right[k] for k in ('year', 'checks')}, args.name)
    print('\n'.join([*wrong[:40], f'{args.name}: {len(right["hours"])} hours{"" if args.hours or args.write else " and the year"}, {len(wrong)} differences']))
    sys.exit(bool(wrong))


if __name__ == '__main__':
    main()
