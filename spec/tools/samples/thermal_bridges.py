from samples import pick


def draw(rng):
    size = rng.randint(1, 4)
    sides = ['buffer'] * size if rng.random() < 0.25 else [rng.choice(['outdoors', 'outdoors', 'buffer']) for _ in range(size)]

    def each(low, high, digits):
        return [pick(rng, low, high, digits) for _ in range(size)]
    return {
        'calculation': rng.choice(['Th-B', 'Th-C', 'Th-D', 'Th-D']), 'is_confort_adaptatif': rng.choice(['0', '1']),
        'other_side': sides, 'l_l': each(0, 40, 1), 'Psi_l': each(0, 1, 2),
        'S_f_c_l': each(0, 0.05, 3), 'S_f_e_l': each(0, 0.05, 3),
        'Drp_l': each(0, 800, 0), 'Dfp_l': each(0, 300, 0), 'Rrp_l': each(0, 100, 0), 'Q_er_l': each(-110, 20, 1),
        'b_therm_l': [pick(rng, -5, 1, 2) if side == 'buffer' else '1' for side in sides],
        'b_solaire_l': [pick(rng, 0, 1, 2) if side == 'buffer' else '1' for side in sides],
    }


# A floor edge facing the sun, the junction of a wall with a flat roof, and the wall between the house and a sunspace.
ORDINARY = {
    'calculation': 'Th-B', 'is_confort_adaptatif': '0', 'other_side': ['outdoors', 'outdoors', 'buffer'],
    'l_l': ['24', '10', '6'], 'Psi_l': ['0.25', '0.5', '0.4'],
    'S_f_c_l': ['0.006', '0.012', '0.008'], 'S_f_e_l': ['0.005', '0.01', '0.007'],
    'Drp_l': ['300', '120', '300'], 'Dfp_l': ['50', '100', '50'], 'Rrp_l': ['20', '0', '20'], 'Q_er_l': ['0', '-60', '0'],
    'b_therm_l': ['1', '1', '0.6'], 'b_solaire_l': ['1', '1', '0.5'],
}
# The four quarters of Eq. 298 for a length of 40 m, and one bridge of 40 m that receives their mean irradiance.
QUARTERS = {
    'calculation': 'Th-C', 'is_confort_adaptatif': '0', 'other_side': ['outdoors'] * 4, 'l_l': ['10'] * 4, 'Psi_l': ['0.3'] * 4,
    'S_f_c_l': ['0.007'] * 4, 'S_f_e_l': ['0.006'] * 4, 'Drp_l': ['400', '160', '0', '0'], 'Dfp_l': ['60'] * 4, 'Rrp_l': ['20'] * 4,
    'Q_er_l': ['0'] * 4, 'b_therm_l': ['1'] * 4, 'b_solaire_l': ['1'] * 4,
}
WHOLE = {k: v if isinstance(v, str) else v[:1] for k, v in QUARTERS.items()} | {'l_l': ['40'], 'Drp_l': ['140']}
# Every bridge under the same sun and sky.
SAME_SKY = {**ORDINARY, 'Drp_l': ['250'] * 3, 'Dfp_l': ['80'] * 3, 'Rrp_l': ['0'] * 3, 'Q_er_l': ['-55'] * 3}


def first(name, value, base=ORDINARY):
    return {**base, name: [value, *base[name][1:]]}


def last(name, value, base=ORDINARY):
    return {**base, name: [*base[name][:-1], value]}


# Cases chosen for a reason. The name says which.
NAMED = {
    'three-bridges-in-th-b': ORDINARY,
    'th-b-ignores-the-adaptive-period': {**ORDINARY, 'is_confort_adaptatif': '1'},
    'th-c': {**ORDINARY, 'calculation': 'Th-C'},
    'th-d-outside-the-adaptive-period': {**ORDINARY, 'calculation': 'Th-D'},
    'th-d-in-the-adaptive-period': {**ORDINARY, 'calculation': 'Th-D', 'is_confort_adaptatif': '1'},
    'simplified-bridge-as-four-quarters': QUARTERS,
    'one-bridge-with-the-mean-sun-of-the-quarters': WHOLE,
    'same-sky-for-every-bridge': SAME_SKY,
    'night-under-a-cold-sky': {**SAME_SKY, 'Drp_l': ['0'] * 3, 'Dfp_l': ['0'] * 3},
    'sky-warmer-than-the-air': {**SAME_SKY, 'Q_er_l': ['5'] * 3},
    'buffer-without-sun': last('b_solaire_l', '0'),
    'buffer-warmer-than-the-group': last('b_therm_l', '-0.5'),
    'buffer-under-a-cold-sky': last('Q_er_l', '-60'),
    'no-bridges': {k: v if isinstance(v, str) else [] for k, v in ORDINARY.items()},
    'bridge-without-length': first('l_l', '0'),
    'bridge-without-transmittance': first('Psi_l', '0'),
    'refused-negative-length': first('l_l', '-1'),
    'refused-negative-transmittance': first('Psi_l', '-0.1'),
    'refused-solar-factor-above-one': first('S_f_c_l', '1.2'),
    'refused-half-an-adaptive-day': {**ORDINARY, 'calculation': 'Th-D', 'is_confort_adaptatif': '0.5'},
    'refused-reduction-without-a-buffer': first('b_therm_l', '0.8'),
    'refused-less-sun-without-a-buffer': first('b_solaire_l', '0.5'),
    'solar-factors-of-zero-and-one': {**ORDINARY, 'S_f_c_l': ['0', '1', '0'], 'S_f_e_l': ['1', '0', '1']},
}
