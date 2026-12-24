from samples import pick

STATUS = ['certified', 'justified', 'declared', 'default']


def draw(rng):
    return {
        'air': rng.choice(['mixed', 'extract']), 'Pabs_pivot_ch_air_extrait': pick(rng, 0.3, 2, 2), 'Pabs_pivot_ch_melange': pick(rng, 0.3, 2, 2),
        'Statut_taux': rng.choice(STATUS), 'Taux': pick(rng, 0, 0.06, 3), 'Statut_fonctionnement': rng.choice(STATUS),
        'LRcontmin': pick(rng, 0.15, 0.9, 2), 'Ccp': pick(rng, 0.7, 1.5, 2), 'D_eq_saisi': rng.choice(['0.5', pick(rng, 0, 2)]), 'Typo_emetteur': rng.choice(['3', '4']),
    }


# Invented numbers, not those of a product.
CERTIFIED = {'air': 'mixed', 'Pabs_pivot_ch_air_extrait': '0.8', 'Pabs_pivot_ch_melange': '1.2', 'Statut_taux': 'certified', 'Taux': '0.015',
             'Statut_fonctionnement': 'certified', 'LRcontmin': '0.3', 'Ccp': '1.1', 'D_eq_saisi': '0.5', 'Typo_emetteur': '3'}
DEFAULT = {**CERTIFIED, 'Pabs_pivot_ch_air_extrait': '0.9', 'Pabs_pivot_ch_melange': '1.3', 'Statut_taux': 'default', 'Taux': '0', 'Statut_fonctionnement': 'default', 'LRcontmin': '1', 'Ccp': '1'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'certified': CERTIFIED,
    'justified': {**CERTIFIED, 'Statut_taux': 'justified', 'Statut_fonctionnement': 'justified'},
    'declared': {**CERTIFIED, 'Statut_taux': 'declared', 'Statut_fonctionnement': 'declared'},
    'default': DEFAULT,
    'default-on-extracted-air-alone': {**DEFAULT, 'air': 'extract'},
    'default-ignores-entered-values': {**CERTIFIED, 'Statut_taux': 'default', 'Statut_fonctionnement': 'default', 'D_eq_saisi': '2'},
    'lost-time-fitted-to-tests': {**CERTIFIED, 'D_eq_saisi': '0.8'},
    'no-lost-time': {**CERTIFIED, 'D_eq_saisi': '0'},
    'air-emitters': {**DEFAULT, 'Typo_emetteur': '4'},
    'nothing-used-at-rest': {**CERTIFIED, 'Taux': '0'},
    'smallest-load-reaches-1': {**CERTIFIED, 'LRcontmin': '0.95'},
    'unused-share-of-1': {**DEFAULT, 'Taux': '1'},
    'better-by-a-factor-2-at-part-load': {**CERTIFIED, 'Ccp': '2'},
    'lost-time-at-its-bound': {**CERTIFIED, 'D_eq_saisi': '60'},
    'refused-smallest-load-above-1-after-the-correction': {**CERTIFIED, 'LRcontmin': '0.96'},
    'refused-no-power-with-extracted-air': {**DEFAULT, 'Pabs_pivot_ch_air_extrait': '0'},
    'refused-no-power-with-the-mixture': {**DEFAULT, 'Pabs_pivot_ch_melange': '0'},
    'refused-negative-share': {**CERTIFIED, 'Taux': '-0.01'},
    'refused-share-above-1': {**DEFAULT, 'Taux': '1.1'},
    'refused-smallest-load-of-0': {**DEFAULT, 'LRcontmin': '0'},
    'refused-smallest-load-above-1': {**DEFAULT, 'LRcontmin': '1.1'},
    'refused-no-heat-at-the-smallest-load': {**DEFAULT, 'Ccp': '0'},
    'refused-ccp-above-2': {**DEFAULT, 'Ccp': '2.1'},
    'refused-negative-lost-time': {**DEFAULT, 'D_eq_saisi': '-0.5'},
    'refused-lost-time-above-an-hour': {**DEFAULT, 'D_eq_saisi': '61'},
}
