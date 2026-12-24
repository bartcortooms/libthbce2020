from samples import pick

STATUS = ('certified', 'justified', 'default')
ORDINARY = {'Pabs_pivot': '0.5', 'Statut_taux': 'default', 'Taux': '0', 'Fonct_compr': 'on-off', 'Statut_fonct_continu': 'default', 'LRcontmin': '1', 'Ccp': '1',
            'Statut_D_eq': 'default', 'D_eq_mesure': '0'}
SLOW = {**ORDINARY, 'Fonct_compr': 'continuous', 'Statut_fonct_continu': 'certified', 'LRcontmin': '0.35', 'Ccp': '1.2'}


def draw(rng):
    return {'Pabs_pivot': pick(rng, 0.2, 1.5, 2), 'Statut_taux': rng.choice(STATUS), 'Taux': pick(rng, 0, 0.1, 3), 'Fonct_compr': rng.choice(('none', 'continuous', 'continuous', 'continuous', 'on-off')),
            'Statut_fonct_continu': rng.choice(STATUS), 'LRcontmin': pick(rng, 0.1, 0.95, 2), 'Ccp': pick(rng, 0.7, 1.5, 2), 'Statut_D_eq': rng.choice(STATUS), 'D_eq_mesure': pick(rng, 0, 3, 1)}


# Cases chosen for a reason. The name says which. The numbers are invented and not those of a product.
NAMED = {
    'nothing-known': ORDINARY,
    'test-that-counted-the-auxiliaries': {**ORDINARY, 'Statut_taux': 'certified'},
    'share-certified': {**ORDINARY, 'Statut_taux': 'certified', 'Taux': '0.03'},
    'share-justified': {**ORDINARY, 'Statut_taux': 'justified', 'Taux': '0.03'},
    'share-of-everything': {**ORDINARY, 'Statut_taux': 'certified', 'Taux': '1'},
    'slows-down-certified': SLOW,
    'slows-down-justified': {**SLOW, 'Statut_fonct_continu': 'justified'},
    'slows-down-default': {**SLOW, 'Statut_fonct_continu': 'default'},
    'justified-minimum-load-of-0.95': {**SLOW, 'Statut_fonct_continu': 'justified', 'LRcontmin': '0.95'},
    'certified-minimum-load-of-1': {**SLOW, 'LRcontmin': '1', 'Ccp': '2'},
    'kind-0': {**SLOW, 'Fonct_compr': 'none'},
    'start-certified': {**ORDINARY, 'Statut_D_eq': 'certified', 'D_eq_mesure': '1.5'},
    'start-justified': {**ORDINARY, 'Statut_D_eq': 'justified', 'D_eq_mesure': '1.5'},
    'on-off-with-a-minimum-load-without-effect': {**SLOW, 'Fonct_compr': 'on-off', 'Statut_fonct_continu': 'justified', 'LRcontmin': '0.98'},
    'refused-minimum-load-above-full-load': {**SLOW, 'Statut_fonct_continu': 'justified', 'LRcontmin': '0.96'},
    'refused-minimum-load-0': {**SLOW, 'LRcontmin': '0'},
    'refused-minimum-load-entered-above-1': {**SLOW, 'LRcontmin': '1.01'},
    'refused-ccp-0': {**SLOW, 'Ccp': '0'},
    'refused-ccp-above-2': {**SLOW, 'Ccp': '2.01'},
    'refused-share-above-1': {**ORDINARY, 'Taux': '1.01'},
    'refused-negative-share': {**ORDINARY, 'Taux': '-0.01'},
    'refused-negative-time': {**ORDINARY, 'D_eq_mesure': '-0.1'},
    'refused-no-power': {**ORDINARY, 'Pabs_pivot': '0'},
}
