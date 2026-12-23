from samples import pick


def draw(rng):
    given = {
        'I_Dn': rng.choice(['0', '0.5', pick(rng, 1, 120), pick(rng, 121, 1000), pick(rng, 121, 1000)]),
        'I_di': rng.choice(['0', pick(rng, 1, 500), pick(rng, 1, 500), pick(rng, 1, 500)]),
        'gamma': rng.choice(['0', '0.00005', '0.0001', '0.00015', *[pick(rng, 0.01, 1.57, 2) for _ in range(12)]]),
        'psi': rng.choice([pick(rng, -3.14, 3.14, 2), pick(rng, -3.14, 3.14, 2), pick(rng, -7, 7, 2)]),
        'T_eciel': pick(rng, -30, 25), 'T_e': pick(rng, -15, 40),
        'alpha': rng.choice(['0', '360', *[pick(rng, -180, 359, 0) for _ in range(8)]]),
        'beta': rng.choice(['0', '90', '180', *[pick(rng, 1, 179, 0) for _ in range(6)]]),
        'alb': rng.choice(['0.2', pick(rng, 0.1, 1, 2)]), 'alb_ecl': rng.choice(['0.2', pick(rng, 0.1, 1, 2)]),
    }
    # A night with the sun below the horizon has no direct sunlight.
    return {**given, 'gamma': pick(rng, -1.5, -0.01, 2)} if given['I_Dn'] == '0' and rng.random() < 0.5 else given


# A clear afternoon in winter, on a wall that faces south-west.
ORDINARY = {
    'I_Dn': '600', 'I_di': '90', 'gamma': '0.35', 'psi': '0.5', 'T_eciel': '-8', 'T_e': '6',
    'alpha': '45', 'beta': '90', 'alb': '0.2', 'alb_ecl': '0.2',
}
DAWN = {**ORDINARY, 'gamma': '0.12', 'psi': '-2.1', 'I_Dn': '180', 'I_di': '40'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-afternoon-on-a-wall': ORDINARY,
    'flat-roof': {**ORDINARY, 'alpha': '0', 'beta': '0'},
    'roof-slope-to-the-east-in-the-morning': {**ORDINARY, 'psi': '-1.2', 'alpha': '270', 'beta': '35'},
    'east-and-west-are-not-swapped': {**ORDINARY, 'psi': '-1.2', 'alpha': '90'},
    'overhang-facing-down-steeply': {**ORDINARY, 'beta': '130'},
    'floor-above-open-air': {**ORDINARY, 'alpha': '0', 'beta': '180'},
    'sun-behind-the-wall': {**ORDINARY, 'alpha': '200'},
    'summer-dawn-on-a-north-wall': {**DAWN, 'alpha': '180'},
    'summer-evening-on-a-north-east-wall': {**DAWN, 'psi': '2.2', 'alpha': '225'},
    'sun-behind-the-ridge-but-seen-by-a-low-roof': {**ORDINARY, 'gamma': '1', 'alpha': '200', 'beta': '20'},
    'night-under-a-cold-sky': {**ORDINARY, 'I_Dn': '0', 'I_di': '0', 'gamma': '0', 'psi': '3', 'beta': '30'},
    'just-before-day': {**DAWN, 'gamma': '0.00009', 'I_Dn': '0', 'I_di': '2'},
    'start-of-day': {**DAWN, 'gamma': '0.0001', 'I_Dn': '0', 'I_di': '2'},
    'very-low-sun': {**DAWN, 'gamma': '0.002', 'alpha': '240', 'I_Dn': '5', 'I_di': '3'},
    'sky-warmer-than-the-air': {**ORDINARY, 'T_eciel': '9', 'beta': '10'},
    'hardly-any-direct-sunlight': {**ORDINARY, 'I_Dn': '0.99'},
    'direct-sunlight-at-the-first-limit': {**ORDINARY, 'I_Dn': '1'},
    'direct-sunlight-at-the-second-limit': {**ORDINARY, 'I_Dn': '120'},
    'direct-sunlight-above-the-second-limit': {**ORDINARY, 'I_Dn': '120.1'},
    'high-sun': {**ORDINARY, 'gamma': '1.5', 'beta': '25'},
    'two-albedos': {**ORDINARY, 'alb': '0.7', 'alb_ecl': '0.4'},
    'night-with-the-sun-below-the-horizon': {**ORDINARY, 'I_Dn': '0', 'I_di': '1.5', 'gamma': '-0.4', 'psi': '-2.6', 'beta': '30'},
    'east-wall-counted-from-minus-180': {**ORDINARY, 'psi': '-1.2', 'alpha': '-90'},
    'sun-azimuth-rounded-beyond-north': {**DAWN, 'psi': '3.1416', 'alpha': '180'},
    'sun-azimuth-counted-like-the-surface': {**DAWN, 'psi': '4.1', 'alpha': '225'},
    'sun-azimuth-below-minus-pi': {**DAWN, 'psi': '-3.3', 'alpha': '160'},
    'refused-direct-sunlight-from-below-the-horizon': {**ORDINARY, 'gamma': '-0.01'},
    'refused-sun-lower-than-straight-below': {**ORDINARY, 'I_Dn': '0', 'gamma': '-20'},
    'refused-sun-height-in-degrees': {**ORDINARY, 'gamma': '20'},
    'refused-direction-below-minus-180': {**ORDINARY, 'alpha': '-181'},
    'refused-direction-above-360': {**ORDINARY, 'alpha': '361'},
    'refused-slope-above-180': {**ORDINARY, 'beta': '181'},
    'refused-negative-irradiance': {**ORDINARY, 'I_Dn': '-1'},
    'refused-negative-diffuse-irradiance': {**ORDINARY, 'I_di': '-1'},
    'refused-albedo-above-one': {**ORDINARY, 'alb': '1.2'},
    'refused-light-albedo-below-zero': {**ORDINARY, 'alb_ecl': '-0.1'},
    'north-wall-counted-from-minus-180': {**ORDINARY, 'alpha': '-180'},
    'black-ground': {**ORDINARY, 'alb': '0', 'alb_ecl': '0'},
    'white-ground': {**ORDINARY, 'alb': '1', 'alb_ecl': '1'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'alpha_k: alpha_rad > pi() -> alpha_rad >= pi()': 'The two forms differ by a full turn, which changes no sine or cosine.',
    'psi_prime: psi_k < 0 -> psi_k <= 0': 'The two forms differ by a full turn, which changes no sine or cosine.',
    'gamma_p_k: abs(phi_ev) >= pi() / 2 -> abs(phi_ev) > pi() / 2': 'The formula tends to 90° here. With the sun on the horizon the rounding of π decides.',
    'domain: gamma >= -pi() / 2 -> gamma > -pi() / 2': 'No decimal number is equal to π/2.',
    'domain: gamma <= pi() / 2 -> gamma < pi() / 2': 'No decimal number is equal to π/2.',
}
