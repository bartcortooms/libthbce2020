from samples import pick

HEIGHTS = ['tau_0', 'tau_15', 'tau_30', 'tau_45', 'tau_60', 'tau_75']


def sky(rng, count):
    """Some hours with sun, spread over the year. One of them is around noon in July, so that every window but one to the north has sun on it."""
    hours = sorted(rng.sample(range(1, 8761), count) + [4620])
    hours = sorted(set(hours))
    sun = [(pick(rng, -120, 120, 0), pick(rng, 1, 64, 0), pick(rng, 0, 900, 0)) for _ in hours]
    return {'t': [str(t) for t in hours], 'psi': [s[0] for s in sun], 'gamma': [s[1] for s in sun], 'I_Dn': [s[2] for s in sun]}


def draw(rng):
    falling = sorted((pick(rng, 0, 0.9, 2) for _ in HEIGHTS), key=float, reverse=True)
    thick = rng.choice(['0.002', '0.01'])
    return {'conditions': rng.choice(['C-clim', 'C-ch', 'E']), 'slats': rng.choice(['own', 'own', 'typical']), 'L': pick(rng, 0.4, 4), 'H': pick(rng, 0.4, 2.6),
            'd_pext': rng.choice(['0', '0.04', pick(rng, 0.05, 0.6, 2), pick(rng, 0.05, 0.6, 2)]), 'theta': rng.choice(['0', '90', '180', '270', pick(rng, 0, 359, 0), pick(rng, 0, 359, 0)]),
            'L_lame': pick(rng, 0.12, 0.3, 2), 'e_lame': thick, **dict(zip(HEIGHTS, falling)), 'tau_ciel': pick(rng, 0.1, 0.9, 2), 'tau_sol': pick(rng, 0.1, 0.9, 2), **sky(rng, 8)}


# The slats of Table 37 in front of a south window of 1.4 m by 1.4 m with Ks = 7, and one sunny hour in each of six months.
SLATS = {'conditions': 'C-clim', 'slats': 'own', 'L': '1.4', 'H': '1.4', 'd_pext': '0.1', 'theta': '0', 'L_lame': '0.15', 'e_lame': '0.01',
         'tau_0': '0.67', 'tau_15': '0.58', 'tau_30': '0.47', 'tau_45': '0.33', 'tau_60': '0.09', 'tau_75': '0.05', 'tau_ciel': '0.42', 'tau_sol': '0.79',
         't': ['300', '2000', '3700', '4600', '6700', '8200'], 'psi': ['0', '30', '-60', '45', '10', '-20'], 'gamma': ['20', '40', '50', '55', '30', '15'],
         'I_Dn': ['500', '600', '700', '800', '600', '300']}
TYPICAL = {**SLATS, 'slats': 'typical', 't': [], 'psi': [], 'gamma': [], 'I_Dn': []}


def hours(**lists):
    return {**SLATS, **lists}


# Cases chosen for a reason. The name says which.
NAMED = {
    'whole-year': SLATS,
    'heating-season': {**SLATS, 'conditions': 'C-ch'},
    'summer': {**SLATS, 'conditions': 'E'},
    'west': {**SLATS, 'theta': '90'},
    'south-east': {**SLATS, 'theta': '315'},
    'north-with-a-low-sun': hours(theta='180', psi=['110', '120', '-130', '125', '100', '-110']),
    'first-and-last-hours-of-the-seasons': hours(conditions='C-ch', t=['1', '2880', '2881', '7296', '7297', '8760'], gamma=['5', '20', '40', '50', '30', '70']),
    'first-and-last-hours-of-the-summer': hours(conditions='E', t=['3624', '3625', '5832', '5833', '6000', '7000'], gamma=['5', '20', '40', '50', '30', '70']),
    'sun-beside-the-wall': hours(psi=['90', '-90', '0', '0', '0', '0']),
    'sun-behind-the-wall': hours(psi=['180', '-120', '0', '0', '0', '0']),
    'sun-below-the-horizon': hours(gamma=['-2', '40', '50', '55', '30', '15']),
    'high-sun': hours(gamma=['80', '85', '89', '76', '78', '90']),
    'flush-glass': {**SLATS, 'd_pext': '0'},
    'glass-4-cm-behind-the-face': {**SLATS, 'L': '0.8', 'H': '0.8', 'd_pext': '0.04'},
    'glass-5-cm-behind-the-face': {**SLATS, 'L': '0.8', 'H': '0.8', 'd_pext': '0.05'},
    'glass-14-cm-behind-the-face': {**SLATS, 'd_pext': '0.14'},
    'form-of-exactly-4': {**SLATS, 'L': '0.8', 'H': '0.8'},
    'form-of-exactly-10': {**SLATS, 'L': '2', 'H': '2'},
    'very-deep-reveal': {**SLATS, 'd_pext': '1'},
    'white-slats': {**SLATS, 'tau_0': '0.8', 'tau_15': '0.75', 'tau_30': '0.65', 'tau_45': '0.5', 'tau_60': '0.3', 'tau_75': '0.2', 'tau_ciel': '0.6', 'tau_sol': '0.85'},
    'typical-slats-to-the-south': TYPICAL,
    'typical-slats-in-summer': {**TYPICAL, 'conditions': 'E', 'd_pext': '0'},
    'typical-slats-in-the-heating-season': {**TYPICAL, 'conditions': 'C-ch', 'd_pext': '0.2'},
    'typical-slats-to-the-north-west': {**TYPICAL, 'theta': '135', 'L': '2', 'H': '2'},
    'typical-slats-with-hours': {**SLATS, 'slats': 'typical'},
    'very-thin-slats-that-let-all-or-nothing-through': {**SLATS, 'e_lame': '0', 'tau_0': '1', 'tau_75': '0'},
    'sun-at-the-ends-of-its-ranges': hours(t=['1', '2000', '3700', '4600', '6700', '8760'], gamma=['-90', '40', '50', '55', '30', '90'], psi=['0', '360', '-360', '45', '10', '0'], I_Dn=['0', '600', '700', '800', '600', '300']),
    'last-hour-of-the-spring': hours(conditions='C-ch', t=['1', '2880', '2881', '7296', '7298', '8760'], gamma=['70', '5', '40', '50', '70', '70'], psi=['0', '0', '0', '0', '0', '0']),
    'first-hour-of-the-autumn': hours(conditions='C-ch', t=['1', '2879', '2881', '7296', '7297', '8760'], gamma=['70', '70', '40', '50', '5', '70'], psi=['0', '0', '0', '0', '0', '0']),
    'refused-no-sun-on-the-wall': hours(psi=['180', '170', '160', '180', '-170', '-160']),
    'refused-no-sun-in-the-season': hours(conditions='E', t=['1', '2', '3', '4', '5', '6']),
    'refused-no-hours': {**TYPICAL, 'slats': 'own'},
    'refused-thick-slats': {**SLATS, 'e_lame': '0.015'},
    'refused-negative-thickness': {**SLATS, 'e_lame': '-0.001'},
    'refused-slats-without-width': {**SLATS, 'L_lame': '0', 'e_lame': '0'},
    'refused-transmission-above-1': {**SLATS, 'tau_0': '1.1'},
    'refused-negative-transmission': {**SLATS, 'tau_75': '-0.1'},
    'refused-the-same-hour-twice': hours(t=['300', '300', '3700', '4600', '6700', '8200']),
    'refused-hour-0': hours(t=['0', '2000', '3700', '4600', '6700', '8200']),
    'refused-hour-8761': hours(t=['300', '2000', '3700', '4600', '6700', '8761']),
    'refused-half-an-hour': hours(t=['300.5', '2000', '3700', '4600', '6700', '8200']),
    'refused-sun-above-90': hours(gamma=['91', '40', '50', '55', '30', '15']),
    'refused-sun-below-minus-90': hours(gamma=['-91', '40', '50', '55', '30', '15']),
    'refused-direction-of-the-sun': hours(psi=['361', '30', '-60', '45', '10', '-20']),
    'refused-negative-direction-of-the-sun': hours(psi=['-361', '30', '-60', '45', '10', '-20']),
    'refused-negative-sunlight': hours(I_Dn=['-1', '600', '700', '800', '600', '300']),
    'refused-glass-in-front-of-the-wall': {**SLATS, 'd_pext': '-0.05'},
    'refused-window-without-width': {**SLATS, 'L': '0'},
    'refused-window-without-height': {**SLATS, 'H': '0'},
    'refused-direction-of-360': {**SLATS, 'theta': '360'},
    'refused-negative-direction': {**SLATS, 'theta': '-1'},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'eta: omega < 90 -> omega <= 90': 'At 90° no direct light falls on the slats, so the height of the sun does not count.',
    'domain: theta < 360 -> theta <= 360': 'The tables for the diffuse light have no fifth orientation, so it is refused too.',
    'domain: L_lame > 0 -> L_lame >= 0': 'No thickness is less than a tenth of 0, so it is refused too.',
    'colonne: Ks_table < Ks_colonne[2] -> Ks_table <= Ks_colonne[2]': 'The two straight lines meet here.',
    'colonne: Ks_table < Ks_colonne[3] -> Ks_table <= Ks_colonne[3]': 'The two straight lines meet here.',
    'colonne: Ks_table < Ks_colonne[4] -> Ks_table <= Ks_colonne[4]': 'The two straight lines meet here.',
    'cote: ecart < 90 -> ecart <= 90': 'The two straight lines meet here.',
    'domain: sum_rp > 0 -> sum_rp >= 0': 'Formula 207 then divides by zero, which is refused too.',
}
