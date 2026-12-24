from samples import pick


def draw(rng):
    engine = rng.choice([5, 8, 10, 15, 20])
    burner = rng.random() < 0.6
    full = engine + rng.choice([5, 10, 20]) if burner else 0
    thermal, electric = rng.uniform(50, 78), rng.uniform(5, 18)
    use, season, water_day = rng.choice(['heating', 'hot-water', 'both', 'both', 'both']), rng.choice(['0', '1', '1']), rng.choice(['0', '1', '1', '1'])
    size = 1000 * (full or engine)

    def demand():
        # Nothing, below the least power, between it and the full power of the engine, above that, or too much.
        return rng.choice(['0', pick(rng, 50, 300 * engine, 0), pick(rng, 700 * engine, 950 * engine, 0), pick(rng, 0.6 * size, 0.9 * size, 0), pick(rng, 1.2 * size, 2 * size, 0)])
    return {
        'ind_condensation': rng.choice(['standard', 'condensing']),
        'id_app_inte': 'with-burner' if burner else 'without-burner',
        'id_fougen': use,
        'id_raccord_gnr': rng.choice(['permanent', 'isolated']),
        'R_dim': rng.choice(['1', '1', '2']),
        'id_pos_gen': rng.choice(['0', '1', '1']),
        'P_th_sup0': str(engine),
        'P_th_sup100': str(full),
        'P_th_chp_min': str(round(engine * rng.choice([0.3, 0.6, 0.6, 0.8]), 2)),
        'PCSI': rng.choice(['1.11', '1.11', '1.09', '1.07', '1.08']),
        'eta_th_sup0': str(round(thermal, 1)),
        'eta_el_sup0': str(round(electric, 1)),
        'eta_th_sup100': str(round(thermal + 5, 1) if burner else round(thermal, 1)),
        'eta_el_sup100': str(round(electric / 2, 1) if burner else round(electric, 1)),
        'Pw_aux_sup0': pick(rng, 80, 200, 0),
        'Pw_aux_sup100': pick(rng, 200, 300, 0),
        'phi_thstab_30': pick(rng, 50, 400, 0),
        'Pw_aux_veille': pick(rng, 2, 25, 0),
        'Q_req_ecs': demand() if use != 'heating' and water_day == '1' else '0',
        'Q_req_ch': demand() if use != 'hot-water' and season == '1' else '0',
        'theta_aval_ecs': rng.choice(['55', pick(rng, 25, 75)]),
        'theta_aval_ch': rng.choice(['35', pick(rng, 25, 75)]),
        'theta_amb': rng.choice(['20', '20', '23', '26', pick(rng, -5, 45)]),
        'Aut_ch': season,
        'id_encl': water_day,
    }


# A standard gas engine of 10 kW of heat on a winter day, with a burner that brings it to 20 kW.
BOTH = {
    'ind_condensation': 'standard', 'id_app_inte': 'with-burner', 'id_fougen': 'both', 'id_raccord_gnr': 'permanent', 'R_dim': '1', 'id_pos_gen': '1',
    'P_th_sup0': '10', 'P_th_sup100': '20', 'P_th_chp_min': '6', 'PCSI': '1.11', 'eta_th_sup0': '60', 'eta_el_sup0': '24', 'eta_th_sup100': '75', 'eta_el_sup100': '15',
    'Pw_aux_sup0': '140', 'Pw_aux_sup100': '190', 'phi_thstab_30': '256', 'Pw_aux_veille': '15',
    'Q_req_ecs': '2000', 'Q_req_ch': '6000', 'theta_aval_ecs': '55', 'theta_aval_ch': '40', 'theta_amb': '20', 'Aut_ch': '1', 'id_encl': '1',
}
ROOMS = {**BOTH, 'id_fougen': 'heating', 'Q_req_ecs': '0'}
ALONE = {**ROOMS, 'id_app_inte': 'without-burner', 'P_th_sup100': '0', 'eta_th_sup100': '60', 'eta_el_sup100': '24'}
SUMMER = {**BOTH, 'Aut_ch': '0', 'Q_req_ch': '0', 'theta_amb': '23'}
# Water at the temperature of the test, so that the engine has exactly 6 and 10 kW.
EXACT = {**ALONE, 'theta_aval_ch': '53.5'}
CONDENSING = {**BOTH, 'ind_condensation': 'condensing', 'eta_th_sup0': '88', 'eta_el_sup0': '9', 'eta_th_sup100': '91', 'eta_el_sup100': '6'}
REST = {**BOTH, 'Q_req_ecs': '0', 'Q_req_ch': '0'}

NAMED = {
    'rooms-and-hot-water': BOTH,
    'rooms-only': ROOMS,
    'engine-that-cycles': {**ROOMS, 'Q_req_ch': '3000'},
    'engine-and-burner': {**ROOMS, 'Q_req_ch': '15000'},
    'rooms-too-large-for-the-machine': {**ROOMS, 'Q_req_ch': '30000'},
    'engine-without-a-burner': {**ALONE, 'Q_req_ch': '8000'},
    'engine-without-a-burner-that-cycles': {**ALONE, 'Q_req_ch': '3000'},
    'engine-without-a-burner-too-weak': {**ALONE, 'Q_req_ch': '18000'},
    'exactly-at-the-least-power': {**EXACT, 'Q_req_ch': '6000'},
    'just-above-the-least-power': {**EXACT, 'Q_req_ch': '6001'},
    'exactly-at-full-power': {**EXACT, 'Q_req_ch': '10000'},
    'exactly-at-the-full-power-of-the-engine': {**ROOMS, 'theta_aval_ch': '53.5', 'eta_th_sup100': '66', 'Q_req_ch': '10000'},
    'engine-that-cannot-be-throttled': {**EXACT, 'P_th_chp_min': '10', 'Q_req_ch': '10000'},
    'engine-that-can-run-at-any-power': {**EXACT, 'P_th_chp_min': '0', 'Q_req_ch': '500'},
    'too-much-hot-water': {**BOTH, 'Q_req_ecs': '30000'},
    'too-much-hot-water-cooler-than-the-heating': {**BOTH, 'Q_req_ecs': '30000', 'theta_aval_ecs': '30', 'theta_aval_ch': '60'},
    'hot-water-leaves-too-little-for-the-rooms': {**BOTH, 'Q_req_ecs': '15000', 'Q_req_ch': '9000'},
    'hot-water-in-the-season-without-heating': {**BOTH, 'Q_req_ch': '0'},
    'hot-water-in-summer': {**SUMMER, 'Q_req_ecs': '7000'},
    'a-little-of-both': {**BOTH, 'Q_req_ecs': '1000', 'Q_req_ch': '1000'},
    'at-rest-in-the-season': REST,
    'at-rest-and-shut-off': {**REST, 'id_raccord_gnr': 'isolated'},
    'at-rest-in-summer': {**SUMMER, 'Q_req_ecs': '0'},
    'at-rest-for-rooms-only': {**ROOMS, 'Q_req_ch': '0'},
    'rooms-only-in-summer': {**ROOMS, 'Q_req_ch': '0', 'Aut_ch': '0'},
    'day-without-hot-water-in-summer': {**SUMMER, 'Q_req_ecs': '0', 'id_encl': '0'},
    'day-without-hot-water-in-winter': {**REST, 'id_encl': '0'},
    'water-heater-in-winter': {**BOTH, 'id_fougen': 'hot-water', 'Q_req_ch': '0', 'Q_req_ecs': '9000'},
    'water-heater-at-rest-in-winter': {**REST, 'id_fougen': 'hot-water'},
    'air-warmer-than-the-water': {**REST, 'id_pos_gen': '0', 'theta_amb': '45'},
    'air-as-warm-as-the-water': {**REST, 'theta_amb': '40'},
    'outside-the-heated-volume': {**BOTH, 'id_pos_gen': '0', 'theta_amb': '9'},
    'condensing-with-cool-water': {**CONDENSING, 'theta_aval_ecs': '35', 'theta_aval_ch': '30'},
    'condensing-that-would-exceed-the-fuel': {**CONDENSING, 'eta_th_sup0': '90', 'theta_aval_ecs': '20', 'theta_aval_ch': '20', 'Q_req_ch': '7000', 'Q_req_ecs': '1000'},
    'condensing-that-would-exceed-the-fuel-at-full-load': {**CONDENSING, 'theta_aval_ecs': '25', 'theta_aval_ch': '20', 'Q_req_ch': '30000'},
    'condensing-without-a-burner': {**CONDENSING, 'id_app_inte': 'without-burner', 'P_th_sup100': '0', 'eta_th_sup100': '88', 'eta_el_sup100': '9', 'Q_req_ch': '5500'},
    'two-machines': {**BOTH, 'R_dim': '2', 'Q_req_ecs': '4000', 'Q_req_ch': '12000'},
    'two-machines-too-weak': {**ROOMS, 'R_dim': '2', 'Q_req_ch': '50000'},
    'all-of-the-fuel-used': {**EXACT, 'eta_el_sup0': '40', 'Q_req_ch': '8000'},
    'all-of-the-fuel-used-with-the-burner': {**ROOMS, 'theta_aval_ch': '70', 'eta_el_sup100': '25', 'Q_req_ch': '20000'},
    'no-electricity-at-all': {**EXACT, 'eta_el_sup0': '0', 'eta_el_sup100': '0', 'Pw_aux_sup0': '0', 'Pw_aux_sup100': '0', 'Pw_aux_veille': '0', 'phi_thstab_30': '0', 'Q_req_ch': '8000'},
    'refused-no-machine': {**BOTH, 'R_dim': '0'},
    'refused-half-a-machine': {**BOTH, 'R_dim': '1.5'},
    'refused-engine-without-power': {**BOTH, 'P_th_sup0': '0', 'P_th_chp_min': '0'},
    'refused-burner-without-power': {**BOTH, 'P_th_sup100': '10'},
    'refused-least-power-above-full-power': {**BOTH, 'P_th_chp_min': '10.1'},
    'refused-negative-least-power': {**BOTH, 'P_th_chp_min': '-1'},
    'refused-fuel-without-heating-value': {**BOTH, 'PCSI': '0'},
    'refused-more-than-the-fuel': {**BOTH, 'eta_el_sup0': '40.1'},
    'refused-more-than-the-fuel-with-the-burner': {**BOTH, 'eta_el_sup100': '25.1'},
    'refused-no-heat': {**BOTH, 'eta_th_sup0': '0'},
    'refused-no-heat-with-the-burner': {**BOTH, 'eta_th_sup100': '0'},
    'refused-negative-electricity': {**BOTH, 'eta_el_sup0': '-1'},
    'refused-negative-electricity-with-the-burner': {**BOTH, 'eta_el_sup100': '-1'},
    'refused-negative-auxiliaries': {**BOTH, 'Pw_aux_sup0': '-1'},
    'refused-negative-auxiliaries-with-the-burner': {**BOTH, 'Pw_aux_sup100': '-1'},
    'refused-negative-standby': {**BOTH, 'Pw_aux_veille': '-1'},
    'refused-negative-loss': {**BOTH, 'phi_thstab_30': '-1'},
    'refused-half-inside': {**BOTH, 'id_pos_gen': '0.5'},
    'refused-half-a-season': {**BOTH, 'Aut_ch': '0.5'},
    'refused-half-a-day': {**BOTH, 'id_encl': '0.5'},
    'refused-negative-hot-water': {**BOTH, 'Q_req_ecs': '-10'},
    'refused-negative-demand': {**BOTH, 'Q_req_ch': '-10'},
    'refused-hot-water-on-a-day-without': {**BOTH, 'id_encl': '0'},
    'refused-hot-water-from-a-machine-for-rooms': {**ROOMS, 'Q_req_ecs': '100'},
    'refused-heating-outside-the-season': {**SUMMER, 'Q_req_ch': '100'},
    'refused-heating-from-a-water-heater': {**BOTH, 'id_fougen': 'hot-water'},
    'refused-no-efficiency-left': {**ALONE, 'ind_condensation': 'condensing', 'eta_th_sup0': '5', 'theta_aval_ch': '60'},
    'refused-no-efficiency-left-with-the-burner': {**ROOMS, 'ind_condensation': 'condensing', 'eta_th_sup100': '5', 'theta_aval_ch': '75'},
    'refused-no-power-for-hot-water': {**ALONE, 'ind_condensation': 'condensing', 'eta_th_sup0': '5', 'theta_aval_ch': '30', 'theta_aval_ecs': '60'},
}

AT_THE_LIMIT = {
    'marche: charge <= P_max_chp / P_max -> charge < P_max_chp / P_max': 'Both formulas give the engine at full load there.',
    'fx_chp: P_max_chp <= P_min_chp -> P_max_chp < P_min_chp': 'With equal powers no load is above the least and not above the full power of the engine, so it never runs in this way.',
    'appel: Q_req_ecs > 0 -> Q_req_ecs >= 0': 'Where it would count, the machine also heats rooms in its season, and is called for that.',
    'domain: P_th_sup0 > 0 -> P_th_sup0 >= 0': 'Refused either way: the load is divided by it.',
    'domain: PCSI > 0 -> PCSI >= 0': 'Refused either way: the fuel is divided by it.',
    'domain: eta_th_sup0 > 0 -> eta_th_sup0 >= 0': 'Refused either way: the power is divided by it.',
    'domain: eta_th_sup100 > 0 -> eta_th_sup100 >= 0': 'Refused either way: the power is divided by it.',
    'domain: eta_th_sup0_h > 0 -> eta_th_sup0_h >= 0': 'Refused either way: the electricity is divided by it.',
    'domain: eta_th_sup100_h > 0 -> eta_th_sup100_h >= 0': 'Refused either way: the electricity is divided by it.',
    'domain: P_max_ecs > 0 -> P_max_ecs >= 0': 'Refused either way: the time for hot water is divided by it.',
    'domain: P_max_ch > 0 -> P_max_ch >= 0': 'Refused either way: the load of heating is divided by it.',
}
