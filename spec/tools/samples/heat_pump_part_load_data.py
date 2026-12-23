from samples import pick

STATUS = ['certified', 'justified', 'default']


def draw(rng):
    usage = rng.choice(['heating', 'cooling', 'cooling', 'hot-water'])
    several = 'no' if usage == 'hot-water' else rng.choice(['no', 'yes'])
    return {
        'usage': usage, 'several_uses': several, 'Pabs_pivot_usage': pick(rng, 0.3, 4), 'Pabs_pivot_ch': pick(rng, 0.3, 4),
        'Statut_taux': rng.choice([*STATUS, 'default']), 'Taux': pick(rng, 0, 0.06, 3), 'Statut_fonct_part': rng.choice(['declared', 'declared', 'default']),
        'Fonc_compr': rng.choice(['continuous', 'continuous', 'on-off']), 'Statut_fonct_continu': rng.choice(STATUS),
        'LRcontmin': pick(rng, 0.15, 0.9, 2), 'Ccp': pick(rng, 0.7, 1.5, 2), 'Typo_emetteur': rng.choice(['1', '2', '3', '4']),
    }


# Invented numbers, not those of a product.
HEATING = {'usage': 'heating', 'several_uses': 'no', 'Pabs_pivot_usage': '1.6', 'Pabs_pivot_ch': '0', 'Statut_taux': 'certified', 'Taux': '0.015',
           'Statut_fonct_part': 'declared', 'Fonc_compr': 'continuous', 'Statut_fonct_continu': 'certified', 'LRcontmin': '0.3', 'Ccp': '1.1', 'Typo_emetteur': '2'}
JUSTIFIED = {**HEATING, 'Statut_taux': 'justified', 'Statut_fonct_continu': 'justified'}
DEFAULT = {**HEATING, 'Statut_taux': 'default', 'Taux': '0', 'Statut_fonct_continu': 'default', 'LRcontmin': '1', 'Ccp': '1'}
WATER = {**DEFAULT, 'usage': 'hot-water', 'Pabs_pivot_usage': '0.45'}
COOLING = {**DEFAULT, 'usage': 'cooling', 'Pabs_pivot_usage': '1.2'}
ON_OFF = {**HEATING, 'Fonc_compr': 'on-off'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'certified': HEATING,
    'justified': JUSTIFIED,
    'default-heating': DEFAULT,
    'default-hot-water': WATER,
    'default-cooling': COOLING,
    'reversible-cooling-takes-the-values-of-heating': {**COOLING, 'several_uses': 'yes', 'Pabs_pivot_ch': '1.6'},
    'heating-of-a-machine-with-hot-water': {**DEFAULT, 'several_uses': 'yes', 'Pabs_pivot_usage': '0', 'Pabs_pivot_ch': '1.6'},
    'floor-built-into-the-structure': {**DEFAULT, 'Typo_emetteur': '1'},
    'fan-coils': {**DEFAULT, 'Typo_emetteur': '3'},
    'air': {**DEFAULT, 'Typo_emetteur': '4'},
    'on-off-ignores-the-minimum-load': ON_OFF,
    'part-load-unknown-counts-as-on-off': {**DEFAULT, 'Statut_fonct_part': 'default'},
    'part-load-unknown-ignores-entered-values': {**HEATING, 'Statut_fonct_part': 'default'},
    'default-ignores-the-entered-share': {**DEFAULT, 'Taux': '0.05'},
    'nothing-used-at-rest': {**HEATING, 'Taux': '0'},
    'share-at-the-limit-of-the-check': {**HEATING, 'LRcontmin': '0.4', 'Ccp': '1', 'Taux': '0.12'},
    'on-off-share-at-the-limit-of-the-check': {**ON_OFF, 'Taux': '0.3'},
    'justified-minimum-load-reaches-1': {**JUSTIFIED, 'LRcontmin': '0.95'},
    'certified-minimum-load-of-1': {**HEATING, 'LRcontmin': '1'},
    'better-by-a-factor-2-at-part-load': {**HEATING, 'Ccp': '2'},
    'refused-share-above-the-limit-of-the-check': {**HEATING, 'LRcontmin': '0.4', 'Ccp': '1', 'Taux': '0.121'},
    'refused-on-off-share-above-the-limit-of-the-check': {**ON_OFF, 'Taux': '0.31'},
    'refused-justified-share-passes-the-limit-of-the-check': {**HEATING, 'Statut_taux': 'justified', 'LRcontmin': '0.4', 'Ccp': '1', 'Taux': '0.12'},
    'refused-justified-minimum-load-above-1': {**JUSTIFIED, 'LRcontmin': '0.96'},
    'refused-hot-water-of-a-machine-that-also-heats': {**WATER, 'several_uses': 'yes', 'Pabs_pivot_ch': '1.6'},
    'refused-no-power': {**HEATING, 'Pabs_pivot_usage': '0'},
    'refused-no-power-for-heating': {**HEATING, 'several_uses': 'yes'},
    'refused-negative-power': {**HEATING, 'Pabs_pivot_usage': '-1', 'several_uses': 'yes', 'Pabs_pivot_ch': '1.6'},
    'refused-negative-power-for-heating': {**HEATING, 'Pabs_pivot_ch': '-1'},
    'refused-negative-share': {**HEATING, 'Taux': '-0.01'},
    'refused-share-above-1': {**DEFAULT, 'Taux': '1.1'},
    'unused-share-of-1': {**DEFAULT, 'Taux': '1'},
    'refused-minimum-load-of-0': {**ON_OFF, 'LRcontmin': '0'},
    'refused-minimum-load-above-1': {**ON_OFF, 'LRcontmin': '1.1'},
    'refused-no-heat-at-the-minimum-load': {**HEATING, 'Ccp': '0'},
    'refused-ccp-above-2': {**HEATING, 'Ccp': '2.1'},
}
