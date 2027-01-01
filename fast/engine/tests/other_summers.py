"""Calculates the summer comfort (Th-D) of buildings that the specification has not, with its own program spec/tools/join.py, which reads the components.
Each has one thing that the block of flats and the office of the specification have not. All values are invented.

    python3 fast/engine/tests/other_summers.py FOLDER [NAME]    # an empty folder for a copy of the specification. Writes tests/other-summers.json
"""
import copy
import json
import shutil
import subprocess
import sys
from pathlib import Path

import yaml

from times_of_uses import airport, beds, health_by_day, hotel, restaurant, shop, workshop
from two_of_a_kind import FLOOR, SPLIT, two_kinds_of_water_heater, venetian_blinds, warm_floor_and_electric_heaters

HERE = Path(__file__).resolve().parent
SPEC = HERE.parents[2] / 'spec'
OFFICE, BLOCK = 'office-with-electric-radiators', 'block-of-flats-with-a-shared-boiler'
FLOWS, UNIT, EXTRA = 'ventilation-flows-outside-homes', 'flows-of-a-balanced-ventilation-unit', 'ducts-for-extra-ventilation'
STEPS = ['stale-air-of-an-air-unit@unit/neutral', 'exchanger-of-an-air-unit@unit/neutral', 'supply-fan-of-an-air-unit@unit/neutral', 'supply-ducts-of-an-air-unit@unit/neutral']


def row(at, component, **values):
    return {'at': at, 'component': component, 'source': 'invented', 'values': values}


def rule(key, value):
    return {'input': key, 'is': value}


def change(plan, component, **values):
    """Other values for the inputs of a component. None takes an input away, so that it gets its value from a result."""
    for one in plan['data']:
        if one['component'] == component:
            for key in list(one['values']):
                if key in values:
                    if values[key] is None:
                        del one['values'][key]
                    else:
                        one['values'][key] = values[key]


def without(plan, *components):
    plan['data'] = [one for one in plan['data'] if one['component'] not in components]


def no_given(plan, *heads):
    plan['given'] = [g for g in plan['given'] if not any(str(g.get('input', '')).startswith(h) for h in heads)]


def rooms(plan, *kinds):
    """Kinds of rooms: name, share, share in daylight, W/m² of the lamps and of their control, and the codes of the three controls."""
    name, share, daylight, power, idle, presence, control, divided = zip(*kinds)
    zero = [0] * len(kinds)
    new = {'type_local': name, 'Ratio_local': share, 'Ratio_ecl_nat': daylight, 'P_ecl_tot_projet': power, 'P_ecl_aux_projet': idle, 'Gest_ecl_projet': presence, 'Grad_ecl_projet': control,
           'Fr_Grad_ecl_projet': divided, 'Ei_proj': zero, 'Eff_ecl_immo_projet': zero}
    for component in ('rooms-and-lamps-of-other-uses', 'artificial-lighting-of-other-uses'):
        change(plan, component, **{k: list(v) for k, v in new.items()})


def school(plan, year, house, things):
    """An extract fan that follows presence, and rooms that people air by opening windows: one of them must lose more air than it gets."""
    house['house'] |= {'Usage_number': '5', 'Pocc': 0.7, 'expo_BR': 'BR2'}
    rooms(plan, ['classroom', 0.6, 0.85, 7, 0.2, '3', '2', '2'], ['office', 0.08, 0.7, 6, 0.1, '1', '1', '1'], ['documentation-centre', 0.07, 0.6, 8, 0.1, '4', '3', '1'],
          ['circulation', 0.2, 0.3, 3, 0.1, '3', '0', '1'], ['toilets', 0.05, 0, 4, 0.1, '3', '0', '1'])
    del things['unit']
    things['group']['with'].remove('unit')
    things['group']['runs'] |= {FLOWS: ['extract'], 'airing-flow-outside-homes': 'all', 'ventilation-by-opening-windows': 'all', 'window-airflow': 'all'}
    year['order']['instead']['extract-ventilation-of-a-dwelling'] = [f'{FLOWS}@group/extract']
    year['order']['instead']['window-airflow'] = ['airing-flow-outside-homes@group', 'ventilation-by-opening-windows@group', 'window-airflow@group']
    year['order']['instead']['running-season-of-a-group'] = ['running-season-of-a-group@building']
    plan['data'] = [one for one in plan['data'] if one['at'] not in ('unit', 'group/supply')]
    change(plan, FLOWS, q_spec_occ=[300, 120], q_spec_inocc=[20, 0], regulation=['presence', 'none'], composants=['default', 'self-regulating'])
    plan['data'] += [row('group', 'airing-flow-outside-homes', q_fournir_occ=[500, 0], q_extraire_occ=[100, 60], q_fournir_inocc=[60, 10], q_extraire_inocc=[60, 0]),
                     row('group', 'ventilation-by-opening-windows', I_climatique='no', T_air_out=0)]
    no_given(plan, 'air-entering-a-group')
    plan['given'] += [
        rule('air-entering-a-group@group.q_m', 'all_of([zone-air-balance.q_m_neuf_def], [zone-air-balance.q_m_neuf_EA], [window-airflow.Qma_j])'),
        rule('air-entering-a-group@group.theta_o', 'all_of(0, [outdoor-climate.theta_ext], 0)'),
        rule('air-entering-a-group@group.omega_o', 'all_of(0, 0, 0)'),
        rule('air-entering-a-group@group.origin', ['leaks', 'inlets', 'windows']),
        rule('window-airflow@group.q_m_aeration', 'all_of([ventilation-by-opening-windows@group.q_m_aeration])'),
        rule('zone-air-balance@building.q_m_spec_souffle', 'all_of([ventilation-by-opening-windows@group.q_m_spec_souffle])'),
        rule('zone-air-balance@building.q_m_spec_repris', f'all_of([{FLOWS}@group/extract.q_m_spec_repris] + [ventilation-by-opening-windows@group.q_m_spec_repris])'),
    ]


def canteen(plan, year, house, things):
    """The unit of the office, which runs faster at night against heat, all year, with other settings outside the cooling season."""
    house['house'] |= {'Usage_number': '26', 'Pocc': 0.9, 'h_zone': 2.9, 'expo_BR': 'BR3'}
    rooms(plan, ['restaurant', 0.7, 0.8, 9, 0.2, '4', '4', '1'], ['kitchen', 0.22, 0.3, 11, 0.1, '1', '2', '2'], ['service-room', 0.08, 0, 5, 0.1, '3', '0', '1'])
    things['unit']['runs']['extra-ventilation'] = 'all'
    things['group']['runs'][EXTRA] = ['extract', 'supply']
    year['order']['once'] += [f'{EXTRA}@group/extract', f'{EXTRA}@group/supply']
    year['order']['instead']['extract-ventilation-of-a-dwelling'].insert(0, 'extra-ventilation@unit')
    change(plan, FLOWS, Is_surf_cond_def='0', Ratfuitevc_projet=0.75, A_cond_projet=None, i_rafnoc_active=None, q_rafnoc=None)
    change(plan, UNIT, i_rafnoc_active=None, P_vent_rafnoc_rep=700, P_vent_rafnoc_souf=800)
    change(plan, 'exchanger-of-an-air-unit', i_rafnoc_active=None)
    plan['data'] += [
        row('group', EXTRA, Usage_number='other', SHAB_gr=0, Is_surf_cond_def='1'),
        row('group/extract', EXTRA, Isouf='0', q_spec_rafnoc=[300, 1700], q_spec_conv_pointe=[150, 850], A_cond_projet=[0, 0]),
        row('group/supply', EXTRA, Isouf='1', q_spec_rafnoc=[1200, 1000], q_spec_conv_pointe=[600, 500], A_cond_projet=[0, 0]),
        row('unit', 'extra-ventilation', Is_rafnoc='2', hleg_deb_rafnoc_ete=22, hleg_fin_rafnoc_ete=6, hleg_deb_rafnoc_mis=1, hleg_fin_rafnoc_mis=5, theta_sd_dec_rafnoc_ete=24, theta_sd_dec_rafnoc_mis=25,
            theta_sd_arr_rafnoc_ete=21, theta_sd_arr_rafnoc_mis=23, Dtheta_lim_rafnoc_ete=2, Dtheta_lim_rafnoc_mis=4, theta_ext_rafnoc_ete=10, theta_ext_rafnoc_mis=12),
    ]
    plan['given'].append(rule('extra-ventilation@unit.Aut_fr_pro', 'all_of([season-of-the-day.Aut_fr_pro])'))
    year['checks'].append({'name': 'hours of stronger ventilation', 'rule': 'hours at 1', 'of': ['extra-ventilation@unit.i_rafnoc_active']})


def sports_hall(plan, year, house, things):
    """8 m high, with ceiling fans: some with a thermostat and some by hand."""
    house['house'] |= {'Usage_number': '25', 'Pocc': 0.9, 'h_zone': 8.0, 'V': 2900}
    rooms(plan, ['sports-hall', 0.75, 1, 8, 0.2, '4', '3', '1'], ['showers', 0.15, 0.4, 5, 0.1, '3', '0', '1'], ['circulation', 0.1, 0.25, 3, 0.1, '3', '1', '1'])
    things['group']['runs'] |= {'ceiling-fans': 'all', 'summer-comfort-limit': 'all'}
    year['order']['instead']['summer-comfort-limit'] = ['summer-comfort-limit@group', 'ceiling-fans@group', 'summer-comfort-limit@group']      # the first gives the fans what does not hang on them
    change(plan, 'recovered-losses', phi_th_BA_vc=None)
    plan['data'].append(row('group', 'ceiling-fans', is_climatise_gr=0, Vol=2900, theta_rm_first=19, N_br_p=[6, 3], Rat_br_p_fourni=[0.45, 0.2], Us_p=['day', 'day'], mode_gestion_br_p=['thermostat', 'manual'], Dtheta_op_1_br_p=[1, 1],
                            Dtheta_op_2_br_p=[2, 2], Dtheta_op_3_br_p=[0, 0], theta_op_dec_br_p_aut=[0, 0], type_P_elec_br_p_max=['certified', 'declared'], P_elec_br_p_max=[90, 60],
                            type_Qv_air_br_p_max=['justified', 'declared'], Qv_air_br_p_max=[25000, 16000]))
    plan['given'] += [{'input': 'summer-comfort-limit@group.dtheta_corr_syst', 'is': '[ceiling-fans@group.dtheta_op_BA]', 'first_pass': 0},
                      rule('ceiling-fans@group.Aut_fr_pro', '[season-of-the-day.Aut_fr_pro]'),
                      rule('recovered-losses@group.phi_th_BA_vc', '[ceiling-fans@group.phi_th_BA_vc]')]
    year['checks'].append({'name': 'hours with fans', 'rule': 'hours above 0', 'of': ['ceiling-fans@group.W_abs_BA']})


def flats(plan, year, house, things):
    """One balanced unit for both groups of the block. The kitchens follow humidity, with their mean flow from an assessment."""
    large, small = 'crossing-flats', 'one-sided-flats'
    flows = 'balanced-ventilation-flows'
    for one in (large, small):
        del things[one]['runs']['extract-ventilation-of-a-dwelling']
        things[one]['runs'][flows] = ['extract', 'supply']
        things[one]['with'].append('unit')
    del things['building']['runs']['extract-fan']
    office = yaml.safe_load((SPEC / 'year' / 'buildings' / f'{OFFICE}.yaml').read_text())
    unit = yaml.safe_load((SPEC / 'buildings' / f'{OFFICE}.yaml').read_text())['things']['unit']
    things['unit'] = unit | {'with': [large, small]}
    without(plan, 'extract-ventilation-of-a-dwelling', 'extract-fan')
    plan['data'] += [one for one in office['data'] if one['at'] == 'unit' and one['component'] != 'season-of-a-network']
    change(plan, UNIT, usage='home', Dugd=None, Pvent_base_rep=95, Pvent_pointe_rep=190, Pvent_base_sou=100, Pvent_pointe_sou=205, Pvent_occ_rep=0, Pvent_occ_sou=0)
    change(plan, 'stale-air-of-an-air-unit', R_rep=[0.6, 1.2], b_et=0.7, theta_i_moy=[0, 0], omega_i_end=[0, 0])
    change(plan, 'supply-ducts-of-an-air-unit', R_sou=[0.6, 1.2], q_souffle_max=[600, 480])
    change(plan, 'exchanger-of-an-air-unit', statut_echangeur='justified', epsilon_saisi=0.8)
    change(plan, 'zone-air-balance', M=[0, 0], M_prime=[0, 0])
    # High flow, normal flow, mean flow of an assessment or 0, and switches by hand and with a clock in a day.
    terminals = {(large, 'extract'): [(105, 45, 40, 1, 0), (30, 30, 0, 1, 0), (15, 15, 0, 1, 0)], (small, 'extract'): [(90, 45, 35, 0, 1), (30, 15, 0, 1, 0)],
                 (large, 'supply'): [(90, 50, 0, 1, 0), (60, 40, 0, 1, 0)], (small, 'supply'): [(120, 60, 0, 1, 1)]}
    for (group, side), kinds in terminals.items():
        kinds = kinds * 4
        high, normal, mean, manual, timed = (list(x) for x in zip(*kinds))
        plan['data'].append(row(f'{group}/{side}', flows, Isouf='01'[side == 'supply'], q_spec_conv_pointe=high, q_base_hygiene=[0 if m else n for n, m in zip(normal, mean)], Qvarep_spec=mean,
                                debit_de_base=['assessment' if m else 'hygiene' for m in mean], n_manual=manual, n_timed=timed, composants=['self-regulating'] * len(kinds), Cdep_eval=[1] * len(kinds)))
    for group in (large, small):
        plan['data'].append(row(group, flows, Usage_number='2', SHAB_gr=0, Cletres='B', Is_surf_cond_def='1', A_cond_projet=0, Ratfuitevc_projet=0, i_rafnoc_active=0, q_rafnoc=0))
    order = year['order']
    order['hour'].remove('extract-fan@building')
    order['instead'] = {
        f'extract-ventilation-of-a-dwelling@{large}': [f'{flows}@{g}/{s}' for g in (large, small) for s in ('extract', 'supply')] + [f'{UNIT}@unit/neutral', *STEPS],
        f'extract-ventilation-of-a-dwelling@{small}': [],
        f'running-season-of-a-group@{large}': [f'running-season-of-a-group@{large}', f'running-season-of-a-group@{small}', 'season-of-a-network@unit'],
        f'running-season-of-a-group@{small}': [],
    }
    without(plan, 'air-entering-a-group')
    both = lambda side, output: 'all_of(' + ', '.join(f'[{flows}@{g}/{side}.{output}]' for g in (large, small)) + ')'
    plan['given'].append(rule(f'{UNIT}@unit/neutral.Dugd', 'all_of(' + ', '.join(f'[{flows}@{g}/{s}.Dugd]' for g in (large, small) for s in ('extract', 'supply')) + ')'))
    for head, key, side, output in [(UNIT, 'q_spec_repris', 'extract', 'q_spec'), (UNIT, 'q_repris_cond', 'extract', 'q_cond'), (UNIT, 'q_spec_souffle', 'supply', 'q_spec'), (UNIT, 'q_souffle_cond', 'supply', 'q_cond'),
                                    ('stale-air-of-an-air-unit', 'A_cond_rep', 'extract', 'A_cond'), ('stale-air-of-an-air-unit', 'Ratfuitevc_rep', 'extract', 'Ratfuitevc'),
                                    ('supply-ducts-of-an-air-unit', 'A_cond_souffle', 'supply', 'A_cond'), ('supply-ducts-of-an-air-unit', 'Ratfuitevc_souffle', 'supply', 'Ratfuitevc'),
                                    ('supply-ducts-of-an-air-unit', 'q_spec_souffle', 'supply', 'q_spec')]:
        plan['given'].append(rule(f'{head}@unit/neutral.{key}', both(side, output)))
    ducts = 'supply-ducts-of-an-air-unit@unit/neutral'
    for i, g in enumerate((large, small)):
        plan['given'] += [
            rule(f'air-entering-a-group@{g}.q_m', f'all_of(own([zone-air-balance.q_m_neuf_def]), own([zone-air-balance.q_m_neuf_EA]), [window-airflow@{g}.Qma_j], [{ducts}.q_m_spec_souffle][{i}])'),
            rule(f'air-entering-a-group@{g}.theta_o', f'all_of(0, own([zone-air-balance.T_neuf_EA]), 0, [{ducts}.T_air_souffle][{i}])'),
            rule(f'air-entering-a-group@{g}.omega_o', f'all_of(0, 0, 0, [{ducts}.omega_air_souffle])'),
            rule(f'air-entering-a-group@{g}.origin', ['leaks', 'inlets', 'windows', 'system']),
        ]
    plan['given'] += [rule('zone-air-balance@building.q_m_spec_souffle', f'all_of([{ducts}.q_m_spec_souffle])'), rule('zone-air-balance@building.q_m_spec_repris', f'all_of([{UNIT}@unit/neutral.q_m_spec_repris])')]
    year['checks'].append({'name': 'hours with the bypass open', 'rule': 'hours at 1', 'of': ['exchanger-of-an-air-unit@unit/neutral.delta_bypass']})


def with_its_boiler_inside(plan, year, house, things):
    """The boiler and the tank of the block stand in the heated volume, so what they lose warms both groups."""
    change(plan, 'air-around-the-generation', position='inside')
    change(plan, 'tank-totals', Id_pos_gen=1)
    change(plan, 'combustion-boiler', id_pos_gen=1)
    year['checks'].append({'name': 'heat of the boiler and the tank inside, kWh', 'rule': 'kWh', 'of': ['generation-totals@generation.phi_vc_tot']})


def nursery(plan, year, house, things):
    """The office as a place where young children are looked after, with its unit."""
    house['house'] |= {'Usage_number': '12', 'Pocc': 0.7, 'expo_BR': 'BR2'}
    rooms(plan, ['playroom', 0.5, 0.9, 7, 0.2, '3', '3', '1'], ['rest-room', 0.2, 0.6, 5, 0.1, '1', '1', '1'], ['office', 0.06, 0.7, 6, 0.1, '1', '1', '1'],
          ['circulation', 0.16, 0.2, 3, 0.1, '3', '0', '1'], ['toilets-and-changing-rooms', 0.08, 0.3, 4, 0.1, '3', '0', '1'])


def restaurant_with_fans(plan, year, house, things):
    """Open all day and until midnight (use 13), with the ceiling fans of the sports hall: a part of the floor is in use by night too."""
    sports_hall(plan, year, house, things)
    house['house'] |= {'Usage_number': '13', 'h_zone': 3.2, 'V': 1500, 'expo_BR': 'BR2'}
    change(plan, 'ceiling-fans', Vol=1500, Us_p=['day', 'day'])
    rooms(plan, ['restaurant', 0.66, 0.8, 9, 0.2, '4', '4', '1'], ['kitchen', 0.24, 0.2, 11, 0.1, '1', '2', '2'], ['service-room', 0.1, 0, 5, 0.1, '3', '0', '1'])


def a_shop(plan, year, house, things):
    """Sales areas with less than 4.5 W/m² and with more (p. 481), one of them a hall of large volume, and the default leaks."""
    house['house'] |= {'Usage_number': '17', 'Pocc': 0.7, 'h_zone': 4.5, 'V': 2000, 'origine_Q_4Pa': 'default'}
    rooms(plan, ['sales-area-above-300-m2', 0.5, 0.4, 3, 0.1, '1', '3', '2'], ['sales-area-up-to-300-m2', 0.2, 0.7, 12, 0.2, '2', '2', '1'], ['circulation', 0.2, 0.3, 3, 0.1, '3', '0', '1'],
          ['service-room', 0.06, 0, 4, 0.1, '1', '1', '1'], ['toilets', 0.04, 0, 4, 0.1, '3', '0', '1'])


def changing_rooms(plan, year, house, things):
    """Much hot water, and air that crosses the group through its windows."""
    house['house'] |= {'Usage_number': '18', 'Pocc': 0.9}
    rooms(plan, ['toilets', 0.5, 0.3, 5, 0.1, '3', '0', '1'], ['showers', 0.3, 0.1, 6, 0.1, '3', '1', '1'], ['circulation', 0.2, 0.5, 3, 0.1, '4', '4', '2'])


def an_airport(plan, year, house, things):
    """In use from early to late on every day (use 22), with the default leaks and windows that open for a tenth of their area."""
    house['every_window']['Rouvmax_b'] = 0.1
    house['house'] |= {'Usage_number': '22', 'Pocc': 0.9, 'h_zone': 4.0, 'V': 1800, 'origine_Q_4Pa': 'default'}
    rooms(plan, ['passenger-area', 0.6, 0.6, 8, 0.2, '2', '3', '1'], ['shop', 0.1, 0.1, 12, 0.1, '1', '0', '1'], ['security-check', 0.08, 0, 9, 0.1, '1', '0', '1'], ['office', 0.07, 0.9, 6, 0.1, '1', '1', '1'],
          ['circulation', 0.1, 0.3, 3, 0.1, '3', '1', '1'], ['toilets-and-changing-rooms', 0.05, 0, 4, 0.1, '3', '0', '1'])


def health_rooms(plan, year, house, things):
    """A health establishment by day (use 21), at 21 °C and with much hot water."""
    house['house'] |= {'Usage_number': '21', 'Pocc': 0.5}
    rooms(plan, ['waiting-and-consulting-room', 0.35, 0.8, 9, 0.2, '3', '3', '1'], ['production-area', 0.15, 0.3, 10, 0.1, '1', '1', '1'], ['office', 0.1, 0.8, 6, 0.1, '1', '1', '1'], ['meeting-room', 0.05, 0.7, 6, 0.1, '4', '2', '1'],
          ['showers', 0.05, 0, 5, 0.1, '3', '0', '1'], ['circulation', 0.25, 0.3, 3, 0.1, '3', '1', '1'], ['toilets', 0.05, 0, 4, 0.1, '3', '0', '1'])


def a_workshop(plan, year, house, things):
    """Use 23, at 15 °C: a hall of large volume with offices beside it, a week of the year at half strength, the default leaks, and windows that open as little as those of the airport."""
    house['every_window']['Rouvmax_b'] = 0.1
    house['house'] |= {'Usage_number': '23', 'Pocc': 0.7, 'h_zone': 6.0, 'V': 2400, 'origine_Q_4Pa': 'default'}
    rooms(plan, ['production-area', 0.75, 0.9, 10, 0.2, '2', '3', '2'], ['office', 0.08, 0.8, 6, 0.1, '1', '1', '1'], ['service-room', 0.04, 0, 5, 0.1, '1', '0', '1'], ['circulation', 0.08, 0.2, 3, 0.1, '3', '0', '1'],
          ['toilets-and-changing-rooms', 0.03, 0, 4, 0.1, '3', '0', '1'], ['showers', 0.02, 0, 5, 0.1, '3', '0', '1'])


def a_care_home(plan, year, house, things):
    """People at every hour (use 19), whose limit of comfort does not adapt at night, with the ceiling fans of the sports hall beside the beds: one kind with a thermostat and one by hand, which a sleeper leaves as it is."""
    sports_hall(plan, year, house, things)
    house['house'] |= {'Usage_number': '19', 'Pocc': 0.8, 'h_zone': 3.2, 'V': 1500}
    change(plan, 'ceiling-fans', Vol=1500, Us_p=['night', 'night'], Rat_br_p_fourni=[0.3, 0.2])
    rooms(plan, ['bedroom', 0.5, 0.8, 9, 0.2, '4', '4', '1'], ['common-room', 0.15, 0.9, 8, 0.1, '3', '2', '1'], ['circulation', 0.2, 0.2, 3, 0.1, '3', '0', '1'], ['office', 0.05, 0.8, 6, 0.1, '1', '1', '1'],
          ['toilets', 0.05, 0, 4, 0.1, '3', '0', '1'], ['service-room', 0.05, 0, 5, 0.1, '1', '0', '1'])


def a_hospital(plan, year, house, things):
    """The nights of a hospital (use 20), whose limit of comfort adapts at every hour and whose bedrooms have the lamps of the project."""
    house['house'] |= {'Usage_number': '20', 'Pocc': 0.8, 'h_zone': 3.2, 'V': 1500, 'expo_BR': 'BR2'}
    rooms(plan, ['bedroom', 0.45, 0.8, 9, 0.2, '4', '4', '1'], ['care-room', 0.15, 0.3, 12, 0.1, '1', '1', '1'], ['waiting-and-consulting-room', 0.05, 0.5, 8, 0.1, '2', '2', '1'], ['circulation', 0.25, 0.2, 3, 0.1, '3', '0', '1'],
          ['toilets', 0.05, 0, 4, 0.1, '3', '0', '1'], ['showers', 0.05, 0, 5, 0.1, '3', '0', '1'])


# Buildings with timetables of their own.
TIMES = {'restaurant': restaurant, 'shop': shop, 'airport': airport, 'health-by-day': health_by_day, 'workshop': workshop, 'hotel': hotel, 'care-home': beds, 'hospital': beds}


def times_of(name, plan, data):
    """Gives a building with timetables of its own those. The tests read them from other-uses.json."""
    if name not in TIMES:
        return
    mine = TIMES[name](json.loads((data / f'{OFFICE}-timetables.json').read_text()))
    plan['timetables'] = f'{name}-timetables.json'
    (data / plan['timetables']).write_text(json.dumps(mine))
    change(plan, 'electricity-of-appliances', A_l=[480 * share for share in mine['values']['Rat_loc']])


def with_mixed_air(plan, year, house, things):
    """The office with a unit of type 2: a flow that is always the same, which it mixes with air of the rooms, and an electric coil that warms it to 21 °C when it is colder than 14 °C outdoors. In summer it runs faster at night."""
    flows = 'air-handling-unit-flows'
    unit, group = things['unit'], things['group']
    unit['runs'] = {one: 'all' for one in ('hours-of-an-air-handling-unit', 'flows-of-an-air-handling-unit', 'fresh-air-of-an-air-handling-unit', 'fans-of-an-air-handling-unit', 'stale-air-of-an-air-unit', 'exchanger-of-an-air-unit',
                                           'supply-fan-of-an-air-unit', 'winter-treatment-of-an-air-unit', 'supply-ducts-of-an-air-unit', 'extra-ventilation', 'season-of-a-network', 'cooling-season-of-an-air-unit')}
    unit['words'] = ['air-flow-does-not-follow-the-need', 'not-for-a-water-loop']
    for one in ('flows-of-an-air-handling-unit', 'fresh-air-of-an-air-handling-unit', 'fans-of-an-air-handling-unit', 'stale-air-of-an-air-unit', 'exchanger-of-an-air-unit', 'supply-fan-of-an-air-unit'):
        unit['runs'][one] = ['neutral']
    del group['runs'][FLOWS]
    group['runs'] |= {flows: ['extract', 'supply'], EXTRA: ['extract', 'supply']}
    order = year['order']
    order['once'] += [f'{EXTRA}@group/extract', f'{EXTRA}@group/supply']
    order['instead']['extract-ventilation-of-a-dwelling'] = [
        'hours-of-an-air-handling-unit@unit', 'extra-ventilation@unit', 'cooling-season-of-an-air-unit@unit', f'{flows}@group/extract', f'{flows}@group/supply',
        *(f'{one}-of-an-air-handling-unit@unit/neutral' for one in ('flows', 'fresh-air', 'fans')), *STEPS[:3], 'winter-treatment-of-an-air-unit@unit', STEPS[3]]
    without(plan, FLOWS, UNIT)
    change(plan, 'exchanger-of-an-air-unit', i_rafnoc_active=None, Aut_adiab_indirect=None)
    change(plan, 'supply-fan-of-an-air-unit', boite_melange='1')
    change(plan, 'supply-ducts-of-an-air-unit', W_aux_chaudHR=None)
    plan['data'] += [
        row('group', flows, recyclage='yes', Cletres='B', Is_surf_cond_def='0', Ratfuitevc_projet=0.75),
        row('group/extract', flows, Isouf='0', q_souffle_CH=[150, 1650], q_souffle_ZN_occ=[150, 850], q_souffle_ZN_inocc=[0, 0], regulation=['none', 'none'], Crdbnr_eval=[1, 1], composants=['self-regulating'] * 2, Cdep_eval=[1, 1]),
        row('group/supply', flows, Isouf='1', q_souffle_CH=[1000, 900], q_souffle_ZN_occ=[600, 500], q_souffle_ZN_inocc=[0, 0], regulation=['none', 'none'], Crdbnr_eval=[1, 1], composants=['self-regulating'] * 2, Cdep_eval=[1, 1]),
        row('group', EXTRA, Usage_number='other', SHAB_gr=0, Is_surf_cond_def='1'),
        row('group/extract', EXTRA, Isouf='0', q_spec_rafnoc=[150, 2350], q_spec_conv_pointe=[150, 1650], A_cond_projet=[0, 0]),
        row('group/supply', EXTRA, Isouf='1', q_spec_rafnoc=[1300, 1200], q_spec_conv_pointe=[1000, 900], A_cond_projet=[0, 0]),
        row('unit', 'extra-ventilation', Is_rafnoc='1', hleg_deb_rafnoc_ete=22, hleg_fin_rafnoc_ete=6, hleg_deb_rafnoc_mis=22, hleg_fin_rafnoc_mis=6, theta_sd_dec_rafnoc_ete=24, theta_sd_dec_rafnoc_mis=24,
            theta_sd_arr_rafnoc_ete=21, theta_sd_arr_rafnoc_mis=21, Dtheta_lim_rafnoc_ete=2, Dtheta_lim_rafnoc_mis=2, theta_ext_rafnoc_ete=10, theta_ext_rafnoc_mis=10),
        row('unit', 'hours-of-an-air-handling-unit', i_relance_gr=0),
        row('unit', 'flows-of-an-air-handling-unit', type_centrale='2', type_ete='none', rho_air_souffle_first=1.2, theta_i_base=25, delta_i1=0, delta_i2=2),
        row('unit', 'fresh-air-of-an-air-handling-unit', type_ete='none', calcul='first', theta_i_moy_g=[0], T_ENC=-5, T_ENF=14, Type_regul_AN='optimised'),
        row('unit', 'fans-of-an-air-handling-unit', type_centrale='2', rho_air_souffle_first=1.2, Pvent_rep_CH=600, Pvent_sou_CH=700, Pvent_rep_ZN_occ=0, Pvent_sou_ZN_occ=0, Pvent_rep_ZN_inocc=0, Pvent_sou_ZN_inocc=0,
            P_vent_rafnoc_rep=900, P_vent_rafnoc_souf=1000),
        row('unit', 'cooling-season-of-an-air-unit', type_ete='none', Is_climatise=['0'], theta_i_base=25, Is_prefroid='0', Aut_fr_pro=[0]),
        row('unit', 'winter-treatment-of-an-air-unit', Is_prechaud='1', T_ex_prechaud=14, T_cons_prechaud=21, type_hiver='none', omega_cons=0),
    ]
    plan['given'].append(rule('extra-ventilation@unit.Aut_fr_pro', 'all_of([season-of-the-day.Aut_fr_pro])'))
    year['checks'] += [{'name': 'heat of the coil, kWh', 'rule': 'kWh', 'of': ['winter-treatment-of-an-air-unit@unit.Q_prechaud']},
                       {'name': 'hours of stronger ventilation', 'rule': 'hours at 1', 'of': ['extra-ventilation@unit.i_rafnoc_active']}]


def with_windows_that_open_by_themselves(plan, year, house, things):
    """The office with a control on all windows, which people can overrule, with settings of its own for each season: the cooling season, between the seasons, and the heating season with and without cooling."""
    # `management` in the house is that of the blinds too, which stay as they are.
    plan['given'] += [rule(f'window-opening@w{k}.{key}', value) for k in range(len(house['windows'])) for key, value in (('management', ['automatic']), ('settings', ['own']))]
    own = {'own_ouv2': (25, 24, 26, 27), 'own_ouv1': (23, 22.5, 25, 25.5), 'own_fer1': (22.5, 22, 24, 25), 'own_fer2': (21, 20.5, 23, 24), 'own_seuil_bas': (9, 11, 12, 13), 'own_seuil_haut': (16, 19, 20, 21), 'own_dtheta_ext_int': (1, 2, 3, 4)}
    for key in own:      # any values that have no effect in the office, and would count before the rules here
        del house['without_effect']['values'][key]
    season = '[season-of-the-day.Saison_gr]'
    plan['given'] += [rule(f'window-opening@w{k}.{key}', f'{a} if {season} == 1 else ({b} if {season} == 2 else ({c} if {season} == 3 else {d}))') for key, (a, b, c, d) in own.items() for k in range(len(house['windows']))]


def with_a_hall_and_a_sunspace(plan, year, house, things):
    """The office of three groups whose air two units heat. The meeting rooms are the real hall through which the other two exchange air. A glazed space stands before the whole west side, of the west rooms and of the meeting rooms."""
    west, hall = 'west', 'meeting-rooms'
    space, buffer, parts = 'sunspace', 'glazed-buffer-space@sunspace', ('b_therm', 'b_solaire')
    faces = {'west-glass': (90, 90, 35, 2.6), 'roof-glass': (90, 10, 35, 2.05), 'south-glass': (0, 90, 2, 2.8)}
    sun = ('sun-and-sky-on-a-surface', 'shading-by-horizon', 'shading-by-masks')
    things[space] = {'is': 'a glazed space without heating', 'part_of': 'building', 'with': [west, hall], 'words': [], 'runs': {k: 'all' for k in ('buffer-space-heated-side', 'glazed-buffer-space-control', 'glazed-buffer-space')}}
    before = []
    for name, (alpha, beta, wide, high) in faces.items():
        things[name] = {'is': 'glass of the sunspace', 'part_of': space, 'runs': {k: 'all' for k in sun}}
        before += [f'{one}@{name}' for one in sun]
        plan['data'] += [
            row(name, sun[0], alpha=alpha, beta=beta, alb=0.2, alb_ecl=0.2),
            row(name, sun[1], alpha=alpha, horizon='none', trees='none', i=list(range(1, 37)), gamma_i=[0] * 36, gamma_i_cad=[0] * 36),
            row(name, sun[2], alpha=alpha, beta=beta, l_p=wide, h_p=high, d_vg=0, d_vd=0, d_pg=0, d_pd=0, d_hm=0, d_hp=0, d_E=1, hp_E=0)]
    plan['data'] += [
        row(space, 'buffer-space-heated-side', H_ges_set=[39, 0]),
        row(space, 'glazed-buffer-space-control', blinds='outside', V_ventc_lim=4, Part_ouv_et_inocc=0.3),
        row(space, 'glazed-buffer-space', A_ue=[91, 71.75, 5.6], U_ue=[1.8, 1.7, 1.8], S_we_sp=[0.55, 0.5, 0.55], S_we_ap=[0.1, 0.1, 0.1], T_le_sp=[0.65] * 3, T_le_ap=[0.1] * 3, Rouv_max=[0.4, 0.1, 0]),
        row(space, 'glazed-buffer-space', A_et=70, U_et_pb=0.4, Httf_et=2.2, Q_v_et_base=70)]
    # The west wall and its bridge of both groups, and the west window.
    walls = {(west, 'opaque-walls', 'k'): (1, 4), (west, 'thermal-bridges', 'l'): (1, 2), (hall, 'opaque-walls', 'k'): (2, 5), (hall, 'thermal-bridges', 'l'): (2, 3)}
    for (group, one, letter), (at, n) in walls.items():
        plan['given'] += [rule(f'{one}@{group}.{b}_{letter}', f"all_of({', '.join(f'[{buffer}.{b}]' if i == at else '1' for i in range(n))})") | {'first_pass': 1} for b in parts]
    for side, one, letter in (('op', 'opaque-walls', 'k'), ('pt', 'thermal-bridges', 'l')):
        plan['given'].append(rule(f'buffer-space-heated-side@{space}.H_Th_set_{side}', 'all_of(' + ', '.join(f'[{one}@{g}.H_Th_set_{letter}][{walls[g, one, letter][0]}]' for g in (west, hall)) + ')'))
    plan['given'] += [rule(f'window-heat-and-light@{west}/w0.{b}_b', f'[{buffer}.{b}_b]') for b in (*parts, 'b_ecl')] + [rule(f'shutter-closing@{west}/w0.b_ecl_b', f'[{buffer}.b_ecl_b]')]
    # The other windows are outdoors.
    plan['given'] += [rule(f'window-heat-and-light@{one}.{b}_b', '1') for one in ('east/w0', f'{west}/w1', f'{hall}/w0') for b in (*parts, 'b_ecl')] + [rule(f'shutter-closing@{one}.b_ecl_b', '1') for one in ('east/w0', f'{west}/w1', f'{hall}/w0')]
    plan['given'] += [rule(f'{one}@east.{b}_{letter}', '1') for one, letter in (('opaque-walls', 'k'), ('thermal-bridges', 'l')) for b in parts]
    plan['given'].append(rule('zone-air-balance.T_AN', 'all_of(' + ', '.join(['[outdoor-climate.theta_ext]'] * 3) + ')'))      # no inlets behind the glass
    # The space needs the walls of both groups, which the order has later.
    before += [f'{one}@{g}/{letter}{i}' for (g, _, letter), (_, n) in walls.items() for i in range(n - (letter == 'k')) for one in sun]      # not the floor, which has no sun
    year['order']['instead']['opaque-walls@east'] = [*before, *(f'{one}@{g}' for g in (west, hall) for one in ('opaque-walls', 'thermal-bridges')), f'buffer-space-heated-side@{space}', f'glazed-buffer-space-control@{space}', buffer, 'opaque-walls@east']
    for g in house['groups']:
        for part, names in ((g['walls'], ('west',)), (g['bridges'], ('floor and roof, west',)), (g['windows'], ('west',))):
            for x in part:
                if x['name'] in names:
                    x['other_side'] = 'buffer'
                    if part is g['windows']:
                        x['Rouvmax_b'] = 0
    year['checks'] += [{'name': 'hours with the glass of the sunspace open', 'rule': 'hours above 0', 'of': [f'{buffer}.Q_v_surv_ouv']}, {'name': 'factor of the sunspace for walls, sum over the hours', 'rule': 'sum', 'of': [f'{buffer}.b_therm']}]


def with_an_extraction_beside_its_unit(plan, year, house, things):
    """The office of three groups whose air two units heat. One extract fan also draws air out of the two sides, which their unit serves, and the facades have air inlets."""
    sides, air = ('east', 'west'), year['order']['instead']['extract-ventilation-of-a-dwelling@east']
    for g, flow, empty, control, parts in zip(sides, (250, 180), (30, 0), ('presence', 'none'), ('default', 'self-regulating')):
        things[f'fan-{g}'] = {'is': 'the outlets of the extract fan', 'part_of': g, 'with': [], 'words': [], 'runs': {FLOWS: ['extract']}}
        air.append(f'{FLOWS}@fan-{g}/extract')
        plan['data'].append(row(f'fan-{g}/extract', FLOWS, Isouf='0', q_spec_occ=[flow], q_spec_inocc=[empty], regulation=[control], Crdbnr_eval=[1], composants=[parts], Cdep_eval=[1], Cletres='DEF', Is_surf_cond_def='1', Ratfuitevc_projet=0))
        plan['given'] += [rule(f'{FLOWS}@fan-{g}/extract.{key}', '0') for key in ('A_cond_projet', 'i_rafnoc_active', 'q_rafnoc')]
    change({'data': [d for d in plan['data'] if 'Th-D' in d.get('in', ['Th-D'])]}, 'zone-air-balance', regulation='self-regulating', M=[90, 0, 60], M_prime=[45, 0, 30], r=[0.5, 1, 1])
    plan['given'] = [g for g in plan['given'] if g.get('input') != 'zone-air-balance@building.q_m_spec_repris']
    unit = '[supply-ducts-of-an-air-unit@sides-unit/neutral.q_m_spec_repris]'
    plan['given'].append(rule('zone-air-balance@building.q_m_spec_repris', 'all_of(' + ', '.join(f'{unit}[{k}] + [{FLOWS}@fan-{g}/extract.q_m_spec_repris]' for k, g in enumerate(sides)) + ', [flows-of-an-air-handling-unit@meeting-unit/neutral.q_m_spec_repris])'))


# A zone of the specification has no real hall. With one its order is that of p. 134 (`air-entering-a-group`): the groups that give air, the hall with the air of each of them, the groups that take, with the air of the hall.
HALL = """

THE_HALL = 'g2'      # the meeting rooms


def through_a_real_hall(j):
    flows = dict(zip(j.home.groups, map(small, j.now['zone-air-balance', '']['q_m_hall'])))
    end = lambda g: j.now['group-heat-balance', f'{g}/real-power']['theta_i_end'] if g in j.giving else 0
    water = lambda g: (j.prev.get(('water-balance-of-a-group', g)) or {}).get('omega_i_end', j.first_omega)
    if j.group == THE_HALL:
        others = [g for g in j.home.groups if g != THE_HALL]
        return {'origin': ['group'] * len(others), 'q_m': [flows[g] for g in others], 'theta_o': [end(g) for g in others], 'omega_o': [water(g) for g in others]}
    return {'origin': ['hall'], 'q_m': [flows[j.group]], 'theta_o': [end(THE_HALL)], 'omega_o': [water(THE_HALL)]}


class Join:"""


def with_a_real_hall(join):
    """The program of the specification with that order."""
    for old, new in (
            ('\n\nclass Join:', HALL),
            ('self.giving and self.group not in self.giving:', 'self.giving and (self.group == THE_HALL or self.group not in self.giving):'),
            ('[*given[key], more(self)] for key, more in FROM_THE_HALL.items()', '[*given[key], *more] for key, more in through_a_real_hall(self).items()'),
            ('[one for one, x in flows.items() if x < 0]', '[one for one, x in flows.items() if x < 0 and one != THE_HALL] + [THE_HALL]')):
        assert join.count(old) == 1, old
        join = join.replace(old, new)
    return join


def main():
    folder = Path(sys.argv[1])
    there = folder / 'spec'
    shutil.copytree(SPEC, there, ignore=shutil.ignore_patterns('JOURNAL.md', '__pycache__', 'vectors'), dirs_exist_ok=True)
    data = there / 'year' / 'buildings'
    file = HERE / 'other-summers.json'
    out = json.loads(file.read_text()) if len(sys.argv) > 2 and file.exists() else {'about': 'Written by other_summers.py. All values are invented.', 'buildings': {}}
    for name, base, build in [('school', OFFICE, school), ('canteen', OFFICE, canteen), ('sports-hall', OFFICE, sports_hall), ('flats', BLOCK, flats), ('block-with-its-boiler-inside', BLOCK, with_its_boiler_inside), ('nursery', OFFICE, nursery), ('restaurant', OFFICE, restaurant_with_fans), ('shop', OFFICE, a_shop), ('changing-rooms', OFFICE, changing_rooms), ('airport', OFFICE, an_airport), ('care-home', OFFICE, a_care_home), ('hospital', OFFICE, a_hospital), ('office-with-mixed-air', OFFICE, with_mixed_air),
                              ('office-with-windows-that-open-by-themselves', OFFICE, with_windows_that_open_by_themselves), ('office-with-venetian-blinds', OFFICE, venetian_blinds),
                              ('office-with-a-hall-and-a-sunspace', 'office-heated-and-cooled-by-its-air-units', with_a_hall_and_a_sunspace),
                              ('office-with-an-extraction-beside-its-unit', 'office-heated-and-cooled-by-its-air-units', with_an_extraction_beside_its_unit),
                              ('two-kinds-of-water-heater', SPLIT, two_kinds_of_water_heater),
                              ('warm-floor-and-electric-heaters', FLOOR, warm_floor_and_electric_heaters)]:
        if name not in (sys.argv[2:] or [name]):
            continue
        # A home of the specification without a file of its own has the rooms of the known house.
        known = not (data / f'{base}-house.json').exists()
        house = {'house': None} if known else json.loads((data / f'{base}-house.json').read_text())
        plan = yaml.safe_load((data / f'{base}.yaml').read_text())
        about = yaml.safe_load((there / 'buildings' / f'{base}.yaml').read_text())
        year = copy.deepcopy(plan['calculations']['Th-D'])
        year['checks'] = [c for c in year['checks'] if known or 'window' in c['name']]
        plan['data'] += year.pop('data', [])
        plan['given'] = plan.get('given', []) + year.pop('given', [])
        year['hours'] = {'adaptive': {'after': 4000, 'first_with': '[zone-schedules.i_occ_zone] == 1 and [legal-time.jsem] == 2'}}
        plan |= {'building': name, 'calculations': {'Th-D': year}} | ({} if known else {'house': f'{name}-house.json'})
        plan['data'] = [one for one in plan['data'] if 'Th-D' in one.get('in', ['Th-D'])]
        plan['given'] = [one for one in plan.get('given', []) if 'Th-D' in one.get('in', ['Th-D'])]
        for part in ('has_none', 'left_out', 'expected'):      # what they say is about the first building
            about[part] = []
        build(plan, year, house, about['things'])
        times_of(name, plan, data)
        (data / f'{name}-house.json').write_text(json.dumps(house))
        (data / f'{name}.yaml').write_text(yaml.safe_dump(plan, sort_keys=False))
        (there / 'buildings' / f'{name}.yaml').write_text(yaml.safe_dump(about, sort_keys=False))
        join = there / 'tools' / 'join.py'
        join.write_text(with_a_real_hall((SPEC / 'tools' / 'join.py').read_text()) if build is with_a_hall_and_a_sunspace else (SPEC / 'tools' / 'join.py').read_text())
        done = subprocess.run([sys.executable, str(there / 'tools' / 'join.py'), name, '--write'], capture_output=True, text=True)
        print(name, done.stdout[-1500:], done.stderr[-2500:])
        if not (data / f'{name}.json').exists():
            continue
        found = json.loads((data / f'{name}.json').read_text())['calculations']['Th-D']
        numbers = {step: {k: v for k, v in values.items() if not isinstance(v, list)} for step, values in found['year'].items()}
        out['buildings'][name] = {'house': house['house'], 'year': numbers, 'checks': found['checks']}
    file.write_text(json.dumps(out, indent=1) + '\n')


if __name__ == '__main__':
    main()
