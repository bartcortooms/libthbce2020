"""One whole year of the house in spec/year/, calculated from the components alone. spec/YEAR.md explains the order and the choices.

    python3 spec/tools/year.py                                  the year: needs per month, seasons, Bbio
    python3 spec/tools/year.py --check                          compare it with spec/year/expected.json
    python3 spec/tools/year.py --reading window-opening.nights-and-absences=every-occupied-hour
                                                                 the same year with another option of a reading, and the difference
    python3 spec/tools/year.py --day 203                        that day (1 to 365), hour by hour
    python3 spec/tools/year.py --links                          follow every `from` of the components through the year
    python3 spec/tools/year.py --exact 300                      calculate 300 hours of the year in exact arithmetic too
    python3 spec/tools/year.py --house                          leave out and change every value of house.json, one at a time (half an hour)
    python3 spec/tools/year.py --write                          write spec/year/expected.json again

Ordinary floating-point numbers. A year is 8760 hours of about 75 calculations.
"""
import argparse
import copy
import json
import sys
import time

import fast
from thspec import ROOT, Component

FOLDER = ROOT / 'year'
SUN = ('Drp', 'Dfp', 'Rrp')
LIGHT = ('Erp', 'Efp', 'Errp')

# The values before the first hour. YEAR.md says where each comes from.
FIRST = {'theta_i_fin': 19, 'theta_mq_previous': 18, 'theta_op_1': 19, 'theta_op_2': 19, 'theta_rm_fin': 19, 'Topjmax_previous': 0, 'Topj_1_max_previous': 0}
FIRST_SEASON = {'Aut_ch_pro': 1, 'Aut_fr_pro': 0, 'Saison_gr': 3, 'Nb_redemarrage': 0}
TRIALS = {'0_0': (0, 0), '10_0': (10, 0), '0_10': (0, 10)}
TEMPERATURES = ('theta_i_mean', 'theta_rm_mean', 'theta_op_mean', 'theta_i_end', 'theta_s_end', 'theta_mq_end', 'theta_rm_end', 'theta_op_end')

# What is written down for each hour. A name that a component gives has its unit there.
HOURLY = ('T_e', 'Saison_gr', 'theta_iich', 'theta_iifr', 'theta_op_mean', 'theta_i_end', 'theta_mq_end', 'omega_i_end', 'q_m_neuf_def', 'Qma_j',
          'Q_sys_ch', 'Q_sys_fr', 'C_ECL_GR', 'Rprot_south', 'Rouv_south')
DAYS = (1, 36, 133, 199, 292)


def read(name):
    return json.loads((FOLDER / f'{name}.json').read_text(encoding='utf8'))


def columns(rows):
    """[{a: 1, b: 2}, {a: 3, b: 4}] as {a: [1, 3], b: [2, 4]}."""
    return {name: [row[name] for row in rows] for name in rows[0]}


def weather():
    """The function that weather.json describes, from the hour of the year to the weather. It is written like a component."""
    data = read('weather')
    unit = {'unit': '1'}
    component = Component({
        'id': 'weather', 'inputs': {'h': unit}, 'outputs': data['outputs'], 'tables': data['tables'],
        'equations': {name: {**unit, 'is': formula} for name, formula in data['equations'].items()}})
    run = fast.compiled(component)
    return lambda h: run({'h': h})


class Components:
    """Every component as a function, compiled when it is first used."""

    def __init__(self, options=None):
        self.options, self.made, self.inputs, self.calls, self.hour = options or {}, {}, {}, 0, 0

    def names(self, name):
        if name not in self.inputs:
            component = Component.load(name)
            self.inputs[name] = {**component.data['inputs'], **(component.data.get('state') or {})}
            self.made[name] = self.make(component)
        return self.inputs[name]

    def make(self, component):
        return fast.compiled(component, self.options.get(component.id))

    def __call__(self, name, given):
        self.calls += 1
        return self.made[name](given)


class Year:
    def __init__(self, components=None, house=None, scenarios=None, climate=None, first=None):
        self.components = components or Components()
        self.house, self.scenarios = house or read('house'), scenarios or read('scenarios')
        self.climate = climate or weather()
        H = self.house
        self.always = {**H['without_effect']['values'], **H['not_there']['values'], **H['bbio'], **H['every_window'], **H['house'], **self.scenarios['values']}
        self.openings = {w['name']: {'Rouv_op_man': 0, 'Rouv_op_auto': 0, 'Rouv_b': 0} for w in H['windows']}
        self.theta_rm, self.air_of_the_day = 0, []
        # The seasons: what holds now, the sums and dates carried from day to day, the finished days (the newest first) and the day that runs from 9 h
        self.season = dict(FIRST_SEASON)
        self.sums = {name: 0 for name in ('Nb_j_integration_ch', 'Nb_h_occ_somme_ch', 'MG_dh_ch', 'Nb_h_total_somme_ch', 'MG_bch',
                                          'Nb_h_occ_somme_fr', 'MG_dh_fr', 'MG_bfr')}
        self.dates = {name: 0 for name in ('j_debut_ch', 'j_fin_ch', 'j_debut_fr', 'j_fin_fr')}
        self.days, self.since_nine = [], None
        self.log, self.running, self.season_of, self.changes, self.opened = [], {}, [], [], None
        self.months = [{'Q_sys_ch': [], 'Q_sys_fr': [], 'C_ECL_GR': []} for _ in range(12)]
        # What does not change in the year
        self.always |= {name: value[0] if isinstance(value, list) else value for name, value in
                        self.run('reference-area', {}, **{name: [H['house'][name]] for name in ('Usage_number', 'SHAB_gr', 'SU_gr')}).items()}
        week = [value for day in self.scenarios['tables']['p_occ']['week'] for value in day]
        self.always |= self.run('weekly-occupied-hours', self.always, p_s_occ=week)
        self.factors = [self.run('window-factors', {**self.always, **w}) for w in H['windows']]
        self.leaks = None
        self.state = {**FIRST, 'omega_i_fin': self.run('outdoor-climate', {**self.always, **self.climate(1)})['we'], **(first or {})}

    def run(self, name, known, **given):
        """One component. An input that is not in `given` is taken from `known` by its name. --links checks where each one really came from."""
        return self.components(name, {key: given[key] if key in given else known[key] for key in self.components.names(name)})

    # --- Once a day ----------------------------------------------------------------------------------------------
    def nine_o_clock(self, now):
        """Before the hour that starts at 9 h legal time: close the day of the seasons, and decide what the systems may do."""
        if self.since_nine is not None:
            totals = self.run('season-day-totals', now, **columns(self.since_nine), **{k: [now[k]] * len(self.since_nine) for k in ('Q_req_gen_ch', 'Q_req_gen_fr')})
            season = self.season['Aut_ch_pro']
            self.days = [{**totals, 'Aut_ch_pro': season, 'Aut_ch_eff': season}, *self.days[:28]]
        self.since_nine = []
        before = self.season
        names = ('Nb_h_occ_jour', 'DH_ch_jour', 'DH_fr_jour', 'B_ch_jour', 'B_fr_jour', 'Aut_ch_pro', 'Aut_ch_eff')
        sums = self.run('season-running-sums', now, age=list(range(len(self.days))), **{k: [day[k] for day in self.days] for k in names},
                        **{f'{k}_1': v for k, v in self.sums.items()}, Nb_redemarrage_1=before['Nb_redemarrage'])
        # A sum that only rounding brought below 0 is 0 (how_to_use of season-running-sums)
        sums = {k: 0 if -1e-9 < v < 0 else v for k, v in sums.items()}
        self.sums = {k: sums[k] for k in self.sums}
        previous = {'Aut_ch_pro_1': before['Aut_ch_pro'], 'Aut_fr_pro_1': before['Aut_fr_pro'], 'Nb_redemarrage_1': before['Nb_redemarrage']}
        self.season = self.run('season-of-the-day', {**now, **sums, **previous}, Aut_ch_eff_1=before['Aut_ch_pro'])
        if not self.changes or any(self.season[k] != before[k] for k in ('Aut_ch_pro', 'Aut_fr_pro')):
            self.changes.append([int(now['j']), *(int(self.season[k]) for k in ('Aut_ch_pro', 'Aut_fr_pro', 'Saison_gr'))])
        self.dates = self.run('season-dates', {**now, **self.season, **previous}, **{f'{k}_1': v for k, v in self.dates.items()})

    def midnight(self, now):
        """In the first hour of a day in UTC: the running mean, from the 24 temperatures of the day before."""
        self.theta_rm = self.run('running-mean-outdoor-temperature', now, T_e=self.air_of_the_day, theta_rm_previous=self.theta_rm)['theta_rm']
        self.air_of_the_day = []

    # --- One hour ------------------------------------------------------------------------------------------------
    def schedules(self, now):
        """The factors of this week and of this hour, from the tables. In the last 25 hours of the year, those of week 1 of January."""
        month, week = (int(now['m']), int(now['s'])) if now['m'] else (1, 1)
        found = {}
        for name, table in self.scenarios['tables'].items():
            kind, what = name.split('_')
            found[f'{kind}_a_{what}'] = table['year'][month - 1][week - 1]
            found[f'{kind}_s_{what}'] = table['week'][int(now['jsem']) - 1][int(now['h_jour']) - 1]
        return found

    def sunlit(self, now, item, end):
        """Sun, sky and shade on one wall, thermal bridge or window. `end` is the last letter of its names, as in Drp_k."""
        on = {**now, **{name: item[f'{name}_{end}'] for name in ('alpha', 'beta') if f'{name}_{end}' in item}, **item}
        bare = self.run('sun-and-sky-on-a-surface', on)
        far = self.run('shading-by-horizon', on)
        lit = self.run('shading-by-masks', {**on, **bare, **far})
        return {**{f'{k}_{end}': lit[f'{k}_ev'] for k in (*SUN, *LIGHT)}, f'Q_er_{end}': bare['Q_er'], 'Etp_ev': lit['Etp_ev']}

    def envelope(self, now):
        """Walls and thermal bridges."""
        rows = []
        for one in self.house['walls']:
            wall = {**{k: now[k] for k in ('S_f_c_v_k', 'S_f_e_v_k')}, **self.house['every_wall'], **one}
            # The floor sees neither sun nor sky (how_to_use of opaque-walls)
            sun = self.sunlit(now, wall, 'k') if wall['beta_k'] < 180 else {f'{k}_k': 0 for k in (*SUN, 'Q_er')}
            rows.append({**wall, **sun})
        walls = columns([{k: v for k, v in row.items() if k in self.components.names('opaque-walls')} for row in rows])
        now |= self.run('opaque-walls', now, **walls)
        bridges = [{**self.house['every_bridge'], **bridge} for bridge in self.house['bridges']]
        rows = [{**bridge, **self.sunlit(now, bridge, 'l')} for bridge in bridges]
        bridges = columns([{k: v for k, v in row.items() if k in self.components.names('thermal-bridges')} for row in rows])
        now |= self.run('thermal-bridges', now, **bridges)

    def windows(self, now):
        """For each window its shutter, its heat and light, and whether somebody opens it. Then the air through all of them together."""
        rows = []
        for window, factors in zip(self.house['windows'], self.factors):
            one = {**now, **window, **factors}
            one |= self.sunlit(now, {**self.house['every_window'], **window}, 'b')
            one |= self.run('shutter-closing', one)
            one |= self.run('window-heat-and-light', one)
            old = self.openings[window['name']]
            one |= self.run('window-opening', one, Rouv_op_man_1=old['Rouv_op_man'], Rouv_op_auto_1=old['Rouv_op_auto'],
                            Rouv_b_1=old.get('Rouv_b', 0), branche_man_1=old.get('branche_man', 0),
                            branche_auto_1=old.get('branche_auto', 0))      # expected.json has only the first two: options use the others
            rows.append(one)
        many = columns(rows)
        given = {name: many[name] for name in ('Rouv_b', 'Aouvmax_b', 'Rprot', 'Typo_PM', 'alpha_b', 'beta_b')}
        now |= self.run('window-airflow', now, **given)
        now |= self.run('group-windows', now, **{name: many[name] for name in self.components.names('group-windows')})
        now |= self.run('artificial-lighting', now)
        if self.opened is None and any(share > 0 for share in many['Rouv_b']):
            self.opened = int(now['h'])
        now['Rprot_south'], now['Rouv_south'] = many['Rprot'][0], many['Rouv_b'][0]
        return {row['name']: {name: row[name] for name in ('Rouv_op_man', 'Rouv_op_auto', 'Rouv_b', 'branche_man', 'branche_auto')} for row in rows}

    def air(self, now):
        """The two fans of the Bbio, the leaks, and everything that enters together."""
        now |= self.run('bbio-ventilation-flows', now)
        now |= self.run('bbio-ventilation', now)
        if self.leaks is None:
            areas = {name: [now[name]] for name in ('A_gr_opv', 'A_gr_ophh', 'A_baies_v', 'A_baies_h')}
            self.leaks = self.run('zone-wind-leaks', now, **areas)
        now |= self.leaks
        zone = self.run('zone-air-balance', now, T_AN=[now['theta_ext']],
                        **{name: [now[name]] for name in ('q_m_spec_souffle', 'q_m_spec_repris', 'theta_i_fin', 'omega_i_fin')})
        now |= {name: value[0] if isinstance(value, list) else value for name, value in zone.items()}
        now |= self.run('air-entering-a-group', now, origin=['leaks', 'inlets', 'windows', 'system'],
                        q_m=[now['q_m_neuf_def'], now['q_m_neuf_EA'], now['Qma_j'], now['q_m_spec_souffle']],
                        theta_o=[0, now['theta_ext'], 0, now['T_air_souffle']], omega_o=[0, now['we'], 0, now['omega_air_souffle']])

    def balance(self, now, phi_sys_conv, phi_sys_rad):
        """The temperatures of the group with this power of the emitters."""
        gains = self.run('group-gains', now, phi_sys_rad=phi_sys_rad)
        return self.run('group-heat-balance', {**now, **gains}, phi_sys_conv=phi_sys_conv)

    def group(self, now):
        """Three trial runs, the gaps to comfort, the need, and the run with the real power, which alone counts for the next hour."""
        now |= self.run('group-exchanges', now)
        trials = {name: self.balance(now, *(watts * now['A_gr'] for watts in power)) for name, power in TRIALS.items()}
        now |= self.run('comfort-gaps', now, theta_op_moy_0_0=trials['0_0']['theta_op_mean'])
        now |= self.run('heating-and-cooling-need', now, temperature_kind=['operative' if '_op_' in k else 'other' for k in TEMPERATURES],
                        **{f'theta_{x}_moy_{name}': run[f'theta_{x}_mean'] for name, run in trials.items() for x in ('i', 'rm')},
                        **{f'theta_{name}': [run[k] for k in TEMPERATURES] for name, run in trials.items()})
        now |= self.balance(now, now['phi_sys_conv'], now['phi_sys_rad'])

    def hour(self, h):
        self.components.hour = h
        now = {**self.always, **self.state, 'h': h}
        now |= self.run('legal-time', now)
        if now['Hleg_deb'] == 9:
            self.nine_o_clock(now)
        now |= self.season
        self.season_of.append(dict(self.season))
        now |= self.schedules(now)
        now |= self.run('zone-schedules', now)
        today = self.scenarios['tables']['p_occ']['week'][int(now['jsem']) - 1]
        now |= self.run('occupancy-for-shutters', now, h=list(range(1, 25)), p_s_occ=today)
        now |= self.run('occupants-and-internal-gains', now, **{name: [now[name]] for name in ('t_a_occ', 't_s_occ', 't_a_ch', 't_s_ch', 't_a_w', 't_s_w')})
        now |= self.climate(h)
        now |= self.run('outdoor-climate', now)
        if now['IHJ'] == 1:
            self.midnight(now)
        self.air_of_the_day.append(now['T_e'])
        now['theta_rm'] = self.running[int(now['j'])] = self.theta_rm
        now |= self.run('yesterdays-highest-temperature', now)
        self.envelope(now)
        openings = self.windows(now)
        self.air(now)
        self.group(now)
        now |= self.run('water-balance-of-a-group', now)

        # The results of the hour
        for name, values in self.months[int(now['IMOIS']) - 1].items():
            values.append(now[name])
        if self.since_nine is not None:
            gaps = {name: now[name] for name in ('i_occ_zone', 'dtheta_op_inc_cons_ch', 'dtheta_op_inc_cons_fr', 'dtheta_op_inc_C1_fr')}
            self.since_nine.append({**gaps, 'Q_sys_ch': now['Q_sys_ch_brut'], 'Q_sys_fr': now['Q_sys_fr_brut']})
        self.log.append({'h': h, **{name: now[name] for name in HOURLY}})

        # Only now the state of the next hour
        self.openings = openings
        self.state = {'theta_i_fin': now['theta_i_end'], 'theta_mq_previous': now['theta_mq_end'], 'omega_i_fin': now['omega_i_end'],
                      'theta_op_1': now['theta_op_end'], 'theta_op_2': self.state['theta_op_1'], 'theta_rm_fin': now['theta_rm_end'],
                      'Topjmax_previous': now['Topjmax'], 'Topj_1_max_previous': now['Topj_1_max']}

    # --- The end of the year -------------------------------------------------------------------------------------
    def result(self):
        months = columns([self.run('monthly-needs-of-a-group', self.always, **hours) for hours in self.months])
        needs = {name: months[name] for name in ('B_Ch_mois', 'B_Fr_mois', 'B_Ecl_mois')}
        group = self.run('bbio-of-a-group', {}, **needs)
        total = self.run('bbio-of-a-zone-or-building', {}, SREF_gr=[self.always['SREF_gr']], **{k: [group[k]] for k in ('B_Ch_annuel', 'B_Fr_annuel', 'B_Ecl_annuel')})
        return {'year': {k: v for k, v in total.items()}, 'months': needs, 'seasons': {k: int(v) for k, v in self.dates.items()}}


def whole_year(components=None, **changes):
    year = Year(components, **changes)
    starts = {}
    for h in range(1, 8761):
        day = (h - 1) // 24 + 1
        if (h - 1) % 24 == 0 and day in DAYS:
            starts[day] = copy.deepcopy({'state': year.state, 'openings': year.openings})
        year.hour(h)
    return year, starts


def one_day(day, given, components=None, **changes):
    """The 24 hours of a day in UTC, from the state before it. The seasons of its hours and its running mean are given, since they need the days before."""
    year = Year(components, first=given['state'], **changes)
    year.openings, year.theta_rm = given['openings'], given['theta_rm']
    year.nine_o_clock = year.midnight = lambda now: None
    for hour, season in enumerate(given['season_of_the_hours'], 24 * (day - 1) + 1):
        year.season = {**FIRST_SEASON, 'Saison_gr': season, 'Aut_ch_pro': int(season >= 3), 'Aut_fr_pro': int(season in (1, 4))}
        year.hour(hour)
    return year.log


def options_of(texts):
    """['component.reading=option'] as {component: {reading: option}}. Refuses what would change nothing."""
    chosen = {}
    for text in texts:
        try:
            where, option = text.split('=')
            name, reading = where.split('.')
            component = Component.load(name)
            found = component.readings[reading]['options'][option]
        except (ValueError, KeyError, FileNotFoundError) as error:
            raise SystemExit(f'{text}: write component.reading=option, with names from spec/components ({error})') from error
        if component.equations({reading: option}) == component.equations():
            raise SystemExit(f'{text} changes no formula. The component says: {found["says"].strip()}')
        chosen.setdefault(name, {})[reading] = option
    return chosen


# --- What an implementer compares with ---------------------------------------------------------------------------
def expected(year, starts):
    """The content of expected.json."""
    days = {}
    for day, start in starts.items():
        span = slice(24 * (day - 1), 24 * day)
        rows = [[float(f'{row[name]:.12g}') for name in HOURLY] for row in year.log[span]]
        days[str(day)] = {**start, 'theta_rm': year.running[day], 'season_of_the_hours': [season['Saison_gr'] for season in year.season_of[span]], 'hours': rows}
    changes = {'columns': ['j', 'Aut_ch_pro', 'Aut_fr_pro', 'Saison_gr'], 'rows': year.changes}
    return {**year.result(), 'changes_of_season': changes, 'first_hour_with_a_window_open': year.opened, 'columns': list(HOURLY), 'days': days}


def differences(found, wanted):
    """What differs by more than the tolerances of expected.json: whole numbers not at all, needs and hours as it says."""
    allowed, faults = wanted['tolerance'], []

    def compare(what, a, b, limit):
        if abs(a - b) > limit:
            faults.append(f'{what}: {a} is not {b}')
    for part, limit in (('year', allowed['year']), ('seasons', 0)):
        for name, value in wanted[part].items():
            compare(name, found[part][name], value, limit)
    for name, values in wanted['months'].items():
        for i, value in enumerate(values, 1):
            compare(f'{name} {i}', found['months'][name][i - 1], value, allowed['month'])
    if found['changes_of_season'] != wanted['changes_of_season']:
        faults.append(f"changes of season: {found['changes_of_season']['rows']} is not {wanted['changes_of_season']['rows']}")
    compare('first hour with a window open', found['first_hour_with_a_window_open'], wanted['first_hour_with_a_window_open'], 0)
    return faults


def day_differences(day, wanted, components=None):
    """The same for one day, calculated from the state that expected.json gives for its start."""
    given = wanted['days'][day]
    log, faults = one_day(int(day), given, components), []
    for row, hour in zip(given['hours'], log):
        for name, value in zip(wanted['columns'], row):
            if abs(hour[name] - value) > wanted['tolerance']['hour_W' if name in ('Q_sys_ch', 'Q_sys_fr') else 'hour']:
                faults.append(f'day {day}, hour {hour["h"]}, {name}: {hour[name]} is not {value}')
    return faults


def layout(value, indent=0):
    """JSON with every list or small group of plain values on one line."""
    if isinstance(value, dict) and any(isinstance(v, (dict, list)) for v in value.values()):
        inner = [f'{json.dumps(k)}: {layout(v, indent + 2)}' for k, v in value.items()]
    elif isinstance(value, list) and any(isinstance(v, (dict, list)) for v in value):
        inner = [layout(v, indent + 2) for v in value]
    else:
        return json.dumps(value)
    first, last = '{}' if isinstance(value, dict) else '[]'
    pad = ' ' * indent
    return f'{first}\n' + ',\n'.join(f'{pad}  {line}' for line in inner) + f'\n{pad}{last}'


def print_result(result):
    print('month  heating  cooling    light   kWh/m2')
    for i, row in enumerate(zip(*result['months'].values()), 1):
        print(f'{i:5}' + ''.join(f'{value:9.3f}' for value in row))
    print(' year' + ''.join(f'{result["year"][k]:9.3f}' for k in ('B_Ch', 'B_Fr', 'B_Ecl')) + f'   Bbio {result["year"]["Bbio_pts"]:.3f} points')
    for day, heating, cooling, _ in result['changes_of_season']['rows']:
        print(f'from 9 h on day {day:3}: heating {"on" if heating else "off"}, cooling {"on" if cooling else "off"}')
    print('the last changes: heating allowed until day {j_fin_ch} and from day {j_debut_ch}, cooling from day {j_debut_fr} to day {j_fin_fr}'.format(**result['seasons']))


def print_day(rows):
    print(' '.join(f'{name[:11]:>11}' for name in ('h', *HOURLY)))
    for row in rows:
        print(' '.join(f'{value:11.5g}' for value in row.values()))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--reading', action='append', default=[], metavar='component.reading=option')
    parser.add_argument('--day', type=int, choices=range(1, 366), metavar='1..365')
    parser.add_argument('--links', action='store_true')
    parser.add_argument('--exact', type=int, metavar='HOURS')
    parser.add_argument('--house', action='store_true')
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--write', action='store_true')
    asked = parser.parse_args()
    options, begun = options_of(asked.reading), time.time()
    if options and (asked.check or asked.write or asked.house):
        parser.error('expected.json holds the year with the chosen readings only')
    if asked.house:
        import year_checks
        return 0 if year_checks.house() else 1
    if asked.exact or asked.links:
        import year_checks
        return 0 if (year_checks.exact(asked.exact, options) if asked.exact else year_checks.links(options)) else 1
    year, starts = whole_year(Components(options))
    found = expected(year, starts)
    if asked.write:
        found = {**{key: read('expected')[key] for key in ('about', 'tolerance')}, **found}
        (FOLDER / 'expected.json').write_text(layout(found) + '\n', encoding='utf8')
    if asked.day:
        print_day(year.log[24 * (asked.day - 1):24 * asked.day])
    else:
        print_result(found)
    if options:
        usual = read('expected')['year']
        print('with the chosen readings: ' + ', '.join(f'{k} {usual[k]:.3f} ({found["year"][k] - usual[k]:+.3f})' for k in ('B_Ch', 'B_Fr', 'B_Ecl', 'Bbio_pts')))
    print(f'{time.time() - begun:.0f} s, {year.components.calls} calculations')
    if asked.check:
        wanted = read('expected')
        faults = differences(found, wanted) + [fault for day in wanted['days'] for fault in day_differences(day, wanted)]
        print('\n'.join(faults[:20]) or 'The year and the days agree with spec/year/expected.json')
        return 1 if faults else 0
    return 0


if __name__ == '__main__':
    sys.exit(main())
