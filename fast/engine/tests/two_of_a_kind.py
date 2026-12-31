"""Homes with more equipment than one kind for each use, for other_summers.py and other_energy.py: each function changes a building of the specification, for either calculation. All values are invented."""
import copy
import re

SPLIT = 'home-with-split-units-and-a-water-heater-on-stale-air'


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
