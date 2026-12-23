from samples import pick

ROWS = ['5', '15', '25', '35', '45', '55', '65']


def draw(rng):
    rows = list(ROWS)
    if rng.random() < 0.5:
        rng.shuffle(rows)
    return {
        'Type_source_chaleur': rng.choice(['outdoor-inside', 'outdoor-outside', 'indoor', 'extract']),
        'Statut_essai': rng.choice(['certified', 'justified']),
        'Is_aux': rng.choice(['no', 'yes']),
        'V_tot_IdCET': pick(rng, 80, 300, 0),
        'UA_S_IdCET': pick(rng, 0.8, 3, 2),
        'Val_COP_pivot': pick(rng, 2, 4.5, 2),
        'Val_Pabs_pivot': pick(rng, 0.2, 0.9, 3),
        'theta_aval': rows,
    }


# Invented numbers, not those of a product.
OUTDOOR = {'Type_source_chaleur': 'outdoor-inside', 'Statut_essai': 'certified', 'Is_aux': 'yes', 'V_tot_IdCET': '200', 'UA_S_IdCET': '1.4',
           'Val_COP_pivot': '3.1', 'Val_Pabs_pivot': '0.45', 'theta_aval': ROWS}

# Cases chosen for a reason. The name says which.
NAMED = {
    'outdoor-air-machine-inside': OUTDOOR,
    'outdoor-air-machine-outside': {**OUTDOOR, 'Type_source_chaleur': 'outdoor-outside'},
    'indoor-air': {**OUTDOOR, 'Type_source_chaleur': 'indoor'},
    'extracted-air': {**OUTDOOR, 'Type_source_chaleur': 'extract'},
    'justified-test': {**OUTDOOR, 'Statut_essai': 'justified'},
    'certified-without-auxiliaries': {**OUTDOOR, 'Is_aux': 'no'},
    'justified-without-auxiliaries': {**OUTDOOR, 'Statut_essai': 'justified', 'Is_aux': 'no'},
    'rows-in-another-order': {**OUTDOOR, 'Type_source_chaleur': 'extract', 'theta_aval': ['45', '35', '25', '55', '15', '65', '5']},
    'refused-row-given-twice': {**OUTDOOR, 'theta_aval': ['5', '15', '25', '35', '45', '55', '55']},
    'refused-row-left-out': {**OUTDOOR, 'theta_aval': ROWS[:6]},
    'refused-tank-without-water': {**OUTDOOR, 'V_tot_IdCET': '0'},
    'refused-tank-without-losses': {**OUTDOOR, 'UA_S_IdCET': '0'},
    'refused-cop-of-zero': {**OUTDOOR, 'Val_COP_pivot': '0'},
    'refused-machine-without-power': {**OUTDOOR, 'Val_Pabs_pivot': '0'},
}
