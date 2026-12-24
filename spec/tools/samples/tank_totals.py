from samples import pick


def draw(rng):
    number = rng.choice([1, 1, 1, 2, 4])
    left = 0 if rng.random() < 0.4 else rng.randint(20, 3000)
    given = 0 if rng.random() < 0.15 else rng.randint(50, 5000)
    used = 0 if rng.random() < 0.3 else rng.randint(50, 3000)
    use, energy = rng.choice(['heating', 'heating', 'hot-water', 'both', 'both']), rng.choice(['electricity', 'electricity', 'other'])
    left_ch = 0 if rng.random() < 0.4 else rng.randint(20, 3000)
    asked_ch = number * left_ch + (0 if rng.random() < 0.15 else rng.randint(50, 6000))
    if use == 'heating' or rng.random() < 0.1:
        left = given = 0
    if use == 'hot-water' or rng.random() < 0.1:
        left_ch = asked_ch = 0
    return {
        'id_fou_sto': use, 'id_engen': energy, 'theta_c_base': rng.choice(['55', '55', '45', '60']),
        'Q_req_CH': str(asked_ch), 'Q_w_sto_unit_report_ch': str(left_ch), 'phi_vc_base': str(rng.choice((0, 0, rng.randint(5, 300)))),
        'Q_req_ECS': str(number * left + given),
        'Nb_assembl': str(number),
        'Q_w_sto_unit_report': str(left),
        'Q_cons': str(used),
        'W_circ_prim': '0' if use == 'heating' or rng.random() < 0.6 else str(rng.randint(1, 60)),
        'W_circ_prim_ch': '0' if use == 'hot-water' or rng.random() < 0.6 else str(rng.randint(1, 60)),
        'W_aux_pro': str(rng.choice((0, 0, used, rng.randint(0, min(used, 90))))),
        'phi_pertes': pick(rng, -5, 120),
        'Id_pos_gen': rng.choice('01'),
        'theta_b4': pick(rng, 40, 65),
        'nbh_report_e_1': str(rng.choice([0, 23, 24, rng.randint(1, 60)])),
        'nbh_temp_sto_insuff_1': str(rng.choice([0, 166, 167, 168, rng.randint(1, 200)])),
    }


ORDINARY = {'id_fou_sto': 'hot-water', 'id_engen': 'electricity', 'theta_c_base': '55', 'Q_req_CH': '0', 'Q_w_sto_unit_report_ch': '0', 'phi_vc_base': '0',
            'Q_req_ECS': '1500', 'Nb_assembl': '1', 'Q_w_sto_unit_report': '0', 'Q_cons': '1800', 'W_aux_pro': '0', 'W_circ_prim': '0', 'W_circ_prim_ch': '0', 'phi_pertes': '56', 'Id_pos_gen': '1',
            'theta_b4': '55', 'nbh_report_e_1': '3', 'nbh_temp_sto_insuff_1': '5'}

BUFFER = {**ORDINARY, 'id_fou_sto': 'heating', 'theta_c_base': '45', 'Q_req_ECS': '0', 'Q_req_CH': '4000', 'theta_b4': '45', 'Q_cons': '1300', 'W_aux_pro': '30'}
BOTH = {**ORDINARY, 'id_fou_sto': 'both', 'theta_c_base': '60', 'Q_req_ECS': '1000', 'Q_req_CH': '3000', 'theta_b4': '60', 'Q_cons': '1600'}
BOILER = {'id_engen': 'other', 'Q_cons': '4800', 'W_aux_pro': '60', 'phi_vc_base': '150'}

NAMED = {
    'pump-of-an-exchanger': {**ORDINARY, 'W_circ_prim': '12'},
    'pumps-of-two-tanks-for-both': {**BOTH, 'Nb_assembl': '2', 'W_circ_prim': '12'},
    'pump-beside-a-boiler': {**BOTH, **BOILER, 'W_circ_prim': '12'},
    'pump-of-an-exchanger-for-the-rooms': {**BUFFER, 'W_circ_prim_ch': '45'},
    'pumps-for-the-rooms-and-the-hot-water-with-two-tanks': {**BOTH, 'Nb_assembl': '2', 'W_circ_prim': '12', 'W_circ_prim_ch': '45'},
    'pump-for-the-rooms-beside-a-boiler': {**BUFFER, **BOILER, 'W_circ_prim_ch': '45'},
    'refused-negative-pump': {**ORDINARY, 'W_circ_prim': '-1'},
    'refused-negative-pump-for-the-rooms': {**BUFFER, 'W_circ_prim_ch': '-1'},
    'refused-pump-for-the-rooms-of-a-tank-for-hot-water': {**ORDINARY, 'W_circ_prim_ch': '45'},
    'refused-pump-of-a-buffer': {**BUFFER, 'W_circ_prim': '12'},
    'buffer-with-a-heat-pump': BUFFER,
    'buffer-that-leaves-a-rest': {**BUFFER, 'Q_w_sto_unit_report_ch': '700', 'theta_b4': '36'},
    'buffer-that-gives-nothing': {**BUFFER, 'Q_w_sto_unit_report_ch': '4000', 'theta_b4': '30'},
    'buffer-in-summer': {**BUFFER, 'Q_req_CH': '0'},
    'two-buffers-with-a-rest': {**BUFFER, 'Nb_assembl': '2', 'Q_w_sto_unit_report_ch': '600'},
    'buffer-with-a-boiler': {**BUFFER, **BOILER},
    'two-buffers-with-a-boiler-each': {**BUFFER, **BOILER, 'Nb_assembl': '2'},
    'tank-for-both': BOTH,
    'tank-for-both-with-two-rests': {**BOTH, 'Q_w_sto_unit_report': '200', 'Q_w_sto_unit_report_ch': '500'},
    'tank-for-both-with-a-boiler': {**BOTH, **BOILER},
    'tank-for-both-in-summer': {**BOTH, 'Q_req_CH': '0'},
    'tank-for-both-without-hot-water': {**BOTH, 'Q_req_ECS': '0'},
    'tank-for-both-without-any-demand': {**BOTH, 'Q_req_ECS': '0', 'Q_req_CH': '0'},
    'hot-water-with-a-boiler': {**ORDINARY, **BOILER},
    'fuel-heater-that-uses-less-fuel-than-electricity': {**BUFFER, 'id_engen': 'other', 'Q_cons': '0', 'W_aux_pro': '20'},
    'buffer-warmer-than-its-setpoint-and-below-55': {**BUFFER, 'theta_b4': '46'},
    'tank-for-both-below-its-setpoint': {**BOTH, 'theta_b4': '57'},
    'refused-hot-water-from-a-buffer': {**BUFFER, 'Q_req_ECS': '10'},
    'refused-heating-from-a-tank-for-hot-water': {**ORDINARY, 'Q_req_CH': '10'},
    'refused-more-left-than-asked-for-the-heating': {**BUFFER, 'Q_w_sto_unit_report_ch': '4001'},
    'refused-negative-rest-of-the-heating': {**BUFFER, 'Q_w_sto_unit_report_ch': '-1'},
    'heater-that-takes-heat-from-the-rooms': {**BUFFER, 'phi_vc_base': '-1500'},
    'refused-negative-fuel': {**BUFFER, 'id_engen': 'other', 'Q_cons': '-1', 'W_aux_pro': '0'},
    'refused-negative-demand': {**BOTH, 'Q_req_ECS': '-1'},
    'refused-negative-heating': {**BOTH, 'Q_req_CH': '-1'},
    'ordinary-hour': ORDINARY,
    'hour-without-demand': {**ORDINARY, 'Q_req_ECS': '0', 'Q_cons': '0', 'theta_b4': '54'},
    'part-of-the-demand-left': {**ORDINARY, 'Q_w_sto_unit_report': '400', 'theta_b4': '50'},
    'nothing-given': {**ORDINARY, 'Q_w_sto_unit_report': '1500', 'theta_b4': '50'},
    'three-tanks-with-a-rest': {**ORDINARY, 'Nb_assembl': '3', 'Q_w_sto_unit_report': '200', 'theta_b4': '50'},
    'two-cold-tanks-that-give-nothing': {**ORDINARY, 'Nb_assembl': '2', 'Q_w_sto_unit_report': '750', 'theta_b4': '30'},
    'tank-in-a-garage': {**ORDINARY, 'Id_pos_gen': '0'},
    'room-warmer-than-the-tank': {**ORDINARY, 'phi_pertes': '-4'},
    '24-hours-with-a-rest': {**ORDINARY, 'Q_w_sto_unit_report': '100', 'nbh_report_e_1': '23'},
    '25-hours-with-a-rest': {**ORDINARY, 'Q_w_sto_unit_report': '100', 'nbh_report_e_1': '24'},
    'warning-stays-after-the-water-is-back': {**ORDINARY, 'nbh_report_e_1': '25'},
    'cool-for-167-hours': {**ORDINARY, 'theta_b4': '54', 'nbh_temp_sto_insuff_1': '166'},
    'cool-for-168-hours': {**ORDINARY, 'theta_b4': '54', 'nbh_temp_sto_insuff_1': '167'},
    'cool-for-169-hours': {**ORDINARY, 'theta_b4': '54', 'nbh_temp_sto_insuff_1': '168'},
    'warm-again-after-a-week': {**ORDINARY, 'nbh_temp_sto_insuff_1': '200'},
    # A machine with 30 W at rest: 30 of the 530 Wh. Three tanks use 3 × 530 = 1590
    'heat-pump': {**ORDINARY, 'Q_cons': '530', 'W_aux_pro': '30'},
    'three-tanks-with-a-heat-pump-each': {**ORDINARY, 'Nb_assembl': '3', 'Q_cons': '530', 'W_aux_pro': '30'},
    'heat-pump-at-rest': {**ORDINARY, 'Nb_assembl': '2', 'Q_req_ECS': '0', 'Q_cons': '30', 'W_aux_pro': '30', 'theta_b4': '55'},
    'refused-negative-auxiliaries': {**ORDINARY, 'W_aux_pro': '-1'},
    # A heat pump that made hot water without the tank for a quarter of the hour, and then rested.
    'heat-pump-that-rests-for-a-part-of-the-hour': {**BUFFER, 'Q_req_CH': '0', 'Q_cons': '30', 'W_aux_pro': '40'},
    'refused-no-tank': {**ORDINARY, 'Nb_assembl': '0'},
    'refused-one-tank-and-a-half': {**ORDINARY, 'Nb_assembl': '1.5'},
    'refused-position-2': {**ORDINARY, 'Id_pos_gen': '2'},
    'refused-more-left-than-asked': {**ORDINARY, 'Q_w_sto_unit_report': '1501'},
    'refused-negative-rest': {**ORDINARY, 'Q_w_sto_unit_report': '-1'},
    'refused-negative-electricity': {**ORDINARY, 'Q_cons': '-1'},
    'refused-half-an-hour-with-a-rest': {**ORDINARY, 'nbh_report_e_1': '3.5'},
    'refused-half-a-cool-hour': {**ORDINARY, 'nbh_temp_sto_insuff_1': '5.5'},
    'refused-negative-hours-with-a-rest': {**ORDINARY, 'nbh_report_e_1': '-1'},
    'refused-negative-cool-hours': {**ORDINARY, 'nbh_temp_sto_insuff_1': '-1'},
}

AT_THE_LIMIT = {}
