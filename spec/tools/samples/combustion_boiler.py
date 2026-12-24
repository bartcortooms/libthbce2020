from samples import pick


def draw(rng):
    power = rng.choice([10, 22, 24, 30])
    use = rng.choice(['heating', 'hot-water', 'both', 'both', 'both', 'both'])
    season, water_day = rng.choice(['0', '1', '1']), rng.choice(['0', '1', '1', '1', '1'])

    def demand():
        # Nothing, a little, between part load and full load, or too much.
        return rng.choice(['0', pick(rng, 50, 3000, 0), pick(rng, 50, 3000, 0), pick(rng, 300 * power, 900 * power, 0), pick(rng, 1200 * power, 1800 * power, 0)])
    return {
        'type_chaudiere': rng.choice(['classic', 'condensing', 'wood']),
        'id_fougen': use,
        'R_dim': rng.choice(['1', '1', '2']),
        'id_pos_gen': rng.choice(['0', '1', '1']),
        'id_pertes_parois': rng.choice(['no-fan', 'fan', 'flue-damper']),
        'P_ngen': str(power),
        'P_int': str(round(0.3 * power, 2)),
        'PCSI': rng.choice(['1.11', '1.11', '1.09', '1.08', '1.07']),
        'R_pn': pick(rng, 78, 91),
        'R_pint': pick(rng, 82, 99),
        'Q_po_30': pick(rng, 30, 300, 0),
        'Wveille': pick(rng, 2, 25, 0),
        'Waux_nom': pick(rng, 80, 200, 0),
        'Waux_int': pick(rng, 26, 60, 0),
        'Q_req_ecs': demand() if use != 'heating' and water_day == '1' else '0',
        'Q_req_ch': demand() if use != 'hot-water' and season == '1' else '0',
        'theta_aval_ecs': rng.choice(['55', pick(rng, 25, 75)]),
        'theta_aval_ch': rng.choice(['35', pick(rng, 25, 75)]),
        'theta_amb': rng.choice(['20', '20', '23', '26', pick(rng, -5, 45)]),
        'Aut_ch': season,
        'id_encl': water_day,
        'R_fonctecs_1': rng.choice(['0', pick(rng, 0.01, 0.5, 2)]),
        'Q_fou_ch_1': rng.choice(['0', pick(rng, 100, 4000, 0)]),
        'theta_aval_cr_ecs_1': rng.choice(['55', pick(rng, 40, 75)]),
        'theta_aval_cr_ch_1': rng.choice(['40', pick(rng, 40, 75)]),
    }


# A certified condensing gas boiler for both uses, on a winter day. Its power P_int is 6000 W with water of 33 °C.
BOTH = {
    'type_chaudiere': 'condensing', 'id_fougen': 'both', 'R_dim': '1', 'id_pos_gen': '1', 'id_pertes_parois': 'fan',
    'P_ngen': '20', 'P_int': '6', 'PCSI': '1.11', 'R_pn': '88', 'R_pint': '96', 'Q_po_30': '90', 'Wveille': '4', 'Waux_nom': '100', 'Waux_int': '30',
    'Q_req_ecs': '1200', 'Q_req_ch': '2500', 'theta_aval_ecs': '55', 'theta_aval_ch': '40', 'theta_amb': '20', 'Aut_ch': '1', 'id_encl': '1',
    'R_fonctecs_1': '0.1', 'Q_fou_ch_1': '1800', 'theta_aval_cr_ecs_1': '55', 'theta_aval_cr_ch_1': '42',
}
ROOMS = {**BOTH, 'id_fougen': 'heating', 'Q_req_ecs': '0', 'R_fonctecs_1': '0'}
SUMMER = {**BOTH, 'Aut_ch': '0', 'Q_req_ch': '0', 'theta_amb': '23', 'Q_fou_ch_1': '0'}
# Equal temperatures of test and use, so that the powers are exactly 20 and 6 kW.
EXACT = {**ROOMS, 'R_pint': '80', 'theta_aval_ch': '70', 'R_pn': '80'}
UNUSUAL = {**ROOMS, 'R_pn': '95', 'R_pint': '99.5', 'theta_aval_ch': '30'}

# A pellet boiler. Its water is never colder than 70 °C.
PELLETS = {**BOTH, 'type_chaudiere': 'wood', 'P_ngen': '15', 'P_int': '4.5', 'PCSI': '1.08', 'R_pn': '86.4', 'R_pint': '84.2', 'Q_po_30': '180', 'Wveille': '8', 'Waux_nom': '110', 'Waux_int': '60', 'theta_aval_cr_ecs_1': '70', 'theta_aval_cr_ch_1': '70'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'pellet-boiler': PELLETS,
    'pellet-boiler-for-rooms-only-with-warmer-water': {**PELLETS, 'id_fougen': 'heating', 'Q_req_ecs': '0', 'R_fonctecs_1': '0', 'theta_aval_ch': '80', 'Q_req_ch': '9000'},
    'pellet-boiler-at-rest': {**PELLETS, 'Q_req_ecs': '0', 'Q_req_ch': '0'},
    'rooms-and-hot-water': BOTH,
    'default-boiler-of-22-kW': {**BOTH, 'P_ngen': '22', 'P_int': '6.6', 'R_pn': '85.89', 'R_pint': '94', 'Q_po_30': '256', 'Wveille': '20', 'Waux_nom': '198', 'Waux_int': '37'},
    'rooms-only': ROOMS,
    'rooms-between-part-load-and-full-load': {**ROOMS, 'Q_req_ch': '12000'},
    'rooms-too-large-for-the-boiler': {**ROOMS, 'Q_req_ch': '26000'},
    'rooms-exactly-at-full-load': {**EXACT, 'Q_req_ch': '20000'},
    'hot-water-exactly-at-part-load': {**SUMMER, 'type_chaudiere': 'classic', 'theta_aval_ecs': '40', 'Q_req_ecs': '6000'},
    'rooms-exactly-at-part-load': {**ROOMS, 'type_chaudiere': 'classic', 'Q_req_ch': '6000'},
    'cool-floor-below-the-lowest-temperature': {**ROOMS, 'theta_aval_ch': '27'},
    'classic-boiler-below-its-lowest-temperature': {**ROOMS, 'type_chaudiere': 'classic', 'theta_aval_ch': '30'},
    'hot-water-in-summer': SUMMER,
    'much-hot-water-in-summer': {**SUMMER, 'Q_req_ecs': '9000'},
    'too-much-hot-water-in-winter': {**BOTH, 'Q_req_ecs': '30000'},
    'hot-water-takes-exactly-the-whole-hour': {**BOTH, 'theta_aval_ecs': '70', 'Q_req_ecs': '20000'},
    'hot-water-leaves-too-little-for-the-rooms': {**BOTH, 'Q_req_ecs': '15000', 'Q_req_ch': '9000'},
    'rest-after-hot-water-in-the-same-hour': {**BOTH, 'Q_req_ch': '0'},
    'rest-after-heating': {**BOTH, 'Q_req_ecs': '0', 'Q_req_ch': '0'},
    'rest-after-hot-water-in-the-hour-before': {**BOTH, 'Q_req_ecs': '0', 'Q_req_ch': '0', 'Q_fou_ch_1': '0'},
    'rest-after-rest': {**BOTH, 'Q_req_ecs': '0', 'Q_req_ch': '0', 'Q_fou_ch_1': '0', 'R_fonctecs_1': '0'},
    'summer-rest-after-hot-water': {**SUMMER, 'Q_req_ecs': '0'},
    'summer-rest-after-rest': {**SUMMER, 'Q_req_ecs': '0', 'R_fonctecs_1': '0'},
    'first-hour-of-summer': {**SUMMER, 'Q_req_ecs': '0', 'Q_fou_ch_1': '1800', 'R_fonctecs_1': '0'},
    'rooms-only-in-summer': {**ROOMS, 'Aut_ch': '0', 'Q_req_ch': '0'},
    'day-without-hot-water': {**SUMMER, 'Q_req_ecs': '0', 'id_encl': '0'},
    'water-heater-only-in-winter': {**BOTH, 'id_fougen': 'hot-water', 'Q_req_ch': '0', 'Q_fou_ch_1': '0'},
    'rest-without-a-fan': {**BOTH, 'Q_req_ecs': '0', 'Q_req_ch': '0', 'id_pertes_parois': 'no-fan'},
    'rest-with-a-damper': {**BOTH, 'Q_req_ecs': '0', 'Q_req_ch': '0', 'id_pertes_parois': 'flue-damper'},
    'outside-the-heated-volume': {**BOTH, 'id_pos_gen': '0', 'theta_amb': '9'},
    'air-warmer-than-the-water': {**SUMMER, 'id_pos_gen': '0', 'theta_amb': '41', 'theta_aval_ecs': '35', 'theta_aval_cr_ecs_1': '35'},
    'two-boilers': {**BOTH, 'R_dim': '2', 'Q_req_ecs': '2400', 'Q_req_ch': '5000'},
    'two-boilers-too-weak': {**ROOMS, 'R_dim': '2', 'Q_req_ch': '50000'},
    'efficiency-that-would-exceed-100': UNUSUAL,
    'water-of-100-degrees': {**BOTH, 'theta_aval_ecs': '100', 'theta_aval_ch': '100', 'theta_aval_cr_ecs_1': '100', 'theta_aval_cr_ch_1': '100'},
    'hour-before-taken-by-hot-water': {**BOTH, 'Q_req_ecs': '0', 'Q_req_ch': '0', 'Q_fou_ch_1': '0', 'R_fonctecs_1': '1'},
    'boiler-without-losses-at-rest-or-electricity': {**BOTH, 'Q_po_30': '0', 'Wveille': '0', 'Waux_nom': '0', 'Waux_int': '0'},
    'rest-without-standby-electricity': {**BOTH, 'Q_req_ecs': '0', 'Q_req_ch': '0', 'Wveille': '0'},
    'part-load-power-above-full-power': {**BOTH, 'P_ngen': '10', 'P_int': '9.5', 'R_pn': '20', 'R_pint': '90', 'Q_req_ecs': '0', 'Q_req_ch': '12000', 'theta_aval_ch': '100', 'theta_aval_ecs': '100'},
    'refused-water-above-100-degrees': {**BOTH, 'theta_aval_ch': '101'},
    'refused-hot-water-above-100-degrees': {**BOTH, 'theta_aval_ecs': '101'},
    'refused-past-water-above-100-degrees': {**BOTH, 'theta_aval_cr_ch_1': '101'},
    'refused-past-hot-water-above-100-degrees': {**BOTH, 'theta_aval_cr_ecs_1': '101'},
    'refused-heating-outside-the-season': {**SUMMER, 'Q_req_ch': '100'},
    'refused-hot-water-from-a-boiler-for-rooms': {**ROOMS, 'Q_req_ecs': '100'},
    'refused-heating-from-a-water-heater': {**BOTH, 'id_fougen': 'hot-water'},
    'refused-hot-water-on-a-day-without': {**BOTH, 'id_encl': '0'},
    'refused-negative-demand': {**BOTH, 'Q_req_ch': '-10'},
    'refused-negative-hot-water': {**BOTH, 'Q_req_ecs': '-10'},
    'refused-no-boiler': {**BOTH, 'R_dim': '0'},
    'refused-boiler-without-power': {**BOTH, 'P_ngen': '0'},
    'refused-part-load-power-of-0': {**BOTH, 'P_int': '0'},
    'refused-part-load-power-equal-to-full-power': {**BOTH, 'P_int': '20'},
    'refused-efficiency-of-100': {**BOTH, 'R_pint': '100'},
    'refused-full-load-efficiency-of-100': {**BOTH, 'R_pn': '100'},
    'refused-efficiency-of-0': {**BOTH, 'R_pn': '0', 'theta_aval_ecs': '50'},
    'refused-part-load-efficiency-of-0': {**BOTH, 'R_pint': '0', 'theta_aval_ecs': '30', 'theta_aval_ch': '30'},
    'refused-no-power-left-for-hot-water': {**BOTH, 'R_pint': '4.4'},
    'refused-no-full-power-left-for-hot-water': {**BOTH, 'R_pn': '2', 'theta_aval_ecs': '80'},
    'refused-no-power-left-for-heating': {**BOTH, 'R_pint': '4.4', 'theta_aval_ecs': '30', 'theta_aval_ch': '55'},
    'refused-no-full-power-left-for-heating': {**BOTH, 'R_pn': '2', 'theta_aval_ch': '80'},
    'refused-more-than-an-hour': {**BOTH, 'R_fonctecs_1': '1.1'},
    'refused-less-than-nothing': {**BOTH, 'R_fonctecs_1': '-0.1'},
    'refused-negative-past': {**BOTH, 'Q_fou_ch_1': '-1'},
    'refused-negative-loss': {**BOTH, 'Q_po_30': '-1'},
    'refused-negative-electricity': {**BOTH, 'Wveille': '-1'},
    'refused-fuel-without-heating-value': {**BOTH, 'PCSI': '0'},
}

AT_THE_LIMIT = {
    'allure_ecs: Q_fouact_ecs <= P_th_int_ecs * t_h -> Q_fouact_ecs < P_th_int_ecs * t_h': 'Both formulas give the losses and the electricity of part load there.',
    'allure_ch: Q_fouact_ch <= P_th_int_ch * t_ch -> Q_fouact_ch < P_th_int_ch * t_ch': 'The same for heating.',
    'appel_ch: R_puisdispo > 0 -> R_puisdispo >= 0': 'Without time left for heating, its heat, losses and electricity are 0 either way.',
    'domain: R_dim > 0 -> R_dim >= 0': 'Refused either way: the demand is divided by it.',
    'domain: P_ngen > 0 -> P_ngen >= 0': 'Refused either way: P_int must be above 0 and below P_ngen.',
    'domain: PCSI > 0 -> PCSI >= 0': 'Refused either way: the fuel is divided by it.',
    'domain: R_pn > 0 -> R_pn >= 0': 'Refused either way: the power is divided by it.',
    'domain: R_pint > 0 -> R_pint >= 0': 'Refused either way: the power is divided by it.',
    'domain: R_pn_ecs > 0 -> R_pn_ecs >= 0': 'Refused either way: the loss is divided by it.',
    'domain: R_pint_ecs > 0 -> R_pint_ecs >= 0': 'Refused either way: the loss is divided by it.',
    'domain: R_pn_ch > 0 -> R_pn_ch >= 0': 'Refused either way: the loss is divided by it.',
    'domain: R_pint_ch > 0 -> R_pint_ch >= 0': 'Refused either way: the loss is divided by it.',
}
