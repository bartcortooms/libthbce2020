from samples import pick

# Three different ways follow the option each-its-own of the reading one-way-for-all-three. The formulas are the same, and mixed ways test them better.
WAYS = ['certifie', 'justifie', 'declare', 'defaut']


def draw(rng):
    sun = rng.random()
    if sun < 0.15:
        light = {'Drp_ev': '0', 'Dfp_ev': '0', 'Rrp_ev': '0'}
    elif sun < 0.3:
        light = {'Drp_ev': '0', 'Dfp_ev': pick(rng, 0, 20, 2), 'Rrp_ev': pick(rng, 0, 2, 2)}
    else:
        light = {'Drp_ev': pick(rng, 0, 950, 0), 'Dfp_ev': pick(rng, 5, 300, 0), 'Rrp_ev': pick(rng, 0, 60, 1)}
    air = pick(rng, -10, 38)
    return {
        **light, 'theta': pick(rng, 0, 1.57, 3), 'T_e': air, 'T_eciel': str(round(float(air) - float(pick(rng, 0, 22)), 1)),
        'beta': rng.choice(['0', '30', '90', pick(rng, 0, 90, 0)]),
        'techno': rng.choice(['mono', 'multi', 'CdTe', 'CIS', 'amorphe', 'autre']), 'face_arriere': rng.choice(['libre', 'confine', 'autre', 'defaut']),
        'voie_Pc': rng.choice(WAYS), 'voie_mu': rng.choice(WAYS), 'voie_NOCT': rng.choice(WAYS),
        'Pc_saisie': pick(rng, 80, 450, 0), 'mu_saisie': rng.choice(['0', pick(rng, 0.0012, 0.006, 4), pick(rng, 0.0012, 0.006, 4)]),
        'NOCT_saisie': pick(rng, 40, 60, 0), 'S': pick(rng, 1.4, 2.4, 2), 'N': rng.choice(['1', '8', '12', '24'])}


ROOF = {
    'Drp_ev': '620', 'Dfp_ev': '140', 'Rrp_ev': '10', 'theta': '0.4', 'T_e': '18', 'T_eciel': '6', 'beta': '30', 'techno': 'mono', 'face_arriere': 'confine',
    'voie_Pc': 'certifie', 'voie_mu': 'certifie', 'voie_NOCT': 'certifie', 'Pc_saisie': '400', 'mu_saisie': '0.0035', 'NOCT_saisie': '45', 'S': '1.95', 'N': '8'}
NIGHT = {**ROOF, 'Drp_ev': '0', 'Dfp_ev': '0', 'Rrp_ev': '0', 'theta': '1.5', 'T_e': '4', 'T_eciel': '-9'}
DIRECT = {**ROOF, 'Dfp_ev': '0', 'Rrp_ev': '0'}
DUSK = {**ROOF, 'Drp_ev': '0', 'Rrp_ev': '0', 'theta': '1.57'}
HOT = {**ROOF, 'Drp_ev': '1000', 'theta': '0', 'T_e': '40', 'T_eciel': '35', 'beta': '90', 'NOCT_saisie': '90', 'voie_NOCT': 'declare', 'mu_saisie': '0.006', 'voie_mu': 'declare'}


def ways(way):
    return {'voie_Pc': way, 'voie_mu': way, 'voie_NOCT': way}


# Cases chosen for a reason. The name says which.
NAMED = {
    'sunny-hour-on-a-roof': ROOF,
    'night': NIGHT,
    'sun-straight-in-front': {**DIRECT, 'theta': '0'},
    'sun-at-sixty-degrees': {**DIRECT, 'theta': '1.04719755'},
    'sun-at-eighty-degrees': {**DIRECT, 'theta': '1.3962634'},
    'sun-beyond-87-degrees': {**ROOF, 'theta': '1.56'},
    'sun-along-the-panel': {**DIRECT, 'theta': '1.57'},
    'flat-panels': {**ROOF, 'beta': '0', 'Rrp_ev': '0'},
    'vertical-panels': {**ROOF, 'beta': '90', 'Rrp_ev': '80'},
    'only-diffuse-light': {**ROOF, 'Drp_ev': '0', 'Rrp_ev': '0'},
    'only-light-from-the-ground': {**ROOF, 'beta': '60', 'Drp_ev': '0', 'Dfp_ev': '0', 'Rrp_ev': '100'},
    'tested-by-a-laboratory': {**ROOF, **ways('justifie')},
    'only-declared': {**ROOF, **ways('declare')},
    'declared-below-the-least-loss-per-degree': {**ROOF, **ways('declare'), 'mu_saisie': '0.003'},
    'declared-with-the-lowest-noct': {**ROOF, **ways('declare'), 'NOCT_saisie': '40'},
    'nothing-known': {**ROOF, **ways('defaut')},
    'only-the-peak-power-certified': {**ROOF, 'voie_mu': 'defaut', 'voie_NOCT': 'declare'},
    'multicrystalline-by-default': {**ROOF, **ways('defaut'), 'techno': 'multi'},
    'cadmium-telluride-by-default': {**ROOF, **ways('defaut'), 'techno': 'CdTe'},
    'cis-by-default': {**ROOF, **ways('defaut'), 'techno': 'CIS'},
    'amorphous-by-default': {**ROOF, **ways('defaut'), 'techno': 'amorphe'},
    'another-technology-by-default': {**ROOF, **ways('defaut'), 'techno': 'autre'},
    'declared-noct-of-fifty': {**ROOF, **ways('declare'), 'NOCT_saisie': '50'},
    'free-back': {**ROOF, 'face_arriere': 'libre'},
    'half-closed-back': {**ROOF, 'face_arriere': 'autre'},
    'unknown-back': {**ROOF, 'face_arriere': 'defaut'},
    'dusk': {**DUSK, 'Dfp_ev': '3'},
    'light-too-weak-to-count': {**DUSK, 'Dfp_ev': '0.0005'},
    'weak-light-without-a-correction': {**DUSK, 'Dfp_ev': '0.0005', 'techno': 'CdTe'},
    'light-below-the-least-of-the-logarithm': {**DUSK, 'Dfp_ev': '0.00005'},
    'power-that-does-not-depend-on-the-temperature': {**ROOF, 'techno': 'amorphe', 'mu_saisie': '0'},
    'cold-clear-day': {**ROOF, 'Drp_ev': '900', 'theta': '0.1', 'T_e': '-8', 'T_eciel': '-25', 'face_arriere': 'libre'},
    'very-hot-panels': HOT,
    'panels-without-power': {**ROOF, 'Pc_saisie': '0'},
    'as-much-power-as-the-panel-absorbs': {**ROOF, 'Pc_saisie': '450', 'S': '0.5'},
    'one-panel': {**ROOF, 'N': '1'},
    'refused-slope-above-ninety': {**ROOF, 'beta': '91'},
    'refused-slope-below-zero': {**ROOF, 'beta': '-1'},
    'refused-angle-in-degrees': {**ROOF, 'theta': '23'},
    'refused-negative-angle': {**ROOF, 'theta': '-0.1'},
    'refused-negative-direct-light': {**ROOF, 'Drp_ev': '-1'},
    'refused-negative-diffuse-light': {**ROOF, 'Dfp_ev': '-1'},
    'refused-negative-light-from-the-ground': {**ROOF, 'Rrp_ev': '-1'},
    'refused-panels-without-area': {**ROOF, 'S': '0'},
    'refused-half-a-panel': {**ROOF, 'N': '7.5'},
    'refused-no-panels': {**ROOF, 'N': '0'},
    'refused-negative-peak-power': {**ROOF, 'Pc_saisie': '-1'},
    'refused-loss-per-degree-above-the-table': {**ROOF, 'mu_saisie': '0.0061'},
    'refused-negative-loss-per-degree': {**ROOF, 'mu_saisie': '-0.001'},
    'refused-noct-below-the-table': {**ROOF, 'NOCT_saisie': '39.9'},
    'refused-noct-above-the-table': {**ROOF, 'NOCT_saisie': '90.1'},
    'refused-more-power-than-sunlight': {**ROOF, 'S': '0.4'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: theta <= pi() / 2 -> theta < pi() / 2': 'No decimal number is exactly half of pi.',
    'domain: S > 0 -> S >= 0': 'Refused either way: the peak power is divided by it.',
}
