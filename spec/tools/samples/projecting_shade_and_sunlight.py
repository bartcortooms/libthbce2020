from samples import pick


def material(rng):
    """Transmission and openness. The openness is at most the transmission."""
    tau = rng.choice(['0', '0.05', '0.1', '0.15', '0.2', pick(rng, 0, 1, 2)])
    return {'tau': tau, 'C_o': rng.choice(['0', tau, str(round(float(tau) * rng.uniform(0, 1), 3))])}


def draw(rng):
    H = pick(rng, 0.4, 2.6, 2)
    return {'conditions': rng.choice(['C-clim', 'C-ch', 'E']), 'L': pick(rng, 0.4, 4), 'H': H, 'd_pext': rng.choice(['0', '0.03', pick(rng, 0.05, 0.6, 2), pick(rng, 0.05, 0.6, 2)]),
            'beta_b': rng.choice(['90', '90', '90', '60', '75', '45', pick(rng, 60, 120, 0)]), 'theta': rng.choice(['0', '90', '180', '270', pick(rng, 0, 359, 0), pick(rng, 0, 359, 0)]),
            'l_pp': rng.choice([H, pick(rng, 0.1, 1.2, 2), pick(rng, 0.1, 4, 2)]), 'beta_pp': rng.choice(['45', '90', '30', '100', pick(rng, 45, 90, 0)]), **material(rng)}


# A south window of 1.2 m by 1.2 m, glass 24 cm behind the face of the wall (Ks = 2.5), below a cloth of 90 cm at 60°.
CLOTH = {'conditions': 'E', 'L': '1.2', 'H': '1.2', 'd_pext': '0.24', 'beta_b': '90', 'theta': '0', 'l_pp': '0.9', 'beta_pp': '60', 'tau': '0.1', 'C_o': '0.05'}
# Every entry is one of the tables: Ks 1.5, a length equal to the height, 45°, opaque.
CORNER = {'conditions': 'C-clim', 'L': '1', 'H': '1', 'd_pext': '0.5', 'beta_b': '90', 'theta': '0', 'l_pp': '1', 'beta_pp': '45', 'tau': '0', 'C_o': '0'}
KS_7 = {'L': '1.4', 'H': '1.4', 'd_pext': '0.1'}   # Ks is exactly 7

# Cases chosen for a reason. The name says which.
NAMED = {
    'cloth-in-summer': CLOTH,
    'cloth-in-a-cooled-room': {**CLOTH, 'conditions': 'C-clim'},
    'cloth-in-the-heating-season': {**CLOTH, 'conditions': 'C-ch'},
    'all-entries-in-the-table': CORNER,
    'open-cloth-in-the-table': {**CORNER, 'theta': '90', 'l_pp': '0.5', 'beta_pp': '90', 'tau': '0.2', 'C_o': '0.2'},
    'middle-form-and-length': {**CORNER, **KS_7, 'theta': '180', 'l_pp': '0.7', 'beta_pp': '90', 'tau': '0.2'},
    'very-short-shade': {**CLOTH, 'l_pp': '0.05'},
    'deep-and-open-cover': {**CLOTH, 'l_pp': '3', 'beta_pp': '90', 'tau': '0.6', 'C_o': '0.6'},
    'flush-glass': {**CLOTH, 'd_pext': '0'},
    'glass-4-cm-behind-the-face': {**CLOTH, 'd_pext': '0.04'},
    'glass-5-cm-behind-the-face': {**CLOTH, 'd_pext': '0.05'},
    'very-deep-reveal': {**CLOTH, 'd_pext': '1'},
    'south-west': {**CLOTH, 'theta': '45'},
    'north-west': {**CLOTH, 'theta': '135'},
    'south-east': {**CLOTH, 'theta': '315'},
    'east': {**CLOTH, 'theta': '270'},
    'window-that-leans-back': {**CLOTH, 'beta_b': '60', 'theta': '180'},
    'window-that-leans-forward': {**CLOTH, 'beta_b': '110'},
    'shade-that-hangs-low': {**CLOTH, 'beta_pp': '20'},
    'shade-that-points-up': {**CLOTH, 'beta_pp': '120'},
    'halfway-between-the-values': {**CORNER, 'theta': '45', 'l_pp': '0.75', 'beta_pp': '67.5', 'tau': '0.1', 'C_o': '0.1'},
    'no-material-at-all': {**CLOTH, 'tau': '1', 'C_o': '1'},
    'window-that-slopes-just-below-60': {**CLOTH, 'beta_b': '59'},
    'window-in-a-roof': {**CLOTH, 'beta_b': '30', 'theta': '90'},
    'window-that-lies-flat': {**CLOTH, 'beta_b': '0'},
    'refused-negative-slope': {**CLOTH, 'beta_b': '-1'},
    'refused-slope-of-180': {**CLOTH, 'beta_b': '180'},
    'refused-no-shade': {**CLOTH, 'l_pp': '0'},
    'refused-angle-of-0': {**CLOTH, 'beta_pp': '0'},
    'refused-angle-of-180': {**CLOTH, 'beta_pp': '180'},
    'refused-more-holes-than-light': {**CLOTH, 'tau': '0.1', 'C_o': '0.2'},
    'refused-negative-openness': {**CLOTH, 'C_o': '-0.1'},
    'refused-transmission-above-1': {**CLOTH, 'tau': '1.1'},
    'refused-glass-in-front-of-the-wall': {**CLOTH, 'd_pext': '-0.05'},
    'refused-window-without-width': {**CLOTH, 'L': '0'},
    'refused-window-without-height': {**CLOTH, 'H': '0'},
    'refused-direction-of-360': {**CLOTH, 'theta': '360'},
    'refused-negative-direction': {**CLOTH, 'theta': '-90'},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'forme: Ks_table < Ks_middle -> Ks_table <= Ks_middle': 'The two straight lines meet here.',
    'rang: r_table < r_half -> r_table <= r_half': 'The two straight lines meet here.',
    'cote: ecart < 90 -> ecart <= 90': 'The two straight lines meet here.',
    'domain: H > 0 -> H >= 0': 'The length of the shade is divided by the height, which is refused too.',
}
