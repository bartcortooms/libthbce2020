from samples import pick

# What sheet 9.5 gives for one kind of tap and one kind of bath or shower.
CORRECTIONS = ['0.8928', '0.912', '0.93', '0.95', '0.96', '0.98', '1', '1.02']
SHARES = [['1'], ['1'], ['0.5', '0.5'], ['0.3', '0.7'], ['0.2', '0.35', '0.45'], ['0', '1']]


def draw(rng):
    shares = rng.choice(SHARES)
    house = rng.random() < 0.5
    # Dwellings of every size: tiny, below the first area, between the two areas and above.
    size = rng.choice([(1, 9), (10, 29), (30, 49), (50, 69), (70, 200)])
    count = [str(rng.choice([1, 1, 2, 3] if house else [1, 4, 12, 30])) for _ in shares]
    area = sum(int(n) for n in count) * float(pick(rng, *size))
    living = '0' if rng.random() < 0.03 else str(round(area, 1))
    # Halls and stairs of flats, or rooms of a house that are not living area.
    useful = living if rng.random() < 0.4 else str(round(area * rng.choice([1.05, 1.1, 1.2]), 1))
    return {
        'Usage_zone': 'house' if house else 'collective', 'A_gr': useful, 'SHAB_gr': living,
        'Rat_eme': shares, 'Nb_lgt_e': count, 'corr_e': [rng.choice(CORRECTIONS) for _ in shares],
        'p_a_ECS': rng.choice(['0', '0.95', '0.95', '1', '1.05', '1.05']),
        'p_s_ECS': rng.choice(['0', '0.014', '0.0215', '0.022', '0.028', '0.029']),
        'theta_cw': '40' if rng.random() < 0.05 else pick(rng, 1, 25),
    }


# Showers only and economical taps: (1 - 0.8 × 0.05) × (1 - 0.05) = 0.912.
HOUSE = {
    'Usage_zone': 'house', 'A_gr': '100', 'SHAB_gr': '100', 'Rat_eme': ['1'], 'Nb_lgt_e': ['1'], 'corr_e': ['0.912'],
    'p_a_ECS': '1.05', 'p_s_ECS': '0.028', 'theta_cw': '8',
}
FLATS = {**HOUSE, 'Usage_zone': 'collective', 'A_gr': '1200', 'SHAB_gr': '1200', 'Nb_lgt_e': ['20'], 'corr_e': ['0.96']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'house-on-a-winter-morning': HOUSE,
    'house-on-a-summer-morning': {**HOUSE, 'p_a_ECS': '0.95', 'theta_cw': '19'},
    'house-at-night': {**HOUSE, 'p_s_ECS': '0'},
    'house-in-the-absent-week': {**HOUSE, 'p_a_ECS': '0'},
    'house-with-large-bath': {**HOUSE, 'corr_e': ['1.02']},
    'house-of-exactly-30-m2': {**HOUSE, 'A_gr': '30', 'SHAB_gr': '30'},
    'house-of-50-m2': {**HOUSE, 'A_gr': '50', 'SHAB_gr': '50'},
    'house-of-exactly-70-m2': {**HOUSE, 'A_gr': '70', 'SHAB_gr': '70'},
    'house-of-20-m2': {**HOUSE, 'A_gr': '20', 'SHAB_gr': '20'},
    'house-below-the-weekly-limit': {**HOUSE, 'A_gr': '8', 'SHAB_gr': '8'},
    'three-attached-houses': {**HOUSE, 'A_gr': '255', 'SHAB_gr': '255', 'Nb_lgt_e': ['3']},
    'house-with-two-systems': {**HOUSE, 'Rat_eme': ['0.5', '0.5'], 'Nb_lgt_e': ['1', '1'], 'corr_e': ['0.912', '1']},
    'house-divided-over-two-systems': {**HOUSE, 'Rat_eme': ['0.5', '0.5'], 'Nb_lgt_e': ['0.5', '0.5'], 'corr_e': ['0.912', '1']},
    'flats-of-60-m2': FLATS,
    'flats-of-60-m2-with-halls-and-stairs': {**FLATS, 'A_gr': '1320'},
    'house-with-rooms-that-are-not-living-area': {**HOUSE, 'A_gr': '115'},
    'refused-negative-living-area': {**HOUSE, 'SHAB_gr': '-1'},
    'flats-of-exactly-10-m2': {**FLATS, 'A_gr': '200', 'SHAB_gr': '200'},
    'flats-of-exactly-50-m2': {**FLATS, 'A_gr': '1000', 'SHAB_gr': '1000'},
    'flats-of-30-m2': {**FLATS, 'A_gr': '600', 'SHAB_gr': '600'},
    'flats-on-two-systems': {**FLATS, 'Rat_eme': ['0.25', '0.75'], 'Nb_lgt_e': ['8', '12'], 'corr_e': ['0.96', '0.912']},
    'cold-water-above-40-degrees': {**HOUSE, 'theta_cw': '41'},
    'cold-water-below-zero': {**HOUSE, 'theta_cw': '-0.5'},
    'no-floor-area': {**HOUSE, 'A_gr': '0', 'SHAB_gr': '0'},
    'emitter-without-area': {**HOUSE, 'Rat_eme': ['1', '0'], 'Nb_lgt_e': ['1', '1'], 'corr_e': ['0.912', '1']},
    'refused-shares-that-leave-area-out': {**HOUSE, 'Rat_eme': ['0.5', '0.4'], 'Nb_lgt_e': ['1', '1'], 'corr_e': ['1', '1']},
    'three-shares-of-0.333': {**HOUSE, 'Rat_eme': ['0.333'] * 3, 'Nb_lgt_e': ['1'] * 3, 'corr_e': ['0.912'] * 3},
    'three-shares-of-0.333333': {**HOUSE, 'Rat_eme': ['0.333333'] * 3, 'Nb_lgt_e': ['1'] * 3, 'corr_e': ['0.912'] * 3},
    'refused-three-shares-of-0.33': {**HOUSE, 'Rat_eme': ['0.33'] * 3, 'Nb_lgt_e': ['1'] * 3, 'corr_e': ['0.912'] * 3},
    'refused-no-emitter': {**HOUSE, 'Rat_eme': [], 'Nb_lgt_e': [], 'corr_e': []},
    'refused-no-dwelling': {**HOUSE, 'Nb_lgt_e': ['0']},
    'refused-negative-area': {**HOUSE, 'A_gr': '-1', 'SHAB_gr': '-1'},
    'refused-negative-correction': {**HOUSE, 'corr_e': ['-0.1']},
    'refused-negative-share-of-the-week': {**HOUSE, 'p_s_ECS': '-0.01'},
    'correction-of-zero': {**HOUSE, 'corr_e': ['0']},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'N_max_house: A_lgt < A_house_1 -> A_lgt <= A_house_1': 'Both formulas give the same number of people here.',
    'N_max_house: A_lgt < A_house_2 -> A_lgt <= A_house_2': 'Both formulas give the same number of people here.',
    'N_max_flat: A_lgt < A_flat_1 -> A_lgt <= A_flat_1': 'Both formulas give the same number of people here.',
    'N_max_flat: A_lgt < A_flat_2 -> A_lgt <= A_flat_2': 'Both formulas give the same number of people here.',
    'N_adeq_em: N_max < 1.75 -> N_max <= 1.75': 'Both formulas give 1.75 here.',
    'domain: abs(sum_over(emitter, Rat_eme) - 1) <= 1 / 900 -> abs(sum_over(emitter, Rat_eme) - 1) < 1 / 900': 'No sum of decimal shares differs from 1 by exactly 1/900.',
    'domain: Nb_lgt_e > 0 -> Nb_lgt_e >= 0': 'Refused either way: the area is divided by it.',
}
