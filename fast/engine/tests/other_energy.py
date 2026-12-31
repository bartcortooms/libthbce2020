"""Calculates the use of energy (Th-C) of buildings of other uses that the specification has not, with its own program spec/tools/join.py, which reads the components.
All values are invented. The school, the canteen and the sports hall are those of other_summers.py.

    python3 fast/engine/tests/other_energy.py FOLDER [NAME]    # an empty folder for a copy of the specification. Writes tests/other-energy.json
"""
import copy
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import yaml

from other_summers import FLOWS, HERE, OFFICE, SPEC, UNIT, canteen, change, row, rule, school, sports_hall

SPLIT = 'home-with-split-units-and-a-water-heater-on-stale-air'
DH = 500          # °C·h in place of the summer comfort, for each group


def a_lift(plan, year, things, usage, zone_people):
    things['lift'] = {'is': 'a lift', 'part_of': 'building', 'words': [], 'runs': {'lifts': 'all'}}
    hour = year['order']['hour']
    hour.insert(hour.index('energy-use-of-a-zone-or-building@building'), 'lifts@lift')
    change(plan, 'energy-use-of-a-zone-or-building', W_cef_ascenseurs=None)
    plan['data'] += [row('lift', 'lifts', TechMac='hydraulic', Q=1000, V=0.6, H=6, netage=2, Cp_connu='no', Cp_saisi=0, veille_connue='nothing', Pti_saisi=0, dP1_saisi=0, T1_saisi=0, dP2_saisi=0, T2_saisi=0,
                         C=[1], Q_autres=[0], Usage=[usage], NB=[zone_people])]
    plan['given'] += [rule('lifts@lift.Uk_annuel', "total(ahead('zone-schedules.Uk'))")]
    year['checks'].append({'name': 'electricity of the lift, kWh', 'rule': 'kWh', 'of': ['lifts@lift.W_cef_ascenseurs']})


def school_with_a_lift(plan, year, house, things):
    """Extraction alone, whose fan runs slower while the rooms are empty, and a lift."""
    school(plan, year, house, things)
    order = year['order']
    order['midnight'].remove('season-of-a-network@unit')
    order['hour'].insert(0, 'extract-fan@group')
    del order['instead']['running-season-of-a-group']
    things['group']['runs']['extract-fan'] = 'all'
    year['checks'] = [c for c in year['checks'] if 'unit' not in str(c)] + [{'name': 'electricity of the fans, kWh', 'rule': 'kWh', 'of': ['extract-fan@group.Cvent_g']}]
    plan['data'].append(row('group', 'extract-fan', Pventpointe=0, i_rafnoc_active=0, P_vent_rafnoc_rep=0, Dugd=[0, 0], R_rep=[0.6], b=[1]))
    plan['given'].append(rule('extract-fan@group.Pventbase', '110 if [zone-schedules.I_vent] > 0 else 20'))
    a_lift(plan, year, things, '5', 60)


def season_as_if_cooled(plan, year, things, it, what):
    """What cools without a machine runs in the cooling season that the rooms would have if a machine cooled them. `it` takes the season, `what` puts it in a list or not."""
    season = 'season-as-if-cooled'
    things[season] = {'is': 'a season for what cools without a machine', 'part_of': 'group', 'words': [], 'runs': {'season-of-the-day': 'all'}}
    year['order']['instead']['season-of-the-day'] = ['season-of-the-day@building', f'season-of-the-day@{season}']
    plan['data'].append(row(season, 'season-of-the-day', i_clim=1, calculation='Th-C', is_confort_adaptatif=0))
    plan['given'] = [g for g in plan['given'] if g.get('input') != it] + [
        # No season is known before 9 h on the first day.
        rule(it, what.format(f'0 if [legal-time.j] == 1 and [legal-time.h_jour] < 10 else [season-of-the-day@{season}.Aut_fr_pro]'))]


def canteen_in_the_year(plan, year, house, things):
    canteen(plan, year, house, things)
    season_as_if_cooled(plan, year, things, 'extra-ventilation@unit.Aut_fr_pro', 'all_of({})')


def sports_hall_in_the_year(plan, year, house, things):
    """The electricity of the ceiling fans counts as ventilation."""
    sports_hall(plan, year, house, things)
    season_as_if_cooled(plan, year, things, 'ceiling-fans@group.Aut_fr_pro', '{}')
    year['order']['instead']['outdoor-climate'] = ['outdoor-climate', *year['order']['instead'].pop('summer-comfort-limit')]
    change(plan, 'energy-use-of-a-zone-or-building', W_abs_GA=None)


def of(name, text):
    """The same text about the part of the building with this mark."""
    return re.sub(r'@(group|unit|rooms-generation|water-generation|radiators|tank|element|assumed-heaters)\b', lambda m: f'@{THINGS[name].get(m[1]) or m[1] + name}', text)


THINGS = {'-m': {'group': 'meeting-rooms'}, '-w': {'group': 'work-rooms'}}


def renamed(name, x):
    if isinstance(x, str):
        return of(name, x)
    if isinstance(x, list):
        return [renamed(name, y) for y in x]
    return {k: renamed(name, v) for k, v in x.items()} if isinstance(x, dict) else x


def partly_cooled(plan, year, house, things):
    """The office twice in one zone, each part with its own unit, its own small tank and its own heating. In the smaller part, the meeting rooms, one reversible heat pump blows warm and cold air."""
    marks = {'-m': (0.3, 'meeting-rooms'), '-w': (0.7, 'work-rooms')}
    plan['home'], plan['rooms'] = 'flats', ['building']
    # The house: the walls and windows of the south and the west belong to the meeting rooms, with their part of the roof and of the floor.
    common = house['house']
    groups = []
    own = ('A_gr', 'V', 'flats_crossed', 'q_spec_rep_conv_pointe', 'q_spec_rep_conv_base', 'q_spec_souffle_conv_pointe', 'q_spec_souffle_conv_base')
    for mark, (part, name) in marks.items():
        mine = lambda w: w['name'].partition(',')[2].strip() == 'south' or w['name'] == 'south' if mark == '-m' else not (w['name'].partition(',')[2].strip() == 'south' or w['name'] == 'south')
        walls = [copy.deepcopy(w) | ({'A_k': w['A_k'] * part} if w['beta_k'] != 90 else {}) for w in house['walls'] if w['beta_k'] != 90 or mine(w)]
        values = {k: common[k] * part if k in ('A_gr', 'V') else common[k] for k in own}
        group = {'name': name, 'about': '', 'components': {}, 'house': values | {'SU_gr': values['A_gr'], 'SHAB_gr': 0} | ({'i_clim': 1} if mark == '-m' else {}), 'walls': walls,
                 'bridges': [b for b in house['bridges'] if mine(b)], 'windows': [w | ({'cooled': 'yes'} if mark == '-m' else {}) for w in house['windows'] if mine(w)]}
        groups.append(group)
    for k in own:
        del common[k]
    common |= {'SU_gr': [g['house']['SU_gr'] for g in groups], 'SHAB_gr': [0, 0], 'Q_4Pa_mesure': [1.0, 1.0]}
    for part in ('walls', 'bridges', 'windows'):
        del house[part]
    house['groups'] = groups
    block = json.loads((SPEC / 'year' / 'buildings' / 'block-of-flats-with-a-shared-boiler-house.json').read_text())
    for part in ('not_there', 'without_effect', 'arrangements', 'replaced', 'bbio'):
        house[part] = block[part]
    # The things twice. What the office has once for its only group, such as its season, each group has.
    moved = ('season-of-the-day', 'season-day-totals', 'season-running-sums', 'running-season-of-a-group')
    building = things['building']
    building['words'].remove('one-group')
    first = {k: things.pop(k) for k in list(things) if k != 'building'}
    first['group']['runs'] |= {k: building['runs'].pop(k) for k in moved}
    building['runs'].pop('season-of-a-network', None)
    building['runs']['imaginary-hall'] = 'all'
    for mark, (_, name) in marks.items():
        for thing, one in first.items():
            to = lambda x: THINGS[mark].get(x) or (x if x == 'building' else x + mark)
            things[to(thing)] = copy.deepcopy(one) | {'part_of': to(one['part_of'])} | ({'with': [to(x) for x in one['with']]} if 'with' in one else {})
    # The order.
    order = year['order']
    twice = lambda steps: [s for one in steps for s in ([one] if one.endswith('@building') else [of(m, one) for m in marks])]
    order['once'] = twice(order['once'])
    order['midnight'] = [of(m, s) for m in marks for s in ('season-of-a-generation@rooms-generation', 'running-season-of-a-group@group', 'season-of-a-network@unit')]
    order['hour'] = twice(order['hour'])
    order['instead'] = {of(m, f'{k}@group'): [of(m, s) for s in steps] for k, steps in order['instead'].items() for m in marks}
    # The data and the rules.
    data = []
    for one in plan['data']:
        thing, _, run = one['at'].partition('/')
        if one['component'] in moved:
            one['at'] = thing = 'group'
        if thing == 'building':
            data.append(one)
            continue
        for m in marks:
            data.append(copy.deepcopy(one) | {'at': of(m, f'@{thing}')[1:] + (f'/{run}' if run else '')})
    plan['data'] = data
    rules = []
    for g in plan['given']:
        text = str(g['input'])
        if '@building' in text:
            rules.append(g)
            continue
        for m in marks:
            one = renamed(m, copy.deepcopy(g))
            if isinstance(one.get('is'), str):
                one['is'] = re.sub(r'\[zone-air-balance\.(q_m_neuf_def|q_m_neuf_EA)\]', r'own([zone-air-balance.\1])', one['is']).replace('[window-airflow.Qma_j]', f'[{of(m, "window-airflow@group")}.Qma_j]')
            rules.append(one)
    plan['given'] = rules
    a = {m: 480 * part for m, (part, _) in marks.items()}
    for one in plan['data']:
        v, m = one['values'], '-m' if one['at'].partition('/')[0] in ('meeting-rooms', 'unit-m', 'assumed-heaters-m') else '-w'
        if one['at'] == 'building':
            continue
        for key, new in {'Nu_em': [a[m]], 'A_gr': [a[m]], 'S_level': [a[m] / 2, a[m] / 2]}.items():
            if key in v:
                v[key] = new
    part = lambda values, m: [round(x * marks[m][0], 6) for x in values]
    for one in plan['data']:
        m = '-m' if one['at'].partition('/')[0] in ('meeting-rooms', 'unit-m') else '-w'
        for key in ('q_spec_occ', 'q_souffle_max'):
            if key in one['values']:
                one['values'][key] = part(one['values'][key], m)
        for key in ('Pvent_occ_rep', 'Pvent_occ_sou'):
            if key in one['values']:
                one['values'][key] = part([one['values'][key]], m)[0]
        if one['at'] == 'radiators-w' and 'P_ngen' in one['values']:
            one['values']['P_ngen'] = 16000
    # The trial powers are 10 W for each m².
    for g in plan['given']:
        if g['is'] == 4800:
            g['is'] = 10 * a['-m' if 'meeting' in str(g['input']) else '-w']
    zero = {'M': [0, 0], 'M_prime': [0, 0], 'r': [1, 1]}
    change(plan, 'zone-air-balance', **zero)
    change(plan, 'energy-use-of-a-zone-or-building', poste=['ch', 'fr', 'ecs', 'ch', 'ecs'], energie=['elec'] * 5, W_vent_loc_tot=[0, 0], W_abs_GA=[0, 0])
    change(plan, 'cooling-lump-sum', Groupe_is_climatise=[1, 0], Seuil_haut=[1150, 1150])
    for g in plan['given']:
        if g['input'] == 'energy-use-of-a-zone-or-building@building.Q_cef_gen_gr':
            g['is'] = 'all_of([generation-totals@rooms-generation-m.Q_cef_gen_1_50], [generation-totals@rooms-generation-m.Q_cef_gen_2_50], [generation-totals@water-generation-m.Q_cef_gen_3_50], ' \
                      '[generation-totals@rooms-generation-w.Q_cef_gen_1_50], [generation-totals@water-generation-w.Q_cef_gen_3_50])'
    ducts = [f'supply-ducts-of-an-air-unit@unit{m}/neutral' for m in marks]
    plan['given'] += [rule('zone-air-balance@building.q_m_spec_souffle', 'all_of(' + ', '.join(f'[{d}.q_m_spec_souffle]' for d in ducts) + ')'),
                      rule('zone-air-balance@building.q_m_spec_repris', 'all_of(' + ', '.join(f'[{UNIT}@unit{m}/neutral.q_m_spec_repris]' for m in marks) + ')')]
    year['checks'] = [renamed(m, copy.deepcopy(c)) | {'name': f'{c["name"]}, {marks[m][1]}'} for c in year['checks'] for m in marks if not any(w in str(c['name']) for w in ('radiators', 'appliances'))]
    for c in year['checks']:
        name = marks['-m' if 'meeting' in c['name'] else '-w'][1]
        c['of'] = [re.sub(r'^([\w-]+)\.', rf'\1@{name}.', s) for s in c['of']]
    year['checks'] += [{'name': 'cooling season', 'rule': 'hours at 1', 'of': ['season-of-the-day@meeting-rooms.Aut_fr_pro']}, {'name': 'cold of the machine, kWh', 'rule': 'kWh', 'of': ['heat-pump-in-an-hour@outdoor-unit/cooling.Q_fou']}]
    the_machine(plan, year, things)


def the_machine(plan, year, things):
    """The split unit of the home of the specification, in place of the radiators of the meeting rooms. Its powers are those of its tables."""
    group, generation, pump = 'meeting-rooms', 'rooms-generation-m', 'outdoor-unit'
    split = yaml.safe_load((SPEC / 'year' / 'buildings' / f'{SPLIT}.yaml').read_text())
    of_split = yaml.safe_load((SPEC / 'buildings' / f'{SPLIT}.yaml').read_text())['things']
    del things['radiators-m']
    things[pump] = of_split[pump] | {'part_of': generation}
    things[generation] = of_split['air-generation'] | {'part_of': 'building'}
    things[group]['words'] = ['emitters-without-pipes', 'season-with-cooling']
    del things[group]['runs']['water-balance-of-a-group']
    things[group]['runs'] |= {k: 'all' for k in ('equivalent-cooling-emitter-of-a-group', 'cooling-coils-of-the-emitters', 'water-balance-with-drying', 'cooling-need-with-drying', 'cooling-pipes-between-groups')}
    order = year['order']
    order['instead']['water-balance-of-a-group@meeting-rooms'] = [f'{c}@{group}' for c in ('cooling-coils-of-the-emitters', 'water-balance-with-drying', 'cooling-need-with-drying')]
    order['once'] += [f'equivalent-cooling-emitter-of-a-group@{group}', f'heat-pump-performance-table@{pump}/heating', f'cooling-machine-performance-table@{pump}', f'heat-pump-part-load-data@{pump}/heating', f'heat-pump-part-load-data@{pump}/cooling']
    hour = [s for s in order['hour'] if not (s.partition('@')[2].startswith((generation, 'radiators-m')))]
    hour.insert(hour.index(f'demand-of-a-group-on-the-generators@{group}'), f'cooling-pipes-between-groups@{group}')
    at = next(i for i, s in enumerate(hour) if s.startswith('generation-control@'))
    theirs = [s for s in split['calculations']['Th-C']['order']['hour'] if s.partition('@')[2].partition('/')[0] in ('air-generation', pump)]
    order['hour'] = hour[:at] + [s.replace('@air-generation', f'@{generation}') for s in theirs] + hour[at:]
    gone = ('radiators-m', generation)
    plan['data'] = [d for d in plan['data'] if not d['at'].startswith(gone)]
    for d in split['data']:
        thing, _, run = d['at'].partition('/')
        if thing in ('air-generation', pump) and 'Th-C' in d.get('in', ['Th-C']):
            plan['data'].append(copy.deepcopy(d) | {'at': (generation if thing == 'air-generation' else thing) + (f'/{run}' if run else '')})
    compact = {'equivalent-cooling-emitter-of-a-group': dict(Rat_s_fr=[1], Rat_t_fr=[1], convection=['cold-air'], spatial_source=['class'], class_em=['B'], h_sp=[2.8], delta_vs_own=[0], temporal_source=['default'], full_stop=['yes'], delta_vt_own=[0]),
               'cooling-coils-of-the-emitters': dict(batterie=['constant'], id_type=['fictitious'], id_gest_fr=['constant-departure'], theta_dep_dim_fr=[7], theta_ret_dim_fr=[12], dtheta_em_dim_fr=[-5], Q_m_recirc=[0]),
               'water-balance-with-drying': dict(Q_m_recirc=[0]),
               'cooling-pipes-between-groups': dict(id_type='air', delta_fonct_ds=[0], q_eff_ds=[0], theta_dep_ds=[0], theta_ret_ds=[0], q_resid_ds=[0], theta_dep_dim_fr=[0], theta_ret_dim_fr=[0], dtheta_em_dim_fr=[-1], A_gr=[144])}
    plan['data'] += [row(group, component, **values) for component, values in compact.items()]
    for d in plan['data']:
        if d['at'] != group:
            continue
        v = d['values']
        if d['component'] == 'equivalent-emitter-of-a-group':
            v |= {k: new for k, new in {'appliance': ['other'], 'convection': ['warm-air'], 'class_em': ['B2']}.items() if k in v}
        if d['component'] == 'heating-and-cooling-need':
            d['values'] = {'id_em_chaud': [1], 'id_em_froid': [1]}
        if d['component'] == 'running-season-of-a-group':
            d['values'] = {'id_desservi_ch': [1], 'id_desservi_fr': [1], 'id_raccord_reseau': [0]}
        if d['component'] == 'demand-of-a-group-on-the-generators':
            d['values'] = {'Rat_surf_dess': [1, 1]}
    demand = f'demand-of-a-group-on-the-generators@{group}'
    plan['given'] += [
        rule('demand-of-a-group-on-the-generators@work-rooms.Q_sys_gr', 'all_of([heating-and-cooling-need@work-rooms.Q_sys_ch_em])'),
        rule(f'heat-pump-air-source@{pump}.T_air_extrait', 0),
        rule(f'{demand}.id_fonction', "all_of('heating', 'cooling')"),
        rule(f'{demand}.Q_sys_gr', f'all_of([heating-and-cooling-need@{group}.Q_sys_ch_em], [cooling-need-with-drying@{group}.Q_sys_fr_tot_em])'),
        rule(f'{demand}.Q_sys_ds_req', f'all_of([pipes-between-groups@{group}.Q_sys_ds_req_ch], [cooling-pipes-between-groups@{group}.Q_sys_ds_req_fr])'),
        rule(f'{demand}.Q_sys_dp', f'all_of([pipes-between-groups@{group}.Q_sys_ch], [cooling-pipes-between-groups@{group}.Q_sys_fr])'),
        {'all_0': f'heat-pump-in-an-hour@{pump}/cooling', 'if': f'[demand-on-a-machine-that-cools@{pump}.appel] == 0'},
        rule(f'generation-totals@{generation}.id_relance_ch', f'0 if [restart-of-heating@{group}.theta_iich_relance] == 0 else [temperature-of-a-generation@{generation}.id_relance_ch]'),
    ]


BUILDINGS = {'school': school_with_a_lift, 'canteen': canteen_in_the_year, 'sports-hall': sports_hall_in_the_year, 'partly-cooled-office': partly_cooled}


def main():
    folder = Path(sys.argv[1])
    there = folder / 'spec'
    shutil.copytree(SPEC, there, ignore=shutil.ignore_patterns('JOURNAL.md', '__pycache__', 'vectors'), dirs_exist_ok=True)
    data = there / 'year' / 'buildings'
    file = HERE / 'other-energy.json'
    out = json.loads(file.read_text()) if file.exists() else {'about': 'Written by other_energy.py. All values are invented.', 'buildings': {}}
    for name in sys.argv[2:] or BUILDINGS:
        house = json.loads((data / f'{OFFICE}-house.json').read_text())
        plan = yaml.safe_load((data / f'{OFFICE}.yaml').read_text())
        about = yaml.safe_load((there / 'buildings' / f'{OFFICE}.yaml').read_text())
        year = copy.deepcopy(plan['calculations']['Th-C'])
        year['hours'] = {'at-work': {'after': 200, 'first_with': '[zone-schedules.i_occ_zone] == 1 and [legal-time.jsem] == 2'}}
        # What only this calculation has stands beside the order there, and beside the data here.
        plan['data'] = [one for one in plan['data'] if 'Th-C' in one.get('in', ['Th-C'])] + year.pop('data', [])
        plan['given'] = [one for one in plan.get('given', []) if 'Th-C' in one.get('in', ['Th-C'])] + year.pop('given', [])
        plan |= {'building': name, 'house': f'{name}-house.json', 'calculations': {'Th-C': year}}
        for part in ('has_none', 'left_out', 'expected'):      # what they say is about the first building
            about[part] = []
        BUILDINGS[name](plan, year, house, about['things'])
        groups = [g['name'] for g in house.get('groups', [])]
        year['checks'] += [{'name': ', '.join(['hours in which heating may run', *g]), 'rule': 'hours at 1', 'of': [f'running-season-of-a-group@{"".join(g) or "building"}.Aut_ch_eff']} for g in ([[g] for g in groups] or [[]])]
        if groups:
            year['checks'].append({'name': 'hours in which cooling may run', 'rule': 'hours at 1', 'of': [f'running-season-of-a-group@{groups[0]}.Aut_fr_eff']})
        plan['given'] = [g for g in plan['given'] if g.get('input') != 'cooling-lump-sum@building.DH'] + [rule('cooling-lump-sum@building.DH', f'all_of({", ".join([str(DH)] * len(house.get("groups", [0])))})')]
        (data / f'{name}-house.json').write_text(json.dumps(house))
        (data / f'{name}.yaml').write_text(yaml.safe_dump(plan, sort_keys=False))
        (there / 'buildings' / f'{name}.yaml').write_text(yaml.safe_dump(about, sort_keys=False))
        done = subprocess.run([sys.executable, str(there / 'tools' / 'join.py'), name, '--write'], capture_output=True, text=True)
        print(name, done.stdout[-1500:], done.stderr[-2500:], flush=True)
        if not (data / f'{name}.json').exists():
            continue
        found = json.loads((data / f'{name}.json').read_text())['calculations']['Th-C']
        out['buildings'][name] = {'house': house, 'year': found['year'], 'checks': found['checks']} if 'groups' in house else {'house': {'house': house['house']}, 'year': found['year'], 'checks': found['checks']}
    file.write_text(json.dumps(out, indent=1) + '\n')


if __name__ == '__main__':
    main()
