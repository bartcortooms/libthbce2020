from samples import pick

MACHINES = ['heating-air-water', 'heating-air-water-hot', 'heating-brine-water', 'heating-brine-water-hot', 'heating-water-water',
            'hot-water-air-water', 'hot-water-brine-water', 'hot-water-water-water', 'cooling-air', 'cooling-tower']
STATUS = ['certified', 'justified', 'default']
STATUSES = ['Statut_LR', 'Statut_Ccp', 'Statut_Paux0', 'Statut_Pertes', 'Statut_Rdtcomb']


def draw(rng):
    gue = pick(rng, 0.5, 1.6, 2)
    nominal = rng.choice([pick(rng, 5, 25), pick(rng, 15, 450), pick(rng, 150, 600)])
    return {
        'machine': rng.choice(MACHINES), 'Fonc_brul': rng.choice(['continuous', 'continuous', 'on-off']), 'Idechangeur': rng.choice(['no', 'yes']),
        'GUE_pivot': gue, 'Pabs_pivot': str(round(float(nominal) * 1000 / float(gue))), **{name: rng.choice(STATUS) for name in STATUSES},
        'LRcontmin': pick(rng, 0.2, 0.9, 2), 'Ccp': pick(rng, 0.6, 1.2, 2), 'Val_Paux0': pick(rng, 0, 500, 0), 'Val_Pertes40': pick(rng, 200, 5000, 0),
        'Val_Rdtcomb': pick(rng, 0.7, 1.08, 2), 'Typo_emetteur': rng.choice(['1', '2', '3', '4']),
    }


HOUSE = {
    'machine': 'heating-air-water', 'Fonc_brul': 'continuous', 'Idechangeur': 'no', 'GUE_pivot': '1.25', 'Pabs_pivot': '14400', **{name: 'default' for name in STATUSES},
    'LRcontmin': '0.4', 'Ccp': '0.95', 'Val_Paux0': '25', 'Val_Pertes40': '600', 'Val_Rdtcomb': '0.9', 'Typo_emetteur': '2',
}
CERTIFIED = {**HOUSE, **{name: 'certified' for name in STATUSES}}
JUSTIFIED = {**HOUSE, **{name: 'justified' for name in STATUSES}}
MEDIUM = {**HOUSE, 'Pabs_pivot': '96000'}


def of_power(kilowatts, machine='heating-air-water'):
    return {**HOUSE, 'machine': machine, 'GUE_pivot': '1.25', 'Pabs_pivot': str(round(kilowatts * 800))}


NAMED = {
    **{f'default-{name}': {**HOUSE, 'machine': name} for name in MACHINES},
    **{f'default-with-exchanger-{name}': {**HOUSE, 'machine': name, 'Idechangeur': 'yes'} for name in MACHINES},
    **{f'justified-{name}': {**JUSTIFIED, 'machine': name} for name in ('heating-air-water', 'hot-water-air-water', 'cooling-air')},
    **{f'justified-with-exchanger-{name}': {**JUSTIFIED, 'machine': name, 'Idechangeur': 'yes'} for name in ('heating-air-water', 'hot-water-air-water', 'cooling-air')},
    'certified': CERTIFIED,
    'on-off': {**HOUSE, 'Fonc_brul': 'on-off'},
    'on-off-with-certified-values': {**CERTIFIED, 'Fonc_brul': 'on-off'},
    **{f'power-{kw}-kw-{name}': of_power(kw, name) for kw in (8, 10, 15, 20, 21, 120, 200, 300, 399, 400, 500) for name in ('heating-air-water', 'hot-water-air-water', 'cooling-air')},
    'medium-size': MEDIUM,
    **{f'emitter-{k}': {**HOUSE, 'Typo_emetteur': str(k)} for k in (1, 3, 4)},
    'highest-justified-minimum-load': {**JUSTIFIED, 'LRcontmin': '0.9'},
    'nothing-used-at-rest': {**CERTIFIED, 'Val_Paux0': '0', 'Val_Pertes40': '0'},
    'refused-justified-minimum-load-above-1': {**JUSTIFIED, 'LRcontmin': '0.95'},
    'refused-minimum-load-of-0': {**HOUSE, 'LRcontmin': '0'},
    'refused-minimum-load-above-1': {**CERTIFIED, 'LRcontmin': '1.1'},
    'refused-ccp-of-0': {**HOUSE, 'Ccp': '0'},
    'refused-negative-power-at-rest': {**HOUSE, 'Val_Paux0': '-1'},
    'refused-negative-losses': {**HOUSE, 'Val_Pertes40': '-1'},
    'refused-no-gas': {**HOUSE, 'Pabs_pivot': '0'},
    'refused-gue-of-0': {**HOUSE, 'GUE_pivot': '0'},
    'refused-efficiency-of-0': {**HOUSE, 'Val_Rdtcomb': '0'},
    'refused-efficiency-that-becomes-0': {**JUSTIFIED, 'Idechangeur': 'yes', 'Val_Rdtcomb': '0.1'},
}

MEETS = 'both lines give the same value exactly at this power'
AT_THE_LIMIT = {
    'Paux0_defaut: P_nom <= P_petit -> P_nom < P_petit': MEETS,
    'Paux0_defaut: P_nom >= P_grand_fr -> P_nom > P_grand_fr': MEETS,
    'Paux0_defaut: P_nom >= P_grand -> P_nom > P_grand': MEETS,
    'Pertes40_defaut: P_nom <= P_petit_fr -> P_nom < P_petit_fr': MEETS,
    'Pertes40_defaut: P_nom >= P_grand_fr -> P_nom > P_grand_fr': MEETS,
    'domain: Rdtcomb > 0 -> Rdtcomb >= 0': 'only an efficiency of 6/55 gives exactly 0, which no decimal number is',
}
