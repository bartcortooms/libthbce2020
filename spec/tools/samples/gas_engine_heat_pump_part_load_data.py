from samples import pick

STATUS = ['certified', 'justified', 'default']


def draw(rng):
    return {
        'Fonct_moteur': rng.choice(['variable', 'variable', 'on-off']), 'Statut_LR': rng.choice(STATUS), 'LRcontmin': pick(rng, 0.2, 0.9, 2),
        'Statut_Ccp': rng.choice(STATUS), 'Ccp': pick(rng, 0.6, 1.2, 2), 'Statut_Paux0': rng.choice(['known', 'default']), 'Val_Paux0': pick(rng, 0, 500, 0),
        'Statut_uint': rng.choice(['declared', 'default']), 'Val_Paux_uint': pick(rng, 0, 4000, 0), 'Pabs_p': pick(rng, 5000, 80000, 0),
    }


HOUSE = {
    'Fonct_moteur': 'variable', 'Statut_LR': 'default', 'LRcontmin': '0', 'Statut_Ccp': 'default', 'Ccp': '0', 'Statut_Paux0': 'default', 'Val_Paux0': '0',
    'Statut_uint': 'default', 'Val_Paux_uint': '0', 'Pabs_p': '20000',
}
KNOWN = {**HOUSE, 'LRcontmin': '0.35', 'Ccp': '1.15', 'Val_Paux0': '40', 'Val_Paux_uint': '700', 'Statut_Paux0': 'known', 'Statut_uint': 'declared'}

NAMED = {
    'default': HOUSE,
    'on-off': {**HOUSE, 'Fonct_moteur': 'on-off'},
    **{f'load-{one}-ccp-{other}': {**KNOWN, 'Statut_LR': one, 'Statut_Ccp': other} for one in STATUS for other in STATUS},
    **{f'on-off-with-{status}-values': {**KNOWN, 'Fonct_moteur': 'on-off', 'Statut_LR': status, 'Statut_Ccp': status} for status in ('certified', 'justified')},
    'on-off-with-a-value-that-would-be-refused': {**KNOWN, 'Fonct_moteur': 'on-off', 'Statut_LR': 'justified', 'LRcontmin': '0.99'},
    'only-the-power-at-rest-is-known': {**KNOWN, 'Statut_uint': 'default'},
    'only-the-indoor-units-are-known': {**KNOWN, 'Statut_Paux0': 'default'},
    'no-indoor-units': {**KNOWN, 'Val_Paux_uint': '0'},
    'nothing-used-at-rest': {**KNOWN, 'Val_Paux0': '0'},
    'highest-justified-minimum-load': {**KNOWN, 'Statut_LR': 'justified', 'LRcontmin': '0.94'},
    'refused-justified-minimum-load-of-1': {**KNOWN, 'Statut_LR': 'justified', 'LRcontmin': '0.95'},
    'refused-certified-minimum-load-of-1': {**KNOWN, 'Statut_LR': 'certified', 'LRcontmin': '1'},
    'refused-minimum-load-of-0': {**KNOWN, 'Statut_LR': 'certified', 'LRcontmin': '0'},
    'refused-negative-minimum-load': {**KNOWN, 'LRcontmin': '-0.1'},
    'refused-ccp-of-0': {**KNOWN, 'Statut_Ccp': 'certified', 'Ccp': '0'},
    'refused-negative-ccp': {**KNOWN, 'Ccp': '-0.1'},
    'refused-negative-power-at-rest': {**KNOWN, 'Val_Paux0': '-1'},
    'refused-negative-indoor-units': {**KNOWN, 'Val_Paux_uint': '-1'},
    'refused-no-gas': {**HOUSE, 'Pabs_p': '0'},
}
