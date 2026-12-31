"""Homes with more equipment than one kind for each use, for other_summers.py and other_energy.py: each function changes a building of the specification, for either calculation. All values are invented."""
import copy
import re
from pathlib import Path

import yaml

SPEC = Path(__file__).resolve().parents[3] / 'spec'
SPLIT = 'home-with-split-units-and-a-water-heater-on-stale-air'
TANKED = 'reversible-heat-pump-with-a-tank'
FLOOR = 'house-with-floor-heating-and-radiators'


def change_at(plan, thing, component, **values):
    """Other values for the inputs of a component of one thing."""
    for one in plan['data']:
        if one['component'] == component and one['at'].partition('/')[0] == thing:
            one['values'] |= {k: v for k, v in values.items() if k in one['values']}


def two_kinds_of_water_heater(plan, year, house, things):
    """The home with split units, with six small dwellings. One water heater on the stale air makes the hot water of two of them, which have 40 % of the floor. Three smaller ones of another kind, on the same air, make that of the other four."""
    kind = ('water-generation', 'tank', 'water-heater')
    second = lambda text: re.sub(rf'@({"|".join(kind)})\b', r'@\1-2', text)
    for thing in kind:
        above = things[thing]['part_of']
        things[f'{thing}-2'] = copy.deepcopy(things[thing]) | {'part_of': f'{above}-2' if above in kind else above}
    things['group']['with'].append('water-generation-2')
    for part, steps in year['order'].items():
        if part not in ('without', 'instead'):
            theirs = [second(s) for s in steps if second(s) != s]
            at = max((n for n, s in enumerate(steps) if second(s) != s), default=-1) + 1
            # Those that add up all generations stay behind them.
            year['order'][part] = steps[:at] + theirs + steps[at:]
    year['without'] = [x for one in year.get('without', []) for x in dict.fromkeys((one, second(one)))]
    plan['data'] += [copy.deepcopy(d) | {'at': second('@' + d['at'])[1:]} for d in plan['data'] if second('@' + d['at']) != '@' + d['at']]
    change_at(plan, 'water-heater-2', 'heat-pump-water-heater-data', V_tot_IdCET=100, UA_S_IdCET=1.1, Val_COP_pivot=3.0, Val_Pabs_pivot=0.25)
    change_at(plan, 'water-heater-2', 'heat-pump-air-source-fans', P_ngen=[750])
    # Its three equal machines share the air (Eq. 1453), and the other machine has all of it (the reading air-for-several-uses).
    change_at(plan, 'water-heater-2', 'heat-pump-extract-air-limit', R_dim=3, T_air_lim=7)
    for component in ('tank-draw', 'tank-totals'):
        change_at(plan, 'tank-2', component, Nb_assembl=3)
    homes = lambda **values: {'at': 'group', 'source': 'invented', 'values': values}
    plan['data'] += [
        homes(Usage_zone='house', part_melangeur=[1, 1], part_mitigeur=[0, 0], part_temporisateur=[0, 0], App_ecs=['standard-bath', 'showers']) | {'component': 'hot-water-taps'},
        homes(Usage_zone='house', Rat_eme=[0.4, 0.6], Nb_lgt_e=[2, 4]) | {'component': 'hot-water-needs'},
        homes(b_therm=[1, 1], theta_2nd_e=[53, 53], D_int_2nd_e=[0.014, 0.012], delta_lvc=[0, 1], L_vc_saisie=[0, 2], L_hvc_2nd_e=[0, 0], nb_dist_2nd_e=[2, 4]) | {'component': 'hot-water-pipes-of-a-group'},
    ]
    change_at(plan, 'group', 'recovered-losses', Rat_surf_gen=[1] * 4)
    change_at(plan, 'building', 'energy-use-of-a-zone-or-building', poste=['ch', 'ch', 'fr', 'ecs', 'ecs'], energie=['elec'] * 5)
    given = plan['given']
    for g in copy.deepcopy(given):
        text = second(repr(g))
        if text != repr(g) and not str(g.get('input')).startswith('energy-use'):
            given.append(eval(text))
    for g in given:
        if str(g.get('input')).startswith('energy-use') and 'water-generation' in g['is']:
            g['is'] = g['is'][:-1] + ', [generation-totals@water-generation-2.Q_cef_gen_3_50])'
    for n, thing in enumerate(('water-generation', 'water-generation-2')):
        given.append({'input': f'generation-control@{thing}/hot-water.Q_sys', 'is': f'all_of([hot-water-pipes-of-a-group@group.Q_w_2nd_e][{n}])'})
    year['checks'] += [c | {'name': c['name'] + ', the second kind', 'of': [second(one) for one in c['of']]} for c in copy.deepcopy(year['checks']) if second(str(c)) != str(c)]


def one_machine_for_air_and_water(plan, year, house, things):
    """The home with split units, whose outdoor unit also warms the tank, as the heat pump of the reversible one does. The electric heaters of the hall and the bathroom stay a generation of their own."""
    kind = 'Th-D' if year['home'].startswith('dh') else 'Th-C'
    known = yaml.safe_load((SPEC / 'year' / 'buildings' / f'{TANKED}.yaml').read_text())
    theirs = yaml.safe_load((SPEC / 'buildings' / f'{TANKED}.yaml').read_text())['things']
    names = {'generation': 'air-generation', 'pump': 'outdoor-unit', 'water-generation': 'air-generation', 'water-heater': 'outdoor-unit', 'heating-data': 'outdoor-unit/heating', 'hot-water-data': 'outdoor-unit/hot-water'}
    def renamed(x):
        text = re.sub(rf"(?<=@)({'|'.join(names)})(?=[/'.\\]|$)", lambda m: names[m[1]], repr(x))
        return eval(text)
    # The things: one generation for the air and the tank, and one machine.
    for thing in ('water-generation', 'water-heater'):
        del things[thing]
    things['group']['with'].remove('water-generation')
    for thing, model in (('air-generation', 'generation'), ('outdoor-unit', 'pump'), ('tank', 'tank')):
        for key in ('words', 'words_for'):
            if key in theirs[model]:
                things[thing][key] = theirs[model][key]
    things['tank'] |= {'part_of': 'air-generation'}
    things['outdoor-unit'] |= {'part_of': 'tank'}
    things['air-generation']['runs'] |= {'generation-control': 'all'}
    things['outdoor-unit']['runs'] |= {k: v for k, v in theirs['pump']['runs'].items() if k != 'heat-pump-part-load-data'} | {'heat-pump-performance-table': ['heating', 'hot-water']}

    # The order: hot water first, then cold, then heat, the last with what the reversible machine has more.
    order = year['order']
    gone = ('heat-pump-water-heater-data@', 'heat-pump-extract-air-limit@', 'heat-pump-part-load-data@outdoor-unit/hot-water')
    for part, steps in order.items():
        if part == 'without':
            continue
        kept = []
        for step in (renamed(s) for s in steps):
            once = not step.startswith(('heat-pump-at-full-load@outdoor-unit/hot-water', 'tank-', 'heat-of-several-heaters'))
            if not step.startswith(gone) and not (once and step in kept):
                kept.append(step.replace('heat-pump-in-an-hour@outdoor-unit/hot-water', 'heat-pump-hot-water-before-heating@outdoor-unit/hot-water'))
        order[part] = kept
    hour = order['hour']
    at = hour.index('heat-pump-at-full-load@outdoor-unit/heating')
    hour[at:at] = ['heat-of-several-heaters@air-generation/heating', 'demand-on-one-of-several-heaters@outdoor-unit/heating']
    # Its electricity adds up behind all of them.
    for step in ('source-electricity-by-use@outdoor-unit', 'heat-pump-air-source-fans@outdoor-unit', 'generation-totals@air-generation'):
        assert hour.index(step) > hour.index('heat-pump-in-an-hour@outdoor-unit/heating')

    # What is known of the tank and of its heater comes from the reversible machine, and the rest stays.
    own = [d for d in plan['data'] if d['at'].partition('/')[0] not in ('water-generation', 'water-heater', 'tank') and not (d['at'] == 'air-generation' and d['component'] in ('generation-totals', 'heat-of-several-heaters', 'season-of-a-generation'))
           and not (d['at'] == 'outdoor-unit' and d['component'] in ('source-electricity-by-use', 'demand-on-a-machine-that-cools'))]
    for d in own:
        if d['component'] == 'heat-pump-in-an-hour' and d['at'].startswith('outdoor-unit'):
            d['values'].pop('R_puis_dispo', None)
        if d['component'] == 'generation-control' and d['at'] == 'air-generation':
            d['at'] = 'air-generation/heating'
        if d['component'] == 'recovered-losses' and 'Rat_surf_gen' in d['values']:
            d['values']['Rat_surf_gen'] = [1, 1]
    taken = lambda d: (d['at'].partition('/')[0] in ('tank', 'hot-water-data') or d['at'] in ('pump/base', 'pump/hot-water', 'generation/hot-water') or d['at'] == 'pump/heating' and d['component'] == 'demand-on-one-of-several-heaters'
                       or d['at'] == 'pump' and d['component'] in ('source-electricity-by-use', 'demand-on-a-machine-that-cools') or d['at'].startswith('generation') and d['component'] in ('generation-totals', 'heat-of-several-heaters', 'season-of-a-generation'))
    plan['data'] = own + [{k: v for k, v in d.items() if k != 'at'} | {'at': renamed('@' + d['at'])[1:]} for d in copy.deepcopy(known['data']) if taken(d)]

    # The links of the hour, renamed, with those of a heater that is alone in a cascade and rests while it cools.
    given = [renamed(g) for g in plan['given'] if 'heat-pump-water-heater-data' not in str(g)]
    more = [renamed(g) for g in known['given'] if 'first_pass' in g and 'heat-of-several-heaters' in str(g) or g.get('all_0') == 'heat-pump-in-an-hour@pump/heating']
    plan['given'] = given + more
    year['checks'] = [renamed(c) for c in year['checks'] if 'water-heater' not in str(c)] + [
        {'name': 'heat of the outdoor unit for the tank, kWh', 'rule': 'kWh', 'of': ['heat-pump-hot-water-before-heating@outdoor-unit/hot-water.Q_fou']},
        {'name': 'hours of a restart that do not count', 'rule': 'hours at 1', 'of': ['heat-of-several-heaters@air-generation/heating.hors_compte']}]


def warm_floor_and_electric_heaters(plan, year, house, things):
    """The house with a heated floor below and radiators above, whose radiators are electric: a generation of their own beside the heat pump, as in the home with split units."""
    kind = 'Th-D' if year['home'].startswith('dh') else 'Th-C'
    names = {'radiator-generation': 'heater-generation', 'radiators': 'heater', 'radiator-network': 'heater-network'}
    known = yaml.safe_load((SPEC / 'year' / 'buildings' / f'{SPLIT}.yaml').read_text())
    theirs = yaml.safe_load((SPEC / 'buildings' / f'{SPLIT}.yaml').read_text())['things']
    renamed = lambda x: eval(re.sub(rf"({'|'.join(names)})(?=[/'.\]])", lambda m: names[m[1]], repr(x)))
    for old, new in names.items():
        things[new] = renamed(theirs[old])
    del things['radiator-pipes']
    for one in things.values():
        one['with'] = [w for w in one.get('with', []) if w != 'radiator-pipes']
    things['radiators']['with'] = ['heater-network']
    things['shared-pipes']['with'].remove('radiators')
    things['group']['with'] += ['heater-generation', 'heater-network']

    # The order: what the heaters do stands with the same step of the heat pump, and all of it before the generations are added up.
    order = year['order']
    order['hour'] = [s for s in order['hour'] if not s.endswith('@radiator-pipes')]
    for after, new in (('air-around-the-generation@generation', ['air-around-the-generation@heater-generation']), ('pipes-between-groups@shared-pipes', ['pipes-between-groups@heater-network']), ('generation-totals@generation', [
            'generation-control@heater-generation/heating', 'temperature-of-a-generation@heater-generation', 'joule-generator@heater/heating', 'heat-of-several-heaters@heater-generation/heating', 'generation-totals@heater-generation'])):
        at = order['hour'].index(after) + 1
        order['hour'][at:at] = new
    if kind == 'Th-C':
        order['midnight'].insert(0, 'season-of-a-generation@heater-generation')
    else:
        year['without'] = year.get('without', []) + ['season-of-a-generation@heater-generation']

    plan['data'] = [d for d in plan['data'] if d['at'] != 'radiator-pipes']
    plan['data'] += [renamed(d) for d in known['data'] if d['at'].partition('/')[0] in names and kind in d.get('in', [kind])]
    change_at(plan, 'heater', 'joule-generator', P_ngen=3000)
    change_at(plan, 'heater-network', 'pipes-between-groups', A_gr=[108])
    change_at(plan, 'radiators', 'equivalent-emitter-of-a-group', appliance='joule')
    change_at(plan, 'shared-pipes', 'pipes-between-groups', A_gr=[108], q_resid_ds=[0], theta_dep_dim_ch=[35], theta_ret_dim_ch=[30], dtheta_em_dim_ch=[5])
    change_at(plan, 'group', 'recovered-losses', Rat_surf_gen=[1, 1])
    change_at(plan, 'group', 'running-season-of-a-group', id_desservi_ch=[1, 1], id_desservi_fr=[0, 0], id_raccord_reseau=[0, 0], Aut_fr=[0, 0])
    change_at(plan, 'group', 'demand-of-a-group-on-the-generators', id_fonction=['heating', 'heating'], Rat_surf_dess=[1, 1])
    change_at(plan, 'building', 'energy-use-of-a-zone-or-building', poste=['ch', 'ch', 'ecs'], energie=['elec'] * 3)

    # What the heaters take from the group, as in that home, and the lists with one network of water.
    demand, shared = 'demand-of-a-group-on-the-generators@group', 'pipes-between-groups@shared-pipes'
    given = [g for g in plan['given'] if 'radiator-pipes' not in str(g) and not str(g.get('input')).startswith((shared, 'energy-use'))]
    for g in known['calculations'][kind]['given']:
        for key in ([g['input']] if isinstance(g.get('input'), str) else g.get('input', [])):
            if key.partition('@')[2].startswith('radiator-'):
                given.append(renamed({**g, 'input': key}))
    of_need = lambda thing: f'[heating-and-cooling-need@{thing}.Q_sys_ch_em]'
    rules = {
        'temperatures-of-the-heating-pipes@floor-pipes.theta_i_mean': '[group-heat-balance@group/real-power.theta_i_mean]',
        f'{shared}.theta_i_mean': 'all_of([group-heat-balance@group/real-power.theta_i_mean])',
        f'{shared}.Rat_eff_ch_ds': 'all_of([equivalent-emitter-of-a-group@group.Rat_eff_ch][0])',
        f'{shared}.Q_sys_ch_ds': 'all_of([losses-of-the-heating-pipes@floor-pipes.Q_sys_ch_ds])',
        f'{shared}.i_relance_ds': 'all_of([restart-of-heating@group.i_relance])' if kind == 'Th-C' else 'all_of(0)',
        f'{demand}.Q_sys_gr': f'all_of({of_need("floor")}, {of_need("radiators")})',
        f'{demand}.Q_sys_ds_req': f'all_of([{shared}.Q_sys_ds_req_ch], [pipes-between-groups@heater-network.Q_sys_ds_req_ch])',
        f'{demand}.Q_sys_dp': f'all_of([{shared}.Q_sys_ch], [pipes-between-groups@heater-network.Q_sys_ch])',
    }
    if kind == 'Th-C':
        rules['running-season-of-a-group@group.Aut_ch'] = 'all_of([season-of-a-generation@generation.Aut_ch], [season-of-a-generation@heater-generation.Aut_ch])'
        rules['energy-use-of-a-zone-or-building@building.Q_cef_gen_gr'] = 'all_of([generation-totals@generation.Q_cef_gen_1_50], [generation-totals@heater-generation.Q_cef_gen_1_50], [generation-totals@generation.Q_cef_gen_3_50])'
    plan['given'] = given + [{'input': k, 'is': v} for k, v in rules.items()]
    year['checks'] = [c for c in year['checks'] if 'radiator-pipes' not in str(c)] + [{'name': 'heat of the electric heaters, kWh', 'rule': 'kWh', 'of': ['joule-generator@heater/heating.Q_fou']}]


# Factors of a window behind a venetian blind at the heights of the sun 0 to 75°, direct, diffuse and reflected, for Sw1, Sw2, Sw3, Tli or Tld, and Tlid. Then with vertical slats, for Th-D.
FIXED = {'Sw1': ((0.22, 0.14, 0.07, 0.04, 0.03, 0.02), (0.1,) * 6, (0.13,) * 6), 'Sw2': ((0.05, 0.06, 0.07, 0.07, 0.06, 0.06), (0.06,) * 6, (0.055,) * 6), 'Sw3': ((0.01, 0.012, 0.014, 0.014, 0.012, 0.01), (0.01,) * 6, (0.011,) * 6),
         'Tli': ((0.3, 0.2, 0.1, 0.06, 0.04, 0.03), (0.15,) * 6, (0.2,) * 6), 'Tlid': ((0.05, 0.06, 0.06, 0.05, 0.04, 0.03), None, (0.12,) * 6)}
FOLLOWING = {'Sw1': ((0.02, 0.025, 0.03, 0.035, 0.04, 0.045), (0.03, 0.05, 0.07, 0.1, 0.13, 0.16), (0.03, 0.06, 0.09, 0.13, 0.17, 0.2)), 'Sw2': ((0.05, 0.05, 0.055, 0.055, 0.06, 0.06), (0.05, 0.055, 0.06, 0.06, 0.065, 0.065), (0.05, 0.05, 0.055, 0.055, 0.05, 0.05)),
             'Sw3': ((0.01,) * 6, (0.01, 0.01, 0.01, 0.011, 0.012, 0.012), (0.01, 0.01, 0.01, 0.011, 0.011, 0.011)),
             'Tli': ((0.03, 0.035, 0.04, 0.05, 0.06, 0.07), (0.04, 0.07, 0.1, 0.15, 0.2, 0.25), (0.04, 0.08, 0.13, 0.2, 0.26, 0.3)), 'Tlid': ((0.03, 0.035, 0.04, 0.045, 0.05, 0.06), None, (0.03, 0.05, 0.08, 0.12, 0.15, 0.17))}
VERTICAL = {'Sw1': (0.02, 0.03, 0.035), 'Sw2': (0.05, 0.052, 0.054), 'Sw3': (0.01, 0.011, 0.012), 'Tli': (0.03, 0.04, 0.045), 'Tlid': (0.025, None, 0.03)}


def slats(table, end):
    return {f'{"Tld" if way == "Tli" and by != "dir" else way}_ap_{by}_{end}': list(x) if end == 's' else x for way, three in table.items() for by, x in zip(('dir', 'dif', 'ref'), three) if x is not None}


def venetian_blinds(plan, year, house, things=None):
    """The office with venetian blinds. On the south side outdoors, with a control that lowers them by the light, slats that follow the sun. On the west side indoors, with a control by the clock and fixed slats. On the north and east sides
    outdoors, moved by hand."""
    by_light = {'management': 'automatic', 'type_horl': 'twilight', 'slats': 'follow-the-sun', 'Eclim_auto_sv': 20000, 'Vventlim_auto_sv': 7} | slats(FOLLOWING, 's')
    by_clock = {'management': 'automatic', 'type_horl': 'set-times', 'side': 'inside', 'Eclim_auto_sv': 30000, 'Vventlim_auto_sv': 7}
    house['every_window'] |= {'protection': 'venetian-blind', 'type_horl': 'none', 'slats': 'fixed', 'gamma_s': [0, 15, 30, 45, 60, 75], 'Eclim_auto_sv': 0, 'Vventlim_auto_sv': 0,
                              'Hj_debut_1': 8, 'Hj_debut_2': 7, 'Hj_debut_3': 6, 'Hj_fin_1': 17, 'Hj_fin_2': 19, 'Hj_fin_3': 21,
                              # for the ratio of `shutter-automation`, which counts for shutters only
                              'Eclim_auto': 0, 'Toph_1limh_auto': 26, 'Toph_1limb_auto': 24, 'Rprot1_auto_first': 0} | slats(FIXED, 's') | slats(VERTICAL, '90')
    for w, own in zip(house['windows'], (by_light, by_clock)):
        w |= own
    for k in range(len(house['windows'])):
        year['order'].setdefault('instead', {})[f'shutter-closing@w{k}'] = [f'shutter-automation@w{k}', f'venetian-blinds@w{k}']
        # `management` in the house is that of the blinds.
        plan.setdefault('given', []).append({'input': f'window-opening@w{k}.management', 'is': ['manual']})
