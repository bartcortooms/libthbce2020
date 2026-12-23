from samples import pick

POSITIONS = {'upward': (0, 60), 'vertical': (45, 135), 'downward': (120, 180)}


def draw(rng):
    size = rng.randint(1, 4)
    sides = ['buffer'] * size if rng.random() < 0.25 else [rng.choice(['outdoors', 'outdoors', 'buffer']) for _ in range(size)]
    positions = [rng.choice(list(POSITIONS)) for _ in range(size)]
    planted = ['1'] * size if rng.random() < 0.3 else [rng.choice(['0', '0', '1']) for _ in range(size)]

    def each(low, high, digits):
        return [pick(rng, low, high, digits) for _ in range(size)]
    return {
        'calculation': rng.choice(['Th-B', 'Th-C', 'Th-D', 'Th-D']), 'is_confort_adaptatif': rng.choice(['0', '1']),
        'h': str(rng.randint(2162, 6552) if rng.random() < 0.6 else rng.randint(1, 8760)),
        'other_side': sides, 'A_k': each(0, 120, 1), 'U_k': ['0' if rng.random() < 0.1 else pick(rng, 0, 4, 2) for _ in range(size)], 'Incl_k': positions,
        # Mostly near the declared position, sometimes anywhere.
        'beta_k': [pick(rng, *(POSITIONS[p] if rng.random() < 0.7 else (0, 180)), 0) for p in positions],
        'Type_vegetal': planted, 'S_f_c_k': each(0, 0.1, 3), 'S_f_e_k': each(0, 0.1, 3), 'S_f_c_v_k': each(0, 0.1, 3), 'S_f_e_v_k': each(0, 0.1, 3),
        'Drp_k': each(0, 800, 0), 'Dfp_k': each(0, 300, 0), 'Rrp_k': each(0, 100, 0), 'Q_er_k': each(-110, 20, 1),
        'b_therm_k': [pick(rng, -5, 1, 2) if side == 'buffer' else '1' for side in sides],
        'b_solaire_k': [pick(rng, 0, 1, 2) if side == 'buffer' else '1' for side in sides],
    }


# A facade, a pitched roof, a floor over an open passage and the wall between the house and a sunspace, at noon in January.
ORDINARY = {
    'calculation': 'Th-B', 'is_confort_adaptatif': '0', 'h': '300', 'other_side': ['outdoors', 'outdoors', 'outdoors', 'buffer'],
    'A_k': ['80', '60', '50', '12'], 'U_k': ['0.2', '0.125', '0.25', '0.4'], 'Incl_k': ['vertical', 'upward', 'downward', 'vertical'],
    'beta_k': ['90', '45', '180', '90'], 'Type_vegetal': ['0'] * 4,
    'S_f_c_k': ['0.005', '0.004', '0.006', '0.01'], 'S_f_e_k': ['0.008', '0.007', '0.01', '0.016'],
    'S_f_c_v_k': ['0.002', '0.0015', '0.003', '0.004'], 'S_f_e_v_k': ['0.003', '0.0025', '0.005', '0.006'],
    'Drp_k': ['300', '450', '0', '300'], 'Dfp_k': ['50', '85', '0', '50'], 'Rrp_k': ['20', '6', '40', '20'], 'Q_er_k': ['0', '-40', '0', '0'],
    'b_therm_k': ['1', '1', '1', '0.6'], 'b_solaire_k': ['1', '1', '1', '0.5'],
}
SUMMER = {**ORDINARY, 'h': '4600', 'Type_vegetal': ['0', '1', '0', '0']}


def one(**changes):
    """The facade alone, with some values changed."""
    return {k: v if isinstance(v, str) else v[:1] for k, v in ORDINARY.items()} | {k: v if k in ('h', 'calculation') else [v] for k, v in changes.items()}


def slopes(incl, u):
    """The same wall at the slopes where the formulas change and halfway between them, under one sun and sky."""
    beta = ['0', '29', '30', '45', '59', '60', '90', '119', '120', '121', '135', '149', '150', '180']
    return {k: v if isinstance(v, str) else v[:1] * len(beta) for k, v in ORDINARY.items()} | {
        'A_k': ['10'] * len(beta), 'U_k': [u] * len(beta), 'Incl_k': [incl] * len(beta), 'beta_k': beta, 'Q_er_k': ['-50'] * len(beta)}


# Cases chosen for a reason. The name says which.
NAMED = {
    'four-walls-in-winter': ORDINARY,
    'vertical-value-at-every-slope': slopes('vertical', '0.5'),
    'upward-value-at-every-slope': slopes('upward', '2'),
    'downward-value-at-every-slope': slopes('downward', '2'),
    'planted-roof-in-summer': SUMMER,
    'planted-roof-at-hour-2161': {**SUMMER, 'h': '2161'},
    'planted-roof-at-hour-2162': {**SUMMER, 'h': '2162'},
    'planted-roof-at-hour-6552': {**SUMMER, 'h': '6552'},
    'planted-roof-at-hour-6553': {**SUMMER, 'h': '6553'},
    'planted-facade-in-summer': {**SUMMER, 'Type_vegetal': ['1', '0', '0', '0']},
    'th-c-ignores-the-adaptive-period': {**SUMMER, 'calculation': 'Th-C', 'is_confort_adaptatif': '1'},
    'th-d-outside-the-adaptive-period': {**SUMMER, 'calculation': 'Th-D'},
    'th-d-in-the-adaptive-period': {**SUMMER, 'calculation': 'Th-D', 'is_confort_adaptatif': '1'},
    'buffer-under-a-cold-sky': one(other_side='buffer', beta_k='0', Incl_k='upward', Q_er_k='-60', b_therm_k='0.8', b_solaire_k='0.3'),
    'buffer-warmer-than-the-group': one(other_side='buffer', b_therm_k='-0.5', b_solaire_k='0.3'),
    'sky-warmer-than-the-air': one(beta_k='0', Q_er_k='5'),
    'no-walls': {k: v if isinstance(v, str) else [] for k, v in ORDINARY.items()},
    'wall-without-area': one(A_k='0'),
    'wall-without-transmission': one(U_k='0', Q_er_k='-10'),
    'single-metal-sheet': one(U_k='5.8', beta_k='0'),
    'refused-transmittance-no-wall-can-have': one(U_k='50', beta_k='0'),
    'refused-the-same-in-its-own-position': one(U_k='50'),
    'refused-negative-transmittance': one(U_k='-0.1'),
    'last-hour-of-the-year': {**SUMMER, 'h': '8760'},
    'refused-hour-zero': {**SUMMER, 'h': '0'},
    'refused-half-an-hour': {**SUMMER, 'h': '4000.5'},
    'refused-slope-above-180': one(beta_k='190'),
    'refused-solar-factor-above-one': one(S_f_c_k='1.2'),
    'refused-reduction-without-a-buffer': one(b_therm_k='0.8'),
    'first-hour-of-the-year': {**SUMMER, 'h': '1'},
    'wall-that-passes-no-sun': one(S_f_c_k='0', S_f_e_k='0', S_f_c_v_k='0', S_f_e_v_k='0'),
    'wall-that-passes-all-sun': one(S_f_c_k='1', S_f_e_k='1', S_f_c_v_k='1', S_f_e_v_k='1'),
    'dark-ground': one(Rrp_k='0'),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'U_k_beta: beta_k < beta_1 -> beta_k <= beta_1': 'The two pieces meet here.',
    'U_k_beta: beta_k < beta_2 -> beta_k <= beta_2': 'The two pieces meet here.',
    'U_k_beta: beta_k < beta_3 -> beta_k <= beta_3': 'The two pieces meet here.',
    'U_k_beta: beta_k < beta_4 -> beta_k <= beta_4': 'The two pieces meet here.',
    'A_gr_ophb: beta_k < 60 -> beta_k <= 60': 'A slope of 60° belongs to the first condition, which comes before.',
    'H_gr_Th_ophb: beta_k < 60 -> beta_k <= 60': 'A slope of 60° belongs to the first condition, which comes before.',
    'domain: Rth_k + R_asc > 0 -> Rth_k + R_asc >= 0': 'Refused either way: a transmittance is 1 divided by this sum.',
}
