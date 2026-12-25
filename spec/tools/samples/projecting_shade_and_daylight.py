from samples import pick


def material(rng):
    """Transmission and openness. The openness is at most the transmission."""
    tau = rng.choice(['0', '0.05', '0.1', '0.15', '0.2', pick(rng, 0, 1, 2)])
    return {'tau': tau, 'C_o': rng.choice(['0', tau, str(round(float(tau) * rng.uniform(0, 1), 3))])}


def draw(rng):
    H = pick(rng, 0.4, 2.6, 2)
    return {'L': pick(rng, 0.4, 4), 'H': H, 'e': rng.choice(['0.04', pick(rng, 0.1, 1, 2), pick(rng, 0.1, 1, 2)]),
            'beta_b': rng.choice(['90', '90', '60', '75', pick(rng, 60, 120, 0)]), 'theta': rng.choice(['0', '90', '180', '270', pick(rng, 0, 359, 0), pick(rng, 0, 359, 0)]),
            'l_pp': rng.choice([H, pick(rng, 0.1, 1.2, 2), pick(rng, 0.1, 4, 2)]), 'beta_pp': rng.choice(['45', '90', '30', '100', pick(rng, 45, 90, 0)]), **material(rng)}


# A south window of 1.2 m by 1.2 m, in a wall of 40 cm (K = 1.5), below a cloth of 90 cm at 60°.
CLOTH = {'L': '1.2', 'H': '1.2', 'e': '0.4', 'beta_b': '90', 'theta': '0', 'l_pp': '0.9', 'beta_pp': '60', 'tau': '0.1', 'C_o': '0.05'}
# Every entry is one of the tables: K 1, a length equal to the height, 45°, opaque.
CORNER = {'L': '1', 'H': '1', 'e': '0.5', 'beta_b': '90', 'theta': '0', 'l_pp': '1', 'beta_pp': '45', 'tau': '0', 'C_o': '0'}
K_2 = {'L': '1.2', 'H': '1.2', 'e': '0.3'}   # K is exactly 2

# Cases chosen for a reason. The name says which.
NAMED = {
    'cloth': CLOTH,
    'all-entries-in-the-table': CORNER,
    'open-cloth-in-the-table': {**CORNER, 'theta': '90', 'l_pp': '0.5', 'beta_pp': '90', 'tau': '0.2', 'C_o': '0.2'},
    'middle-form-and-length': {**CORNER, **K_2, 'theta': '180', 'l_pp': '0.6', 'beta_pp': '90', 'tau': '0.2'},
    'very-short-shade': {**CLOTH, 'l_pp': '0.05'},
    'deep-and-open-cover': {**CLOTH, 'l_pp': '3', 'beta_pp': '90', 'tau': '0.6', 'C_o': '0.6'},
    'very-thin-wall': {**CLOTH, 'e': '0.04'},
    'very-small-window-in-a-very-thin-wall': {**CORNER, 'L': '0.3', 'H': '0.3', 'e': '0.04', 'l_pp': '0.3'},
    'very-thick-wall': {**CLOTH, 'e': '1'},
    'open-cloth-that-darkens': {**CORNER, 'beta_pp': '90', 'tau': '0.2', 'C_o': '0.2'},
    'no-material-at-all': {**CLOTH, 'tau': '1', 'C_o': '1'},
    'refused-wall-without-thickness': {**CLOTH, 'e': '0'},
    'south-west': {**CLOTH, 'theta': '45'},
    'north-west': {**CLOTH, 'theta': '135'},
    'south-east': {**CLOTH, 'theta': '315'},
    'east': {**CLOTH, 'theta': '270'},
    'window-that-leans-back': {**CLOTH, 'beta_b': '60', 'theta': '180'},
    'window-that-leans-forward': {**CLOTH, 'beta_b': '110'},
    'shade-that-hangs-low': {**CLOTH, 'beta_pp': '20'},
    'shade-that-points-up': {**CLOTH, 'beta_pp': '120'},
    'halfway-between-the-values': {**CORNER, 'theta': '45', 'l_pp': '0.75', 'beta_pp': '67.5', 'tau': '0.1', 'C_o': '0.1'},
    'refused-slope-below-60': {**CLOTH, 'beta_b': '59'},
    'refused-slope-of-180': {**CLOTH, 'beta_b': '180'},
    'refused-no-shade': {**CLOTH, 'l_pp': '0'},
    'refused-angle-of-0': {**CLOTH, 'beta_pp': '0'},
    'refused-angle-of-180': {**CLOTH, 'beta_pp': '180'},
    'refused-more-holes-than-light': {**CLOTH, 'tau': '0.1', 'C_o': '0.2'},
    'refused-negative-openness': {**CLOTH, 'C_o': '-0.1'},
    'refused-transmission-above-1': {**CLOTH, 'tau': '1.1'},
    'refused-window-without-width': {**CLOTH, 'L': '0'},
    'refused-window-without-height': {**CLOTH, 'H': '0'},
    'refused-direction-of-360': {**CLOTH, 'theta': '360'},
    'refused-negative-direction': {**CLOTH, 'theta': '-90'},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'forme: K_table < K_middle -> K_table <= K_middle': 'The two straight lines meet here.',
    'rang: r_table < r_half -> r_table <= r_half': 'The two straight lines meet here.',
    'ligne: ecart < 90 -> ecart <= 90': 'The two straight lines meet here.',
    'domain: H > 0 -> H >= 0': 'The length of the shade is divided by the height, which is refused too.',
    'domain: e > 0 -> e >= 0': 'Formula 216 then divides by zero, which is refused too.',
}
