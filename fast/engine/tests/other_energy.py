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

from other_summers import BLOCK, FLOWS, HERE, OFFICE, SPEC, UNIT, a_shop, a_workshop, canteen, change, changing_rooms, health_rooms, rooms, row, rule, school, sports_hall, times_of
from two_of_a_kind import FLOOR, SPLIT, one_machine_for_air_and_water, two_kinds_of_water_heater, venetian_blinds, warm_floor_and_electric_heaters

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


def with_fans_in_its_emitters(plan, year, house, things):
    """The partly cooled office. The indoor units of the meeting rooms have fans that their machine does not count, and the radiators of the work rooms too, set by hand."""
    partly_cooled(plan, year, house, things)
    fans = {'meeting-rooms': dict(id_em_chaud=[1], id_em_froid=[1], Gest_VCV=['automatic-with-stop'], i_spv=[0], P_VCV_GV=[210], P_VCV_MV=[140], P_VCV_PV=[80], P_VCV_SPV=[0], Q_v_recirc_GV=[2400], Q_v_recirc_MV=[1700], Q_v_recirc_PV=[1100]),
            'work-rooms': dict(id_em_chaud=[1], id_em_froid=[0], Rat_eff_fr=[0], Gest_VCV=['manual'], i_spv=[0], P_VCV_GV=[300], P_VCV_MV=[190], P_VCV_PV=[110], P_VCV_SPV=[0], Q_v_recirc_GV=[0], Q_v_recirc_MV=[0], Q_v_recirc_PV=[0])}
    change(plan, 'recovered-losses', phi_vent_loc_vc=None)
    change(plan, 'cooling-coils-of-the-emitters', Q_m_recirc=None)
    change(plan, 'water-balance-with-drying', Q_m_recirc=None)
    change(plan, 'energy-use-of-a-zone-or-building', W_vent_loc_tot=None)
    for group, values in fans.items():
        things[group]['runs']['fans-of-the-emitters'] = 'all'
        # Before the coil, which looks at the air of the fans.
        steps = year['order']['instead']['water-balance-of-a-group@meeting-rooms'] if group == 'meeting-rooms' else year['order']['hour']
        steps.insert(0, f'fans-of-the-emitters@{group}')
        plan['data'].append(row(group, 'fans-of-the-emitters', A_gr=144 if group == 'meeting-rooms' else 336, **values))
    plan['given'].append(rule('energy-use-of-a-zone-or-building@building.W_vent_loc_tot', 'all_of([fans-of-the-emitters@meeting-rooms.W_vent_loc_tot], [fans-of-the-emitters@work-rooms.W_vent_loc_tot])'))
    year['checks'] += [{'name': f'fans in the emitters, kWh, {g}', 'rule': 'kWh', 'of': [f'fans-of-the-emitters@{g}.W_vent_loc_tot']} for g in fans]


def air_that_warms_and_cools(plan, year, things, group, area):
    """The group has indoor units for warm and cold air, which also dry it."""
    things[group]['words'] = ['emitters-without-pipes', 'season-with-cooling']
    del things[group]['runs']['water-balance-of-a-group']
    things[group]['runs'] |= {k: 'all' for k in ('equivalent-cooling-emitter-of-a-group', 'cooling-coils-of-the-emitters', 'water-balance-with-drying', 'cooling-need-with-drying', 'cooling-pipes-between-groups')}
    order = year['order']
    order['instead'][f'water-balance-of-a-group@{group}'] = [f'{c}@{group}' for c in ('cooling-coils-of-the-emitters', 'water-balance-with-drying', 'cooling-need-with-drying')]
    order['once'].append(f'equivalent-cooling-emitter-of-a-group@{group}')
    order['hour'].insert(order['hour'].index(f'demand-of-a-group-on-the-generators@{group}'), f'cooling-pipes-between-groups@{group}')
    compact = {'equivalent-cooling-emitter-of-a-group': dict(Rat_s_fr=[1], Rat_t_fr=[1], convection=['cold-air'], spatial_source=['class'], class_em=['B'], h_sp=[2.8], delta_vs_own=[0], temporal_source=['default'], full_stop=['yes'], delta_vt_own=[0]),
               'cooling-coils-of-the-emitters': dict(batterie=['constant'], id_type=['fictitious'], id_gest_fr=['constant-departure'], theta_dep_dim_fr=[7], theta_ret_dim_fr=[12], dtheta_em_dim_fr=[-5], Q_m_recirc=[0]),
               'water-balance-with-drying': dict(Q_m_recirc=[0]),
               'cooling-pipes-between-groups': dict(id_type='air', delta_fonct_ds=[0], q_eff_ds=[0], theta_dep_ds=[0], theta_ret_ds=[0], q_resid_ds=[0], theta_dep_dim_fr=[0], theta_ret_dim_fr=[0], dtheta_em_dim_fr=[-1], A_gr=[area])}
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
        rule(f'{demand}.id_fonction', "all_of('heating', 'cooling')"),
        rule(f'{demand}.Q_sys_gr', f'all_of([heating-and-cooling-need@{group}.Q_sys_ch_em], [cooling-need-with-drying@{group}.Q_sys_fr_tot_em])'),
        rule(f'{demand}.Q_sys_ds_req', f'all_of([pipes-between-groups@{group}.Q_sys_ds_req_ch], [cooling-pipes-between-groups@{group}.Q_sys_ds_req_fr])'),
        rule(f'{demand}.Q_sys_dp', f'all_of([pipes-between-groups@{group}.Q_sys_ch], [cooling-pipes-between-groups@{group}.Q_sys_fr])'),
    ]


def one_machine_for_the_air(plan, year, house, things):
    """The office in two parts, with four equal outdoor units for the indoor units of both. They can cool the meeting rooms, which have larger windows here, and give that heat to the work rooms."""
    partly_cooled(plan, year, house, things)
    groups, generation, pump = ['meeting-rooms', 'work-rooms'], 'rooms-generation-m', 'outdoor-unit'
    house['groups'][1]['house']['i_clim'] = 1
    for w in house['groups'][1]['windows']:
        w['cooled'] = 'yes'
    for w in house['groups'][0]['windows']:
        w['A_b'], w['l_p'] = 76, 38
    # The work rooms leave their radiators.
    gone = ('rooms-generation-w', 'radiators-w')
    for thing in gone:
        del things[thing]
    order = year['order']
    for part in ('once', 'midnight', 'hour'):
        order[part] = [s for s in order[part] if s.partition('@')[2].partition('/')[0] not in gone]
    # One season for the machine, from those of both groups.
    order['midnight'].sort(key=lambda s: not s.startswith('season-of-a-generation@'))
    for thing in things.values():
        if 'with' in thing:
            thing['with'] = [generation if x == gone[0] else x for x in thing['with'] if x != gone[1]]
    plan['data'] = [d for d in plan['data'] if d['at'].partition('/')[0] not in gone]
    plan['given'] = [g for g in plan['given'] if g.get('input') != 'demand-of-a-group-on-the-generators@work-rooms.Q_sys_gr' and gone[0] not in str(g.get('input'))]
    air_that_warms_and_cools(plan, year, things, 'work-rooms', 336)
    change(plan, 'season-of-a-generation', id_desservi_ch=[1, 1], id_desservi_fr=[1, 1], i_clim=[1, 1])
    change(plan, 'cooling-lump-sum', Groupe_is_climatise=[1, 1])
    change(plan, 'energy-use-of-a-zone-or-building', poste=['ch', 'fr', 'ecs', 'ecs'], energie=['elec'] * 4)
    for d in plan['data']:
        if d['at'].startswith(pump) and 'R_dim' in d['values']:
            d['values']['R_dim'] = 4
    # What the two groups ask for. Each has a network of its own here, so their air counts by demand: the option one-each of one-shared-network-or-several.
    of_both = lambda component, name: 'all_of(' + ', '.join(f'[{component}@{g}.{name}]' for g in groups) + ')'
    warm, cold = 'pipes-between-groups', 'cooling-pipes-between-groups'
    plan['given'] = [g for g in plan['given'] if g.get('input') not in ('energy-use-of-a-zone-or-building@building.Q_cef_gen_gr', f'generation-totals@{generation}.id_relance_ch')]
    plan['given'] += [rule(f'season-of-a-generation@{generation}.{x}', of_both('season-of-the-day', x)) for x in ('Aut_ch_pro', 'Aut_fr_pro')]
    plan['given'] += [rule(f'temperature-of-a-generation@{generation}.{x}', of_both(warm, x)) for x in ('i_relance', 'Q_sys_ch', 'A_dess_ch', 'theta_max_ch', 'theta_moy', 'theta_i_aval_eq')]
    plan['given'] += [rule(f'demand-and-temperature-for-cooling@{generation}.{x}', of_both(cold, x)) for x in ('i_relance', 'Q_sys_fr', 'A_dess_fr', 'theta_min_fr', 'delta_fonct', 'theta_moy', 'theta_i_aval_eq')]
    # The machine works for the heating or for the cooling, which decides after both runs.
    both = 'heat-moved-between-rooms'
    things[pump]['runs'][both] = 'all'
    order['hour'].insert(order['hour'].index(f'heat-pump-in-an-hour@{pump}/heating') + 1, f'{both}@{pump}')
    plan['given'] += [
        rule(f'generation-control@{generation}/heating.Q_sys', of_both(warm, 'Q_sys_ch')),
        rule(f'generation-control@{generation}/heating.i_a_refroidi', 0),
        rule(f'generation-control@{generation}/heating.id_encl', 1),
        rule(f'heat-of-several-heaters@{generation}/heating.Q_fou', f'all_of([{both}@{pump}.Q_fou_ch])'),
        rule(f'heat-of-several-heaters@{generation}/heating.Q_cef_50', f'all_of([{both}@{pump}.Q_cef_1_50])'),
        rule(f'generation-totals@{generation}.Q_cef_1_50', f'all_of([{both}@{pump}.Q_cef_1_50])'),
        rule(f'generation-totals@{generation}.Q_cef_2_50', f'all_of([{both}@{pump}.Q_cef_2_50])'),
        rule(f'source-electricity-by-use@{pump}.tau_charge_fr', f'[{both}@{pump}.tau_charge_fr]'),
        # That component refuses a load for the heating in an hour in which cold was asked. Such a machine has one, but no fans of its own at the source here, so it has no effect.
        rule(f'source-electricity-by-use@{pump}.tau_charge_ch', f'0 if [demand-on-a-machine-that-cools@{pump}.i_a_refroidi] == 1 else [{both}@{pump}.tau_charge_ch]'),
        rule(f'generation-totals@{generation}.id_relance_ch', f'[temperature-of-a-generation@{generation}.id_relance_ch]'),
        rule('energy-use-of-a-zone-or-building@building.Q_cef_gen_gr', f'all_of([generation-totals@{generation}.Q_cef_gen_1_50], [generation-totals@{generation}.Q_cef_gen_2_50], '
             '[generation-totals@water-generation-m.Q_cef_gen_3_50], [generation-totals@water-generation-w.Q_cef_gen_3_50])')]
    year['checks'] += [{'name': 'heat of the machine, kWh', 'rule': 'kWh', 'of': [f'{both}@{pump}.Q_fou_ch']}, {'name': 'heat asked of the machine, kWh', 'rule': 'kWh', 'of': [f'generation-control@{generation}/heating.Q_req_tot_sr']}]


def one_machine_and_one_network(plan, year, house, things):
    """The same with one network without water for both groups, as the specification chooses: their air then counts by floor area."""
    one_machine_for_the_air(plan, year, house, things)
    network, groups, generation = 'air-network', ['meeting-rooms', 'work-rooms'], 'rooms-generation-m'
    warm, cold = 'pipes-between-groups', 'cooling-pipes-between-groups'
    things[network] = {'is': 'the refrigerant between the machine and both groups', 'part_of': 'building', 'words': [], 'runs': {warm: 'all', cold: 'all'}}
    hour = year['order']['hour']
    hour[hour.index(f'{warm}@{groups[0]}')] = f'{warm}@{network}'
    hour[hour.index(f'{cold}@{groups[0]}')] = f'{cold}@{network}'
    for component in (warm, cold):
        hour.remove(f'{component}@{groups[1]}')
        for g in groups:
            del things[g]['runs'][component]
        values = {k: v for d in plan['data'] if d['component'] == component and d['at'] == groups[0] for k, v in d['values'].items()}
        plan['data'] = [d for d in plan['data'] if d['component'] != component] + [row(network, component, **{k: v * 2 if isinstance(v, list) else v for k, v in values.items()} | {'A_gr': [144, 336]})]
    of_both = lambda text: 'all_of(' + ', '.join(f'[{text.replace("@", "@" + g)}]' for g in groups) + ')'
    # A rule about both networks becomes one about the only one, and what a group asks for goes through it.
    for g in plan['given']:
        if isinstance(g.get('is'), str):
            for component in (warm, cold):
                g['is'] = re.sub(rf'(?<=[\[]){component}@(?:meeting|work)-rooms\.', f'{component}@{network}.', g['is'])
            if str(g.get('input')).startswith(('temperature-of-a-generation@', 'demand-and-temperature-for-cooling@', f'generation-control@{generation}/heating.Q_sys')):
                g['is'] = re.sub(r'all_of\((\[[^]]*\]), \1\)', r'all_of(\1)', g['is'])
    plan['given'] += [rule(f'{warm}@{network}.{x}', of_both(y)) for x, y in {
        'i_relance_ds': 'restart-of-heating@.i_relance', 'Q_sys_ch_ds': 'heating-and-cooling-need@.Q_sys_ch_em', 'Rat_eff_ch_ds': 'equivalent-emitter-of-a-group@.Rat_eff_ch', 'theta_i_mean': 'group-heat-balance@/real-power.theta_i_mean'}.items()]
    plan['given'] += [rule(f'{cold}@{network}.{x}', of_both(y)) for x, y in {
        'i_relance_ds': 'restart-of-heating@.i_relance', 'Q_sys_fr_ds': 'cooling-need-with-drying@.Q_sys_fr_tot_em', 'Rat_eff_fr_ds': 'equivalent-cooling-emitter-of-a-group@.Rat_eff_fr', 'theta_i_mean': 'group-heat-balance@/real-power.theta_i_mean'}.items()]


def the_machine(plan, year, things):
    """The split unit of the home of the specification, in place of the radiators of the meeting rooms. Its powers are those of its tables."""
    group, generation, pump = 'meeting-rooms', 'rooms-generation-m', 'outdoor-unit'
    split = yaml.safe_load((SPEC / 'year' / 'buildings' / f'{SPLIT}.yaml').read_text())
    of_split = yaml.safe_load((SPEC / 'buildings' / f'{SPLIT}.yaml').read_text())['things']
    del things['radiators-m']
    things[pump] = of_split[pump] | {'part_of': generation}
    things[generation] = of_split['air-generation'] | {'part_of': 'building'}
    air_that_warms_and_cools(plan, year, things, group, 144)
    order = year['order']
    order['once'] += [f'heat-pump-performance-table@{pump}/heating', f'cooling-machine-performance-table@{pump}', f'heat-pump-part-load-data@{pump}/heating', f'heat-pump-part-load-data@{pump}/cooling']
    hour = [s for s in order['hour'] if not (s.partition('@')[2].startswith((generation, 'radiators-m')))]
    at = next(i for i, s in enumerate(hour) if s.startswith('generation-control@'))
    theirs = [s for s in split['calculations']['Th-C']['order']['hour'] if s.partition('@')[2].partition('/')[0] in ('air-generation', pump)]
    order['hour'] = hour[:at] + [s.replace('@air-generation', f'@{generation}') for s in theirs] + hour[at:]
    gone = ('radiators-m', generation)
    plan['data'] = [d for d in plan['data'] if not d['at'].startswith(gone)]
    for d in split['data']:
        thing, _, run = d['at'].partition('/')
        if thing in ('air-generation', pump) and 'Th-C' in d.get('in', ['Th-C']):
            plan['data'].append(copy.deepcopy(d) | {'at': (generation if thing == 'air-generation' else thing) + (f'/{run}' if run else '')})
    plan['given'] += [
        rule('demand-of-a-group-on-the-generators@work-rooms.Q_sys_gr', 'all_of([heating-and-cooling-need@work-rooms.Q_sys_ch_em])'),
        rule(f'heat-pump-air-source@{pump}.T_air_extrait', 0),
        {'all_0': f'heat-pump-in-an-hour@{pump}/cooling', 'if': f'[demand-on-a-machine-that-cools@{pump}.appel] == 0'},
        rule(f'generation-totals@{generation}.id_relance_ch', f'0 if [restart-of-heating@{group}.theta_iich_relance] == 0 else [temperature-of-a-generation@{generation}.id_relance_ch]'),
    ]


def on_a_heat_network(plan, year, house, things):
    """The block of flats of the specification with two substations of a heat network in place of its boiler. They warm the rooms and the tank."""
    it, heating, water = 'boiler', 'district-network-substation@boiler/heating', 'district-network-substation@boiler/hot-water'
    things[it]['runs'] = {k: v for k, v in things[it]['runs'].items() if k in ('exchanger-of-a-tank-heater', 'tank-temperature-at-the-exchanger')} | {'district-network-substation': ['heating', 'hot-water']}
    things['gas']['is'] = 'the heat of the network that the generation uses, to be shared'
    order = year['order']
    order['once'].remove(f'boiler-performance@{it}')
    order['end'] = [s for s in order['end'] if not s.startswith('yearly-')]
    at = order['hour'].index(f'combustion-boiler@{it}')
    order['hour'][at:at + 1] = [water, heating]
    gone = ('combustion-boiler@', 'yearly-')
    plan['given'] = [g for g in plan['given'] if not str(g.get('input', '')).startswith(gone)]
    year['checks'] = [c for c in year['checks'] if 'combustion-boiler' not in str(c)]
    plan['data'] = [d for d in plan['data'] if not d['component'].startswith(('combustion-boiler', 'boiler-performance', 'yearly-'))]
    season = '[season-of-a-generation@generation.Aut_ch]'
    plan['data'] += [row(f'{it}/{use}', 'district-network-substation', id_fonction=use) for use in ('heating', 'hot-water')]
    plan['data'].append(row(it, 'district-network-substation', type_reseau='low-temperature-water', isolation_secondaire='2', P_Ess=8, R_dim=2))
    change(plan, 'exchanger-of-a-tank-heater', P_max=16000)
    plan['given'] += [
        rule(f'{water}.Q_req', '[exchanger-of-a-tank-heater@boiler/base.Q_req]'), rule(f'{water}.R_puis_dispo', 1), rule(f'{water}.id_ECS_seule', f'1 - {season}'),
        rule(f'{water}.theta_aval', '[exchanger-of-a-tank-heater@boiler/base.theta_aval]'),
        rule(f'{heating}.Q_req', '[generation-control@generation/heating.Q_req]'), rule(f'{heating}.R_puis_dispo', f'1 - [{water}.R_fonctecs]'), rule(f'{heating}.id_ECS_seule', 0),
        rule(f'{heating}.theta_aval', '[temperature-of-a-generation@generation.theta_aval_ch]'),
        rule('heat-of-several-heaters@generation/heating.Q_cef_50', f'all_of([{heating}.W_aux_pro])'), rule('tank-totals@tank.W_aux_pro', f'[{water}.W_aux_pro]'), rule('tank-totals@tank.phi_vc_base', f'[{water}.phi_vc]'),
        # Outside the season, in a restart and beside hot water for the whole hour the heating has no run.
        {'all_0': heating, 'if': f'{season} == 0 or [heat-of-several-heaters@generation/heating.hors_compte][0] == 1 or [{water}.R_fonctecs] == 1'},
    ]
    change(plan, 'energy-use-of-a-zone-or-building', energie=['elec'] * 4 + ['reseau'] * 4)
    for one in plan['data']:
        if one['component'] == 'cep-of-a-building':
            one['values'] |= {'RatENR_rdch': 0.4, 'energie': [{'gaz': 'reseau'}.get(e, e) for e in one['values']['energie']]}
    for g in plan['given']:
        if g.get('input') == 'cep-of-a-building@building.Q_imp':
            g['is'] = g['is'].replace('_gaz', '_reseau')
    year['checks'].append({'name': 'heat of the network, kWh', 'rule': 'kWh', 'of': [f'{heating}.Q_cons', f'{water}.Q_cons']})


def on_wood(plan, year, house, things):
    """The block of flats of the specification with a pellet boiler that loads itself in place of its gas boiler. Its values are the defaults."""
    change(plan, 'boiler-performance', type_combustible='pellets', statut_R_pn='default', statut_R_pint='default')
    change(plan, 'combustion-boiler', type_chaudiere='wood')
    for one in plan['data']:
        for key, value in one['values'].items():
            if key == 'energie':
                one['values'][key] = [{'gaz': 'bois'}.get(e, e) for e in value]
    for g in plan['given']:
        if g.get('input') == 'cep-of-a-building@building.Q_imp':
            g['is'] = g['is'].replace('_gaz', '_bois')
    year['checks'] = [c for c in year['checks'] if '_gaz' not in str(c)]


def office_with_treated_air(plan, year, house, things):
    """The office of the specification, whose unit warms the fresh air to 18 °C and keeps frost out of its exchanger, with water of an electric boiler outdoors. The radiators stay."""
    pipes, coils, boiler = 'coil-pipes', 'coils-generation', 'coils-boiler'
    things[pipes] = {'is': 'the pipes to both coils', 'part_of': coils, 'with': ['group', 'unit'], 'words': ['air-unit-pipes-that-heat'],
                     'runs': {'pipes-to-an-air-handling-unit': 'all', 'temperatures-of-the-heating-pipes': 'all', 'losses-of-the-pipes-to-an-air-handling-unit': 'all', 'pipes-inside-or-outside': ['shared-heating']}}
    things[coils] = copy.deepcopy(things['rooms-generation']) | {'is': 'the generation for the coils', 'with': [pipes]}
    things[boiler] = copy.deepcopy(things['radiators']) | {'is': 'the electric boiler', 'part_of': coils, 'with': []}
    things['unit']['runs']['winter-treatment-of-an-air-unit'] = 'all'
    things['unit']['with'] += [pipes, coils]
    order = year['order']
    order['once'].append(f'pipes-inside-or-outside@{pipes}/shared-heating')
    order['midnight'].insert(1, f'season-of-a-generation@{coils}')
    air = order['instead']['extract-ventilation-of-a-dwelling']
    air.insert(air.index('supply-ducts-of-an-air-unit@unit/neutral'), 'winter-treatment-of-an-air-unit@unit')
    hour = order['hour']
    chain = [s.replace('rooms-generation', coils).replace('radiators', boiler) for s in hour if 'rooms-generation' in s or 'radiators' in s]
    hour[:0] = [f'{one}@{pipes}' for one in ('pipes-to-an-air-handling-unit', 'temperatures-of-the-heating-pipes', 'losses-of-the-pipes-to-an-air-handling-unit')]
    at = hour.index('generation-totals@rooms-generation') + 1
    hour[at:at] = chain
    copies = [copy.deepcopy(d) | {'at': {'rooms-generation': coils, 'radiators': boiler}[d['at']]} for d in plan['data'] if d['at'] in ('rooms-generation', 'radiators')]
    plan['data'] += copies
    for d in copies:
        change({'data': [d]}, 'temperature-of-a-generation', id_type='water')
        change({'data': [d]}, 'air-around-the-generation', position='outside')
        change({'data': [d]}, 'joule-generator', P_ngen=9000)
    change(plan, 'exchanger-of-an-air-unit', Is_antigel='1', theta_s_ech_rep_LIM=5)
    change(plan, 'demand-of-a-group-on-the-generators', id_fonction=['heating', 'heating'], Rat_surf_dess=None)
    change(plan, 'pipes-between-groups', delta_fonct_ds=None, q_eff_ds=None, theta_dep_ds=None, theta_ret_ds=None)
    change(plan, 'supply-ducts-of-an-air-unit', W_aux_chaudHR=None)
    change(plan, 'recovered-losses', Rat_surf_dp=None, phi_pertes_vc_dp=None, phi_aux_vc_dp=None, Rat_surf_gen=[1, 1, 1])
    change(plan, 'running-season-of-a-group', id_desservi_ch=[1, 1], id_desservi_fr=[0, 0], id_raccord_reseau=[0, 0], Aut_fr=[0, 0])
    change(plan, 'energy-use-of-a-zone-or-building', poste=['ch', 'ch', 'ecs'], energie=['elec'] * 3, W_aux_dCTA=None)
    kinds = dict(theta_dep_dim=50, theta_ret_dim=40, dtheta_em_dim=10)
    plan['data'] += [
        row('unit', 'winter-treatment-of-an-air-unit', Is_prechaud='1', T_ex_prechaud=15, T_cons_prechaud=18, type_hiver='none', omega_cons=0, i_rafnoc_active=0),
        row(pipes, 'pipes-to-an-air-handling-unit', type_ventilation='balanced', id_type='water', id_prechaud='1', id_antigel='1', id_chaudHR='0', id_prefroid='0', Q_chaud_rec=0, Q_prefroid=0, Q_froid_rec=0,
            q_souffle_max=[1100], A_gr=[480], id_gest='constant-departure', **kinds),
        row(pipes, 'temperatures-of-the-heating-pipes', id_debit_ch='variable', id_gest_ch='constant-departure', id_circ_ch='constant-pressure', theta_dep_dim_ch=50, theta_ret_dim_ch=40, dtheta_em_dim_ch=10, q_nom_ch=0.8, q_resid=0.05,
            theta_dep_ch_min=20, theta_ext_lim_ch=15, id_fonction_dp='heating', id_type_dp='collective'),
        row(pipes, 'losses-of-the-pipes-to-an-air-handling-unit', id_type='water', U_moyen_vc=0.2, U_moyen_hvc=0.2, P_aux=30, b_therm=1),
        row(f'{pipes}/shared-heating', 'pipes-inside-or-outside', place=['heated-room', 'unheated-or-outdoors'], landing=['heated', 'heated'], R_1=[0, 0], R_paroi=[0, 0], L=[20, 10]),
    ]
    year['checks'] += [{'name': 'heat of the coils, kWh', 'rule': 'kWh', 'of': [f'pipes-to-an-air-handling-unit@{pipes}.Q_sys_ch']}, {'name': 'heat against frost, kWh', 'rule': 'kWh', 'of': ['exchanger-of-an-air-unit@unit/neutral.Q_ag']},
                       {'name': 'heat given to the coils, kWh', 'rule': 'kWh', 'of': [f'joule-generator@{boiler}/heating.Q_fou']}]
    plan['given'] += [
        rule('energy-use-of-a-zone-or-building@building.Q_cef_gen_gr', f'all_of([generation-totals@rooms-generation.Q_cef_gen_1_50], [generation-totals@{coils}.Q_cef_gen_1_50], [generation-totals@water-generation.Q_cef_gen_3_50])'),
    ]
    group, own = 'demand-of-a-group-on-the-generators@group', 'pipes-between-groups@group'
    plan['given'] += [
        rule(f'{group}.Q_sys_gr', f'all_of([heating-and-cooling-need@group.Q_sys_ch_em], [pipes-to-an-air-handling-unit@{pipes}.Q_sys_gr])'),
        rule(f'{group}.Q_sys_ds_req', f'all_of([{own}.Q_sys_ds_req_ch], [pipes-to-an-air-handling-unit@{pipes}.Q_sys_ch])'),
        rule(f'{group}.Q_sys_dp', f'all_of([{own}.Q_sys_ch], [losses-of-the-pipes-to-an-air-handling-unit@{pipes}.Q_sys_ch])'),
        rule(f'{group}.Rat_surf_dess', f'all_of(1, [pipes-to-an-air-handling-unit@{pipes}.Rat_surf])'),
        rule('recovered-losses@group.phi_vc_tot', f'all_of([generation-totals@rooms-generation.phi_vc_tot], [generation-totals@{coils}.phi_vc_tot], [generation-totals@water-generation.phi_vc_tot])'),
        rule(f'pipes-to-an-air-handling-unit@{pipes}.i_relance_gr', '[restart-of-heating@group.i_relance]'),
        *(rule(f'{own}.{k}', 'all_of(0)') for k in ('delta_fonct_ds', 'q_eff_ds', 'theta_dep_ds', 'theta_ret_ds')),
    ]
    plan['given'] = [g for i, g in enumerate(plan['given']) if g.get('input') != 'energy-use-of-a-zone-or-building@building.Q_cef_gen_gr' or 'coils-generation' in g['is']]


def with_a_second_unit(plan, year, house, things):
    """The office whose air units heat and cool, with a second unit for the meeting rooms: one of type 2, which mixes its air, warms it below 12 °C outdoors and cools it above 20 °C, with water of the same boiler and the same machine."""
    group, unit, rooms = 'meeting-rooms', 'second-unit', 'second-terminals'
    old = {'meeting-unit': unit, 'warm-pipes-meeting': 'warm-pipes-second', 'cold-pipes-meeting': 'cold-pipes-second'}
    warm, cold = old['warm-pipes-meeting'], old['cold-pipes-meeting']
    flows, extra, pipes = 'air-handling-unit-flows', 'ducts-for-extra-ventilation', 'pipes-to-an-air-handling-unit'

    def new(text):
        for a, b in old.items():
            text = text.replace(a, b)
        return text.replace(f'{group}/', f'{rooms}/')
    active = ('active-', 'results-')
    for a, b in old.items():
        things[b] = copy.deepcopy(things[a])
        things[b]['with'] = [rooms if x == group and a == 'meeting-unit' else old.get(x, x) for x in things[b]['with']]
    things[unit]['with'].append(group)
    things[unit]['runs'] = {k: ['neutral'] if k.startswith(('flows', 'fresh', 'fans', 'stale', 'exchanger', 'supply-fan')) else v for k, v in things[unit]['runs'].items() if not k.startswith(active)} | {
        'winter-treatment-of-an-air-unit': 'all', 'precooling-coil-of-an-air-unit': 'all'}
    things[rooms] = {'is': 'the inlets and the outlets of the second unit', 'part_of': group, 'with': [unit], 'words': [], 'runs': {flows: ['extract', 'supply'], extra: ['extract', 'supply']}}
    for thing in (group, 'boiler-room', 'cooler-generation', *(k for k in things if k.startswith(('boiler-room-for', 'cooler-for')))):
        add = [b for a, b in old.items() if a in things[thing]['with']]
        things[thing]['with'] += add
    # Each step of the first unit once more for the second, right behind it.
    order = year['order']
    for part in (order['once'], order['midnight'], order['hour'], order['instead']['extract-ventilation-of-a-dwelling@east']):
        copies = [s for s in part if (any(x in s for x in old) or s.startswith((flows + '@' + group, extra + '@' + group))) and not s.startswith(active) and '/active' not in s]
        for s in copies:
            part.insert(part.index(s) + 1, new(s))
    air = order['instead']['extract-ventilation-of-a-dwelling@east']
    at = air.index(f'supply-ducts-of-an-air-unit@{unit}/neutral')
    air[at:at] = [f'winter-treatment-of-an-air-unit@{unit}', f'precooling-coil-of-an-air-unit@{unit}']
    for d in list(plan['data']):
        if (d['at'].partition('/')[0] in old or d['at'].startswith(group + '/') or (d['at'] == group and d['component'] in (flows, extra))) and not d['component'].startswith(active) and '/active' not in d['at']:
            plan['data'].append(copy.deepcopy(d) | {'at': rooms if d['at'] == group else new(d['at'])})
    own = {'data': [d for d in plan['data'] if d['at'].partition('/')[0] in (unit, rooms, warm, cold)]}
    air_of = lambda d, side: d['at'] == f'{rooms}/{side}'
    change({'data': [d for d in own['data'] if air_of(d, 'extract')]}, flows, q_souffle_CH=[550], q_souffle_ZN_occ=[300])
    change({'data': [d for d in own['data'] if air_of(d, 'supply')]}, flows, q_souffle_CH=[300, 250], q_souffle_ZN_occ=[200, 80])
    change({'data': [d for d in own['data'] if air_of(d, 'extract')]}, extra, q_spec_conv_pointe=[550])
    change({'data': [d for d in own['data'] if air_of(d, 'supply')]}, extra, q_spec_conv_pointe=[300, 250])
    change(own, 'flows-of-an-air-handling-unit', type_centrale='2')
    change(own, 'fans-of-an-air-handling-unit', type_centrale='2', Pvent_rep_CH=190, Pvent_sou_CH=220)
    change(own, 'cooling-season-of-an-air-unit', Is_prefroid='1')
    change(own, 'supply-ducts-of-an-air-unit', q_souffle_max=[550], W_aux_chaudHR=None)
    change(own, pipes, type_ventilation='constant', q_souffle_max=[550], Q_prechaud=None, Q_prefroid=None, Q_chaudHR=None, Q_froid_rec=None, Q_chaud_rec=None)
    plan['data'] += [
        row(unit, 'winter-treatment-of-an-air-unit', Is_prechaud='1', T_ex_prechaud=12, T_cons_prechaud=20, type_hiver='none', omega_cons=0),
        row(unit, 'precooling-coil-of-an-air-unit', T_ex_prefroid=20, T_cons_prefroid=16, theta_dim_fr=9.5, Is_prechaud='1', T_ex_prechaud=12),
        row(warm, pipes, Q_chaud_rec=0, Q_froid_rec=0),
        row(cold, pipes, Q_chaud_rec=0, Q_froid_rec=0),
    ]
    change({'data': [d for d in plan['data'] if d['at'] == group]}, 'demand-of-a-group-on-the-generators', id_fonction=['heating', 'cooling'] * 2)
    # What the group and both generations get from two units instead of one.
    for g in plan['given']:
        to, is_ = str(g.get('input')), g.get('is')
        if to.startswith((f'demand-of-a-group-on-the-generators@{group}', f'recovered-losses@{group}')) and isinstance(is_, str) and pipes in is_:
            g['is'] = is_[:-1] + ', ' + new(is_)[len('all_of('):]
        elif to.startswith(f'air-entering-a-group@{group}.') and isinstance(is_, str):
            last = is_[is_.rindex('['):-1]
            g['is'] = f'{is_[:-1]}, {new(last)})'
        elif to == f'air-entering-a-group@{group}.origin':
            g['is'] = is_ + ['system']
        elif to in ('zone-air-balance@building.q_m_spec_souffle', 'zone-air-balance@building.q_m_spec_repris'):
            g['is'] = f"{is_[:-1]}[0] + {new(is_[is_.rindex('['):-1])}[0])"
        elif to.startswith('demand-shares-of-a-generation@') and to.endswith('Rat_bes_dp_gr'):
            g['is'] = is_[:-1] + (', ' + new(is_[is_.rindex('['):]) if group in to else ', 0)')
    # Each unit has its own terminals in the same rooms.
    for one, place in (('meeting-unit', group), (unit, rooms)):
        for step in dict.fromkeys(order['hour'] + air):
            name, _, at = step.partition('@')
            if at.partition('/')[0] != one:
                continue
            for key, about in yaml.safe_load((SPEC / 'components' / f'{name}.yaml').read_text())['inputs'].items():
                sources = about.get('from', [])
                for head, _, output in (x.partition('.') for x in (sources if isinstance(sources, list) else [sources])):
                    if head == flows:
                        plan['given'].append(rule(f'{step}.{key}', f'all_of([{flows}@{place}/{about["run"]}.{output or key}])'))
    neutral, results = f'supply-ducts-of-an-air-unit@{unit}/neutral', 'results-of-an-air-handling-unit@meeting-unit'
    plan['given'] = [g for g in plan['given'] if not str(g.get('input')).startswith(f'air-for-the-balance-of-water@{group}.')]
    plan['given'] += [rule(f'air-for-the-balance-of-water@{group}.{x}', f'all_of([{a}], [{neutral}.{b}])') for x, a, b in (
        ('q_m_spec_ZN', 'supply-ducts-of-an-air-unit@meeting-unit/neutral.q_m_spec_souffle', 'q_m_spec_souffle'), ('omega_ZN', 'supply-ducts-of-an-air-unit@meeting-unit/neutral.omega_air_souffle', 'omega_air_souffle'),
        ('q_m_spec_souffle', results + '.q_m_spec_souffle', 'q_m_spec_souffle'), ('omega_air_souffle', results + '.omega_air_souffle', 'omega_air_souffle'))]
    year['checks'] += [{'name': 'heat of the second unit, kWh', 'rule': 'kWh', 'of': [f'winter-treatment-of-an-air-unit@{unit}.Q_prechaud']}, {'name': 'cold of the second unit, kWh', 'rule': 'kWh', 'of': [f'precooling-coil-of-an-air-unit@{unit}.Q_prefroid']},
                       {'name': 'hours of the second unit', 'rule': 'hours above 0', 'of': [f'flows-of-an-air-handling-unit@{unit}/neutral.q_m_sou_cond']}]


def with_water_in_its_air(plan, year, house, things):
    """The office whose air units heat and cool. Water cools the stale air of the unit whose flow follows the need, before it meets the fresh air, and above 23 °C the rooms then steer the flow."""
    unit, water = 'sides-unit', 'evaporative-cooler-of-an-air-unit'
    things[unit]['runs'][water] = ['neutral', 'active']
    things[unit]['words'].append('water-in-the-stale-air')
    for part, run in ((year['order']['instead']['extract-ventilation-of-a-dwelling@east'], 'neutral'), (year['order']['hour'], 'active')):
        part.insert(part.index(f'stale-air-of-an-air-unit@{unit}/{run}') + 1, f'{water}@{unit}/{run}')
    own = {'data': [d for d in plan['data'] if d['at'].partition('/')[0] == unit]}
    for one in ('flows-of-an-air-handling-unit', 'fresh-air-of-an-air-handling-unit', 'cooling-season-of-an-air-unit', 'active-flows-of-an-air-handling-unit', 'results-of-an-air-handling-unit'):
        change(own, one, type_ete='indirect')
    change(own, 'flows-of-an-air-handling-unit', theta_i_base=23, delta_i1=1, delta_i2=1.5)
    change(own, 'cooling-season-of-an-air-unit', theta_i_base=23)
    change(own, 'exchanger-of-an-air-unit', Aut_adiab_indirect=None)
    change(own, 'supply-ducts-of-an-air-unit', W_aux_adiab=None)
    change(own, 'results-of-an-air-handling-unit', W_aux_adiab_ZN=None, W_aux_adiab_rec=None)
    year['checks'].append({'name': 'hours with water in the stale air', 'rule': 'hours at 1', 'of': [f'cooling-season-of-an-air-unit@{unit}.Aut_adiab_indirect']})


def on_ground_water(plan, year, house, things):
    """The heat pump of the specification that heats, cools and warms a tank, on ground water behind an exchanger in place of outdoor air. Its tables are linear."""
    source = ['ground-temperature-of-the-month', 'heat-pump-ground-water-exchanger', 'heat-pump-water-source']
    things['pump']['runs'] = {k: v for k, v in things['pump']['runs'].items() if not k.startswith('heat-pump-air-source')} | dict.fromkeys([*source, 'heat-pump-source-pumps'], 'all')
    tables = ('heat-pump-performance-table', 'cooling-machine-performance-table')
    for thing in ('heating-data', 'cooling-data', 'hot-water-data'):
        plan['things'][thing]['runs'] = {k: v for k, v in plan['things'][thing]['runs'].items() if k not in tables}
    order = plan['order']
    order['once'] = [s for s in order['once'] if not s.startswith(tables)]
    order['hour'] = [t for s in order['hour'] for t in ([f'{c}@pump' for c in source] if s == 'heat-pump-air-source@pump' else ['heat-pump-source-pumps@pump'] if s == 'heat-pump-air-source-fans@pump' else [s])]
    plan['given'] = [g for g in plan['given'] if 'performance-table' not in str(g)]
    plan['data'] = [d for d in plan['data'] if d['component'] not in (*tables, 'heat-pump-air-source', 'heat-pump-air-source-fans')]
    control = {'id_gest_captage': 'on-demand', 'id_gest_pompe_captage_cont_var': 'variable-speed'}
    plan['data'] += [
        row('pump', 'ground-temperature-of-the-month', id_mois_mini=2, theta_min_source=8, theta_max_source=14),
        row('pump', 'heat-pump-ground-water-exchanger', Qv_nappe_nom=1.2, Qv_inter_nom=1.3, rho_inter=1010, C_pe_inter=3900, UA=1800, type_echangeur='counter-current', **control),
        row('pump', 'heat-pump-water-source', source='ground-water-with-exchanger', R_b=0, L=1, delta_theta_Evap_CH=4, delta_theta_Cond_FR=5),
        row('pump', 'heat-pump-source-pumps', source='ground-water-with-exchanger', P_pompes_captage=90, P_pompes_inter=60, P_ngen=[6900], **control),
        row('heating-data', 'heat-pump-part-load-data', Pabs_pivot_usage=1.5, Pabs_pivot_ch=1.5),
        row('cooling-data', 'heat-pump-part-load-data', Pabs_pivot_usage=1.3, Pabs_pivot_ch=1.5),
    ]
    # Each COP and power at the pivot, and what a kelvin more at the source and in the rooms or the tank changes.
    for run, amont, pivot, (cop, more, less), (power, by_source, by_use) in (
            ('heating', [3.5, 8.5, 13.5, 18.5], (8.5, 32.5), (4.7, 0.02, -0.015), (1.5, 0, 0.01)), ('hot-water', [3.5, 8.5, 13.5, 18.5], (8.5, 45), (3.2, 0.02, -0.012), (1.6, 0, 0.008)),
            ('cooling', [7.5, 12.5, 17.5, 22.5], (12.5, 9.5), (5.5, -0.02, 0.02), (1.3, 0.015, 0))):
        at = next(d['values'] for d in plan['data'] if d['at'] == f'pump/{run}' and d['component'] == 'heat-pump-at-full-load')
        aval = at['Val_theta_aval']
        at |= {'N_amont': 4} | {f'Val_theta_amont_{k + 1}': (amont + [0, 0])[k] for k in range(6)}
        at |= {f'COP_util_{k + 1}': [cop * (1 + more * (amont[k] - pivot[0])) * (1 + less * (a - pivot[1])) if k < 4 else 0 for a in aval] for k in range(6)}
        at |= {f'Pabs_util_{k + 1}': [power * (1 + by_source * (amont[k] - pivot[0])) * (1 + by_use * (a - pivot[1])) if k < 4 else 0 for a in aval] for k in range(6)}
    plan['given'].append(rule('heat-pump-ground-water-exchanger@pump.premier_pas', '"yes" if ' + ' or '.join(
        f'[season-of-a-generation@generation.{k}] > before("season-of-a-generation@generation", "{k}")' for k in ('Aut_ch', 'Aut_fr')) + ' else "no"'))


# The buildings, and those that do not begin with the office.
BASES = {'flats-on-wood': BLOCK, 'office-with-water-in-its-air': 'office-heated-and-cooled-by-its-air-units', 'office-with-a-second-air-unit': 'office-heated-and-cooled-by-its-air-units', 'flats-on-a-heat-network': BLOCK, 'reversible-heat-pump-on-ground-water': 'reversible-heat-pump-with-a-tank',
         'two-kinds-of-water-heater': SPLIT, 'one-machine-for-air-and-water': SPLIT, 'warm-floor-and-electric-heaters': FLOOR}
BUILDINGS = {'flats-on-wood': on_wood, 'reversible-heat-pump-on-ground-water': on_ground_water, 'office-with-treated-air': office_with_treated_air, 'flats-on-a-heat-network': on_a_heat_network, 'school': school_with_a_lift, 'canteen': canteen_in_the_year, 'sports-hall': sports_hall_in_the_year, 'partly-cooled-office': partly_cooled, 'office-with-fans-in-its-emitters': with_fans_in_its_emitters, 'office-with-one-machine-for-its-air': one_machine_for_the_air, 'office-with-one-machine-and-one-network': one_machine_and_one_network, 'office-with-a-second-air-unit': with_a_second_unit,
             'office-with-water-in-its-air': with_water_in_its_air, 'office-with-venetian-blinds': venetian_blinds, 'two-kinds-of-water-heater': two_kinds_of_water_heater, 'one-machine-for-air-and-water': one_machine_for_air_and_water, 'warm-floor-and-electric-heaters': warm_floor_and_electric_heaters}


def a_restaurant(plan, year, house, things):
    """Two meals on six days (use 16), whose hot water pipes fill three times an hour (Table 279)."""
    house['house'] |= {'Usage_number': '16', 'Pocc': 0.9, 'h_zone': 3.2, 'V': 1500}
    rooms(plan, ['restaurant', 0.66, 0.8, 9, 0.2, '4', '4', '1'], ['kitchen', 0.24, 0.2, 11, 0.1, '1', '2', '2'], ['service-room', 0.1, 0, 5, 0.1, '3', '0', '1'])


def a_hotel(plan, year, house, things):
    """The bedrooms of a hotel with three to five stars (use 9): the lamps that the project gives for them do not count, and hot water pipes fill four times an hour (Table 279)."""
    house['house'] |= {'Usage_number': '9', 'Pocc': 0.8, 'h_zone': 3.2, 'V': 1500, 'expo_BR': 'BR2'}
    rooms(plan, ['bedroom', 0.7, 0.7, 9, 0.2, '4', '4', '1'], ['circulation', 0.2, 0.1, 3, 0.1, '3', '0', '1'], ['toilets', 0.06, 0, 4, 0.1, '3', '0', '1'], ['service-room', 0.04, 0, 5, 0.1, '1', '0', '1'])


BUILDINGS |= {'restaurant': a_restaurant, 'shop': a_shop, 'changing-rooms': changing_rooms, 'health-by-day': health_rooms, 'workshop': a_workshop, 'hotel': a_hotel}


def calculated(there, name, plan, about):
    """The answer of the program of the specification for a building, or nothing if it refuses."""
    data = there / 'year' / 'buildings'
    (data / f'{name}.yaml').write_text(yaml.safe_dump(plan, sort_keys=False))
    (there / 'buildings' / f'{name}.yaml').write_text(yaml.safe_dump(about, sort_keys=False))
    done = subprocess.run([sys.executable, str(there / 'tools' / 'join.py'), name, '--write'], capture_output=True, text=True)
    print(name, done.stdout[-1500:], done.stderr[-2500:], flush=True)
    answer = data / f'{name}.json'
    return json.loads(answer.read_text()) if answer.exists() else None


def main():
    folder = Path(sys.argv[1])
    there = folder / 'spec'
    shutil.copytree(SPEC, there, ignore=shutil.ignore_patterns('JOURNAL.md', '__pycache__', 'vectors'), dirs_exist_ok=True)
    # The first speed of a fan is a word, and the program knows only numbers as first values.
    join = there / 'tools' / 'join.py'
    join.write_text(join.read_text().replace('FIRST = {', "FIRST = {'stopped': lambda join: ['stopped'], ", 1).replace(
        # And no rule can ask for a result of the hour before.
        "eval(self.code, {", "eval(self.code, {'before': lambda step, key: (get.prev.get(tuple(step.split('@'))) or {}).get(key, 0), ", 1))
    data = there / 'year' / 'buildings'
    file = HERE / 'other-energy.json'
    out = json.loads(file.read_text()) if file.exists() else {'about': 'Written by other_energy.py. All values are invented.', 'buildings': {}}
    for name in sys.argv[2:] or BUILDINGS:
        base = BASES.get(name, OFFICE)
        plan = yaml.safe_load((data / f'{base}.yaml').read_text())
        about = yaml.safe_load((there / 'buildings' / f'{base}.yaml').read_text())
        if 'calculations' not in plan:
            # A home of the specification, with other equipment.
            for part in ('has_none', 'left_out', 'expected'):
                about[part] = []
            plan['building'] = name
            BUILDINGS[name](plan, plan, {}, about['things'])
            if found := calculated(there, name, plan, about):
                out['buildings'][name] = {'year': found['year'], 'checks': found['checks']}
            continue
        # A home of the specification without a file of its own has the rooms of the known house.
        known = not (data / f'{base}-house.json').exists()
        house = {'house': None} if known else json.loads((data / f'{base}-house.json').read_text())
        year = copy.deepcopy(plan['calculations']['Th-C'])
        year['hours'] = {'at-work': {'after': 200, 'first_with': '[zone-schedules.i_occ_zone] == 1 and [legal-time.jsem] == 2'}}
        # What only this calculation has stands beside the order there, and beside the data here.
        plan['data'] = [one for one in plan['data'] if 'Th-C' in one.get('in', ['Th-C'])] + year.pop('data', [])
        plan['given'] = [one for one in plan.get('given', []) if 'Th-C' in one.get('in', ['Th-C'])] + year.pop('given', [])
        plan |= {'building': name, 'calculations': {'Th-C': year}} | ({} if known else {'house': f'{name}-house.json'})
        for part in ('has_none', 'left_out', 'expected'):      # what they say is about the first building
            about[part] = []
        BUILDINGS[name](plan, year, house, about['things'])
        times_of(name, plan, data)
        groups = [g['name'] for g in house.get('groups', [])]
        year['checks'] += [{'name': ', '.join(['hours in which heating may run', *g]), 'rule': 'hours at 1', 'of': [f'running-season-of-a-group@{"".join(g) or "building"}.Aut_ch_eff']} for g in ([[g] for g in groups] or [[]])]
        if groups:
            year['checks'].append({'name': 'hours in which cooling may run', 'rule': 'hours at 1', 'of': [f'running-season-of-a-group@{groups[0]}.Aut_fr_eff']})
        plan['given'] = [g for g in plan['given'] if g.get('input') != 'cooling-lump-sum@building.DH'] + [rule('cooling-lump-sum@building.DH', f'all_of({", ".join([str(DH)] * len(house.get("groups", [0])))})')]
        (data / f'{name}-house.json').write_text(json.dumps(house))
        found = calculated(there, name, plan, about)
        if not found:
            continue
        found = found['calculations']['Th-C']
        out['buildings'][name] = {'house': house, 'year': found['year'], 'checks': found['checks']} if 'groups' in house else {'house': {'house': house['house']}, 'year': found['year'], 'checks': found['checks']}
    file.write_text(json.dumps(out, indent=1) + '\n')


if __name__ == '__main__':
    main()
