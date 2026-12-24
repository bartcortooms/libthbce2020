from samples import pick


def draw(rng):
    loop = '0' if rng.random() < 0.15 else pick(rng, 50, 3000, 0)
    draws = '0' if rng.random() < 0.4 else pick(rng, 100, 12000, 0)
    back = pick(rng, 45, 55, 1)
    return {'Q_rechauf_boucle': loop, 'Q_req_ECS': str(float(loop) + float(draws)), 'Nb_assembl': rng.choice(['1', '1', '2', '3']),
            'Q_report_puisage': '0' if draws == '0' or rng.random() < 0.6 else pick(rng, 10, 5000, 0),
            'theta_retour_boucle': back, 'Is_retour_boucle_separe': rng.choice(['0', '1']), 'V_z': pick(rng, 50, 750, 0),
            't_puis': pick(rng, 0.05, 1, 2), 'Pw_circ_prim_RB': rng.choice(['0', pick(rng, 20, 150, 0)]),
            'W_circ_prim_puis': '0' if draws == '0' else pick(rng, 0, 80, 1),
            'theta_b4_before': pick(rng, 40, 70, 1), 'nbh_suite_1': rng.choice(['0', '0', '3', '11', '12', '13'])}


HOUR = {'Q_rechauf_boucle': '400', 'Q_req_ECS': '4400', 'Nb_assembl': '1', 'Q_report_puisage': '0', 'theta_retour_boucle': '50',
        'Is_retour_boucle_separe': '1', 'V_z': '400', 't_puis': '0.4', 'Pw_circ_prim_RB': '60', 'W_circ_prim_puis': '20',
        'theta_b4_before': '60', 'nbh_suite_1': '0'}
QUIET = {**HOUR, 'Q_req_ECS': '400', 'W_circ_prim_puis': '0'}

NAMED = {
    'connection-of-its-own': HOUR,
    'same-connection-as-the-draws': {**HOUR, 'Is_retour_boucle_separe': '0'},
    'nobody-draws': QUIET,
    'two-tanks-share-the-loop': {**HOUR, 'Nb_assembl': '2'},
    'draws-left-heat-over': {**HOUR, 'Q_report_puisage': '900', 'nbh_suite_1': '3'},
    'too-little-in-the-upper-zone': {**HOUR, 'theta_b4_before': '50.5'},
    'as-cool-as-the-return': {**HOUR, 'theta_b4_before': '50'},
    'colder-than-the-return': {**HOUR, 'theta_b4_before': '45'},
    'no-loop': {**HOUR, 'Q_rechauf_boucle': '0', 'Q_req_ECS': '4000'},
    'no-loop-and-heat-owed': {**HOUR, 'Q_rechauf_boucle': '0', 'Q_req_ECS': '4000', 'Q_report_puisage': '700'},
    'coil-without-a-pump': {**HOUR, 'Pw_circ_prim_RB': '0', 'W_circ_prim_puis': '0'},
    'draws-all-hour': {**HOUR, 't_puis': '1'},
    'twelfth-hour-on-end': {**QUIET, 'theta_b4_before': '45', 'nbh_suite_1': '11'},
    'thirteenth-hour-on-end': {**QUIET, 'theta_b4_before': '45', 'nbh_suite_1': '12'},
    'no-draw-time': {**HOUR, 't_puis': '0'},
    'refused-loop-that-gives-heat': {**HOUR, 'Q_rechauf_boucle': '-1'},
    'refused-negative-rest': {**HOUR, 'Q_report_puisage': '-1'},
    'refused-loop-that-asks-more-than-all': {**HOUR, 'Q_req_ECS': '399'},
    'refused-no-tank': {**HOUR, 'Nb_assembl': '0'},
    'refused-half-a-tank': {**HOUR, 'Nb_assembl': '1.5'},
    'refused-empty-zone': {**HOUR, 'V_z': '0'},
    'refused-negative-time': {**HOUR, 't_puis': '-0.1'},
    'refused-more-than-an-hour': {**HOUR, 't_puis': '1.1'},
    'refused-half-a-connection': {**HOUR, 'Is_retour_boucle_separe': '0.5'},
    'refused-pump-that-gives-power': {**HOUR, 'Pw_circ_prim_RB': '-1'},
    'refused-draws-that-give-electricity': {**HOUR, 'W_circ_prim_puis': '-1'},
    'refused-negative-count': {**HOUR, 'nbh_suite_1': '-1'},
    'warm-again-after-thirteen-hours': {**QUIET, 'nbh_suite_1': '13'},
}
