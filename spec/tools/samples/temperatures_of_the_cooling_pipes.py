from samples import pick

FLOW = ('continuous', 'intermittent', 'variable')
CONTROL = ('constant-departure', 'constant-return')
PUMP = ('none', 'constant-speed', 'constant-pressure', 'reduced-pressure')


def draw(rng):
    count = rng.choice((1, 1, 1, 2, 3))
    off = rng.random() < 0.12
    return {
        'Q_sys_fr_em': ['0' if off else pick(rng, -6000 / count, -1, 0) for _ in range(count)],
        'theta_i_mean': pick(rng, 20, 30),
        'id_debit_fr': rng.choice(FLOW), 'id_gest_fr': rng.choice(CONTROL), 'id_circ_fr': rng.choice((*PUMP, *PUMP[2:])),
        'theta_dep_dim_fr': pick(rng, 5, 20), 'theta_ret_dim_fr': pick(rng, 10, 24), 'dtheta_em_dim_fr': pick(rng, -8, -2),
        'q_nom_fr': pick(rng, 0.1, 1.5, 2), 'q_resid': rng.choice(('0', pick(rng, 0.02, 0.5, 2))),
        'id_fonction_dp': 'cooling', 'id_type_dp': rng.choice(('collective', 'individual')),
    }


FAN_COILS = {
    'Q_sys_fr_em': ['-2500'], 'theta_i_mean': '26', 'id_debit_fr': 'variable', 'id_gest_fr': 'constant-departure', 'id_circ_fr': 'constant-pressure',
    'theta_dep_dim_fr': '7', 'theta_ret_dim_fr': '12', 'dtheta_em_dim_fr': '-5', 'q_nom_fr': '0.6', 'q_resid': '0.05',
    'id_fonction_dp': 'cooling', 'id_type_dp': 'collective',
}
FLOOR = {**FAN_COILS, 'theta_dep_dim_fr': '18', 'theta_ret_dim_fr': '21', 'dtheta_em_dim_fr': '-3', 'q_nom_fr': '0.8', 'id_debit_fr': 'continuous', 'id_circ_fr': 'constant-speed'}
SMALL = {**FAN_COILS, 'Q_sys_fr_em': ['-200']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'fan-coils-with-variable-flow': FAN_COILS,
    'cooled-floor-with-constant-flow': FLOOR,
    'intermittent': {**FAN_COILS, 'id_debit_fr': 'intermittent', 'id_circ_fr': 'constant-speed'},
    'intermittent-above-the-design-power': {**FAN_COILS, 'id_debit_fr': 'intermittent', 'Q_sys_fr_em': ['-7000']},
    'constant-return': {**FLOOR, 'id_gest_fr': 'constant-return'},
    'constant-return-with-variable-flow': {**SMALL, 'id_gest_fr': 'constant-return'},
    'no-demand': {**FAN_COILS, 'Q_sys_fr_em': ['0']},
    'no-demand-with-constant-return': {**FLOOR, 'Q_sys_fr_em': ['0'], 'id_gest_fr': 'constant-return'},
    'no-emitters': {**FAN_COILS, 'Q_sys_fr_em': []},
    'lowest-flow-reached': SMALL,
    'without-a-lowest-flow': {**SMALL, 'q_resid': '0'},
    'more-than-the-design-flow': {**FAN_COILS, 'Q_sys_fr_em': ['-8000']},
    'reduced-pressure': {**FAN_COILS, 'id_circ_fr': 'reduced-pressure'},
    'no-pump': {**FAN_COILS, 'id_circ_fr': 'none'},
    'variable-speed-with-constant-flow': {**FLOOR, 'id_circ_fr': 'reduced-pressure'},
    'return-warmer-than-the-room': {**FLOOR, 'q_nom_fr': '0.2', 'Q_sys_fr_em': ['-3000']},
    'three-emitters': {**FAN_COILS, 'Q_sys_fr_em': ['-900', '0', '-1600']},
    'individual-shared-network': {**FAN_COILS, 'id_type_dp': 'individual'},
    'refused-positive-demand': {**FAN_COILS, 'Q_sys_fr_em': ['10']},
    'refused-no-design-flow': {**FAN_COILS, 'q_nom_fr': '0'},
    'refused-no-design-flow-even-where-nothing-uses-it': {**FAN_COILS, 'q_nom_fr': '0', 'id_circ_fr': 'none'},
    'refused-no-design-difference': {**FAN_COILS, 'dtheta_em_dim_fr': '0'},
    'refused-no-design-difference-even-where-nothing-uses-it': {**FLOOR, 'dtheta_em_dim_fr': '0'},
    'refused-positive-design-difference': {**FAN_COILS, 'dtheta_em_dim_fr': '5'},
    'refused-positive-design-difference-even-where-nothing-uses-it': {**FLOOR, 'dtheta_em_dim_fr': '3'},
    'refused-negative-lowest-flow': {**FAN_COILS, 'q_resid': '-0.1'},
    'refused-connected-to-heating': {**FAN_COILS, 'id_fonction_dp': 'heating'},
    'refused-connected-to-a-fictitious-network': {**FAN_COILS, 'id_type_dp': 'fictitious'},
}
