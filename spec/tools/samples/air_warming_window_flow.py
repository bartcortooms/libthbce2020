from samples import pick


def draw(rng):
    usage = rng.choice(['house', 'flats', 'flats', 'other'])
    n = 1 if usage == 'house' else rng.randint(1, 3)
    size = {'house': 1, 'flats': 8, 'other': 10}[usage]
    home = usage != 'other'
    return {
        'usage': usage, 'ventilation': rng.choice(['extract', 'low-pressure-extract', 'hybrid', 'hybrid']) if home else 'extract',
        'SMEA_20Pa': pick(rng, 30 * size, 180 * size, 0), 'SMEA_np20Pa': rng.choice(['0', pick(rng, 15, 90 * size, 0)]), 'N_vantaux': str(rng.randint(2, 7 * size)),
        'Q_base': [pick(rng, 60, 105 * size, 0) if home else '0' for _ in range(n)], 'Q_pointe': [pick(rng, 105, 240 * size, 0) if home else '0' for _ in range(n)],
        'Q_v_occ': ['0' if home else pick(rng, 100, 2000, 0) for _ in range(n)], 'Q_v_inocc': ['0' if home else rng.choice(['0', pick(rng, 0, 300, 0)]) for _ in range(n)],
        'composants': [rng.choice(['default', 'self-regulating', 'evaluation']) for _ in range(n)], 'Cd_eval': [pick(rng, 1, 1.3, 2) for _ in range(n)],
        'Cletres': [rng.choice(['A', 'B', 'C', 'DEF']) for _ in range(n)], 'A_cond_rep': [rng.choice(['0', pick(rng, 2, 12 * size)]) for _ in range(n)],
        'Dugd': [rng.choice(['14', '7', '28']) for _ in range(n)], 'Ratfuitevc': [rng.choice(['1', '0.25', '0.5']) for _ in range(n)],
        'A_Tbat': pick(rng, 100, 260 * size, 0), 'Q_4Pa_surf': rng.choice(['0', '0.6', '1', pick(rng, 0.1, 1.7, 2)])}


# Invented numbers.
HOUSE = {
    'usage': 'house', 'ventilation': 'extract', 'SMEA_20Pa': '150', 'SMEA_np20Pa': '0', 'N_vantaux': '5', 'Q_base': ['105'], 'Q_pointe': ['165'], 'Q_v_occ': ['0'], 'Q_v_inocc': ['0'],
    'composants': ['self-regulating'], 'Cd_eval': ['1'], 'Cletres': ['DEF'], 'A_cond_rep': ['5'], 'Dugd': ['14'], 'Ratfuitevc': ['1'], 'A_Tbat': '220', 'Q_4Pa_surf': '0.6'}
FLATS = {
    **HOUSE, 'usage': 'flats', 'ventilation': 'hybrid', 'SMEA_20Pa': '1200', 'SMEA_np20Pa': '300', 'N_vantaux': '40', 'Q_base': ['700'], 'Q_pointe': ['980'], 'A_cond_rep': ['49'],
    'Dugd': ['28'], 'Ratfuitevc': ['0.5'], 'A_Tbat': '900', 'Q_4Pa_surf': '1'}
OFFICES = {**HOUSE, 'usage': 'other', 'N_vantaux': '20', 'SMEA_20Pa': '600', 'Q_base': ['0'], 'Q_pointe': ['0'], 'Q_v_occ': ['750'], 'Q_v_inocc': ['0'], 'A_cond_rep': ['37.5'], 'A_Tbat': '800', 'Q_4Pa_surf': '1.7'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'house': HOUSE,
    'house-with-hybrid-ventilation': {**HOUSE, 'ventilation': 'hybrid'},
    'house-at-low-pressure': {**HOUSE, 'ventilation': 'low-pressure-extract'},
    'flats-with-hybrid-ventilation': FLATS,
    'flats-with-extraction': {**FLATS, 'ventilation': 'extract'},
    'flats-at-low-pressure': {**FLATS, 'ventilation': 'low-pressure-extract'},
    'offices': OFFICES,
    'offices-with-air-at-night': {**OFFICES, 'Q_v_inocc': ['150']},
    'ducts-that-do-not-leak': {**HOUSE, 'A_cond_rep': ['0']},
    'house-that-does-not-leak': {**HOUSE, 'Q_4Pa_surf': '0'},
    'two-networks': {
        **FLATS, 'Q_base': ['700', '500'], 'Q_pointe': ['980', '600'], 'Q_v_occ': ['0', '0'], 'Q_v_inocc': ['0', '0'], 'composants': ['default', 'evaluation'], 'Cd_eval': ['1', '1.1'],
        'Cletres': ['A', 'C'], 'A_cond_rep': ['49', '30'], 'Dugd': ['28', '14'], 'Ratfuitevc': ['0.5', '1']},
    'no-hours-at-the-high-flow': {**HOUSE, 'Dugd': ['0']},
    'all-hours-at-the-high-flow': {**HOUSE, 'Dugd': ['168']},
    'no-ducts-in-the-heated-rooms': {**HOUSE, 'Ratfuitevc': ['0']},
    'one-sash': {**HOUSE, 'N_vantaux': '1', 'SMEA_20Pa': '30', 'SMEA_np20Pa': '150'},
    'no-area-that-leaks': {**HOUSE, 'A_Tbat': '0'},
    'two-networks-of-which-one-is-off': {**HOUSE, **{k: [*v, *v] for k, v in HOUSE.items() if isinstance(v, list)}, 'Q_base': ['105', '0'], 'Q_pointe': ['165', '0']},
    'refused-no-inlets-in-the-windows': {**HOUSE, 'SMEA_20Pa': '0'},
    'refused-negative-module': {**HOUSE, 'SMEA_np20Pa': '-1'},
    'refused-no-sashes': {**HOUSE, 'N_vantaux': '0'},
    'refused-half-a-sash': {**HOUSE, 'N_vantaux': '2.5'},
    'refused-no-networks': {**HOUSE, **{k: [] for k, v in HOUSE.items() if isinstance(v, list)}},
    'refused-negative-normal-flow': {**HOUSE, 'Q_base': ['-1']},
    'refused-negative-high-flow': {**HOUSE, 'Q_pointe': ['-1']},
    'refused-negative-flow-in-use': {**OFFICES, 'Q_v_occ': ['-1'], 'Q_v_inocc': ['100']},
    'refused-negative-flow-at-rest': {**OFFICES, 'Q_v_inocc': ['-1']},
    'no-flow': {**HOUSE, 'Q_base': ['0'], 'Q_pointe': ['0']},
    'refused-no-excess': {**HOUSE, 'composants': ['evaluation'], 'Cd_eval': ['0']},
    'refused-negative-ducts': {**HOUSE, 'A_cond_rep': ['-1']},
    'refused-hours-below-zero': {**HOUSE, 'Dugd': ['-1']},
    'refused-hours-of-more-than-a-week': {**HOUSE, 'Dugd': ['169']},
    'refused-share-above-one': {**HOUSE, 'Ratfuitevc': ['1.1']},
    'refused-share-below-zero': {**HOUSE, 'Ratfuitevc': ['-0.1']},
    'refused-negative-envelope': {**HOUSE, 'A_Tbat': '-1'},
    'refused-negative-leak': {**HOUSE, 'Q_4Pa_surf': '-0.1'},
    'refused-offices-with-hybrid-ventilation': {**OFFICES, 'ventilation': 'hybrid'},
    'refused-offices-at-low-pressure': {**OFFICES, 'ventilation': 'low-pressure-extract'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: Cd > 0 -> Cd >= 0': 'The factor for the leaks would then divide by zero, which is refused too.',
}
