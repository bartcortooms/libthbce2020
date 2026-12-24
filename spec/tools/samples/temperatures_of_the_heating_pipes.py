import random

from samples import pick

FLOW = ('continuous', 'intermittent', 'variable')
CONTROL = ('constant-departure', 'constant-return', 'outdoor-temperature')
PUMP = ('none', 'constant-speed', 'constant-pressure', 'reduced-pressure')


def draw(rng):
    count = rng.choice((1, 1, 1, 2, 3))
    off = rng.random() < 0.12
    limit = rng.choice(('15', pick(rng, 10, 18)))
    base = rng.choice(('-5', '-9', pick(rng, -15, 0)))
    given = {
        'Q_sys_ch_em': ['0' if off else pick(rng, 0, 6000 / count, 0) for _ in range(count)],
        'theta_i_mean': pick(rng, 15, 23),
        'theta_ext': rng.choice((pick(rng, -18, 20), pick(rng, -4, 9), limit, base)), 'theta_base_ext': base,
        'id_debit_ch': rng.choice(FLOW), 'id_gest_ch': rng.choice((*CONTROL, 'outdoor-temperature')), 'id_circ_ch': rng.choice((*PUMP, *PUMP[2:])),
        'theta_dep_dim_ch': pick(rng, 28, 65), 'theta_ret_dim_ch': pick(rng, 25, 50),
        'theta_dep_ch_min': rng.choice(('20', pick(rng, 18, 28))), 'theta_ext_lim_ch': limit,
        'dtheta_em_dim_ch': pick(rng, 3, 15), 'q_nom_ch': pick(rng, 0.1, 1.5, 2), 'q_resid': rng.choice(('0', pick(rng, 0.02, 0.5, 2))),
    }
    own = random.Random(repr(given))        # these came later: the numbers above stay what they were
    return {**given, 'id_fonction_dp': 'heating', 'id_type_dp': own.choice(('collective', 'collective', 'collective', 'individual'))}


RADIATORS = {
    'Q_sys_ch_em': ['2500'], 'theta_i_mean': '19', 'theta_ext': '3', 'theta_base_ext': '-5', 'id_debit_ch': 'variable', 'id_gest_ch': 'outdoor-temperature',
    'id_circ_ch': 'constant-pressure', 'theta_dep_dim_ch': '55', 'theta_ret_dim_ch': '45', 'theta_dep_ch_min': '20', 'theta_ext_lim_ch': '15',
    'dtheta_em_dim_ch': '10', 'q_nom_ch': '0.5', 'q_resid': '0.05', 'id_fonction_dp': 'heating', 'id_type_dp': 'collective',
}
FLOOR = {**RADIATORS, 'theta_dep_dim_ch': '35', 'theta_ret_dim_ch': '30', 'dtheta_em_dim_ch': '5', 'q_nom_ch': '0.8', 'id_debit_ch': 'continuous', 'id_circ_ch': 'constant-speed'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'radiators-by-the-weather': RADIATORS,
    'heated-floor-by-the-weather': FLOOR,
    'intermittent': {**RADIATORS, 'id_debit_ch': 'intermittent', 'id_circ_ch': 'constant-speed'},
    'intermittent-above-the-design-power': {**RADIATORS, 'id_debit_ch': 'intermittent', 'Q_sys_ch_em': ['7000']},
    'constant-departure': {**RADIATORS, 'id_gest_ch': 'constant-departure'},
    'constant-return': {**FLOOR, 'id_gest_ch': 'constant-return'},
    'no-demand': {**RADIATORS, 'Q_sys_ch_em': ['0']},
    'no-demand-with-constant-return': {**FLOOR, 'Q_sys_ch_em': ['0'], 'id_gest_ch': 'constant-return'},
    'lowest-flow-reached': {**RADIATORS, 'Q_sys_ch_em': ['200']},
    'without-a-lowest-flow': {**RADIATORS, 'Q_sys_ch_em': ['200'], 'q_resid': '0'},
    'more-than-the-design-flow': {**RADIATORS, 'Q_sys_ch_em': ['8000']},
    'reduced-pressure': {**RADIATORS, 'id_circ_ch': 'reduced-pressure'},
    'no-pump': {**RADIATORS, 'id_circ_ch': 'none'},
    'variable-speed-with-constant-flow': {**FLOOR, 'id_circ_ch': 'reduced-pressure'},
    'exactly-the-design-temperature-of-the-site': {**RADIATORS, 'theta_ext': '-5'},
    'colder-than-the-design-temperature-of-the-site': {**RADIATORS, 'theta_ext': '-12'},
    'exactly-the-outdoor-limit': {**RADIATORS, 'theta_ext': '15'},
    'mild-weather-and-little-demand': {**RADIATORS, 'theta_ext': '17', 'theta_i_mean': '16', 'Q_sys_ch_em': ['100'], 'q_resid': '0.2'},
    'on-the-line-but-the-room-needs-more': {**RADIATORS, 'theta_ext': '13'},
    'coldest-hour-with-too-little-flow': {**FLOOR, 'theta_ext': '-6', 'q_nom_ch': '0.2', 'Q_sys_ch_em': ['6000']},
    'exactly-the-design-temperature-with-too-little-flow': {**FLOOR, 'theta_ext': '-5', 'q_nom_ch': '0.2', 'Q_sys_ch_em': ['6000']},
    'three-emitters': {**RADIATORS, 'Q_sys_ch_em': ['900', '0', '1600']},
    'individual-shared-network': {**RADIATORS, 'id_type_dp': 'individual'},
    'refused-negative-demand': {**RADIATORS, 'Q_sys_ch_em': ['-10']},
    'refused-no-design-flow': {**RADIATORS, 'q_nom_ch': '0'},
    'refused-no-design-flow-even-where-nothing-uses-it': {**RADIATORS, 'q_nom_ch': '0', 'id_circ_ch': 'none'},
    'refused-no-design-drop': {**RADIATORS, 'dtheta_em_dim_ch': '0'},
    'refused-no-design-drop-even-where-nothing-uses-it': {**FLOOR, 'dtheta_em_dim_ch': '0'},
    'refused-negative-lowest-flow': {**RADIATORS, 'q_resid': '-0.1'},
    'refused-outdoor-limit-at-the-design-temperature': {**RADIATORS, 'theta_ext_lim_ch': '-5'},
    'refused-connected-to-cooling': {**RADIATORS, 'id_fonction_dp': 'cooling'},
    'refused-connected-to-a-fictitious-network': {**RADIATORS, 'id_type_dp': 'fictitious'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'theta_dep_ext: theta_ext >= theta_ext_lim_ch -> theta_ext > theta_ext_lim_ch': 'At the limit the line has come down to the lowest temperature, so both cases give the same.',
}
