from samples import pick

ROWS = ['5', '15', '25', '35', '45', '55', '65']


def draw(rng):
    rows = ROWS[:]
    if rng.random() < 0.3:
        rng.shuffle(rows)
    status = rng.choice(['certified', 'justified', 'declared', 'default'])
    tested = status in ('certified', 'justified')
    cop, power = round(rng.uniform(2.5, 5), 2), round(rng.uniform(3, 40), 1)
    return {'theta_aval': rows, 'Statut': status, 'Val_COP': '0' if status == 'default' else str(cop),
            'Val_COP_10_65': str(round(cop * rng.uniform(0.5, 0.8), 2)) if tested else '0', 'Val_Pabs': str(power),
            'Pabs_10_65': str(round(power * rng.uniform(1, 1.5), 1)) if tested else '0'}


# Invented numbers, not those of a product.
CERTIFIED = {'theta_aval': ROWS, 'Statut': 'certified', 'Val_COP': '4', 'Val_COP_10_65': '2.6', 'Val_Pabs': '10', 'Pabs_10_65': '13'}
DECLARED = {**CERTIFIED, 'Statut': 'declared', 'Val_COP_10_65': '0', 'Pabs_10_65': '0'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'certified': CERTIFIED,
    'justified': {**CERTIFIED, 'Statut': 'justified'},
    'declared': DECLARED,
    'declared-above-the-largest-useful-value': {**DECLARED, 'Val_COP': '4.5'},
    'declared-exactly-at-the-largest-useful-value': {**DECLARED, 'Val_COP': '4.25'},
    'default': {**DECLARED, 'Statut': 'default', 'Val_COP': '0'},
    'default-ignores-what-was-entered': {**CERTIFIED, 'Statut': 'default'},
    'rows-in-another-order': {**CERTIFIED, 'theta_aval': ['45', '65', '35', '55', '25', '15', '5']},
    'refused-a-row-too-few': {**CERTIFIED, 'theta_aval': ROWS[1:]},
    'refused-a-row-twice': {**CERTIFIED, 'theta_aval': ['5', '15', '25', '35', '45', '45', '65']},
    'refused-tested-without-the-second-cop': {**CERTIFIED, 'Val_COP_10_65': '0'},
    'refused-tested-without-the-second-power': {**CERTIFIED, 'Statut': 'justified', 'Pabs_10_65': '0'},
    'refused-declared-without-a-cop': {**DECLARED, 'Val_COP': '0'},
    'refused-negative-cop': {**DECLARED, 'Statut': 'default', 'Val_COP': '-1'},
    'refused-no-power': {**DECLARED, 'Val_Pabs': '0'},
}
