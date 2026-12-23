import math

from samples import pick


def draw(rng):
    gamma = rng.choice(['0', pick(rng, -1.5, -0.01, 2), *[pick(rng, 0.02, 1.4, 2) for _ in range(10)]])
    # Heights around that of the sun, so that it is hidden about as often as not.
    middle = max(5, min(80, float(gamma) * 180 / math.pi))
    heights = [[pick(rng, max(0, middle - 25), min(90, middle + 25), 0) for _ in range(36)] for _ in range(2)]
    numbers = [str(n) for n in range(1, 37)]
    if rng.random() < 0.2:
        rng.shuffle(numbers)
    return {
        'gamma': gamma, 'psi': rng.choice(['0', *[pick(rng, -3.14, 3.14, 2) for _ in range(8)], pick(rng, -9, 9, 2)]),
        'alpha': rng.choice(['0', '360', '-90', '40', *[pick(rng, -180, 360, 0) for _ in range(8)]]),
        'h': rng.choice(['1', '2161', '6553', '8760', pick(rng, 1, 2160, 0), pick(rng, 6554, 8759, 0), *[pick(rng, 2162, 6552, 0) for _ in range(5)],
                         *[pick(rng, 4345, 5088, 0) for _ in range(5)]]),
        'horizon': rng.choice(['none', 'described', 'described', 'described']), 'trees': rng.choice(['none', 'described', 'described', 'described']),
        'i': numbers, 'gamma_i': heights[0], 'gamma_i_cad': heights[1],
    }


def ring(base, **other):
    """36 heights: the same everywhere, but for the sectors named s1 to s36."""
    return [str(other.get(f's{n}', base)) for n in range(1, 37)]


# A summer afternoon. A wall that faces south, a hill to the south-west, trees to the south-east.
ORDINARY = {
    'gamma': '0.5', 'psi': '0.45', 'alpha': '0', 'h': '4000', 'horizon': 'described', 'trees': 'described',
    'i': [str(n) for n in range(1, 37)], 'gamma_i': ring(3, s21=20, s22=35, s23=38, s24=30), 'gamma_i_cad': ring(0, s14=40, s15=45, s16=45, s17=30),
}
MORNING = {**ORDINARY, 'psi': '-0.6'}
# Only the sectors in front (18 and 19) and behind (1 and 36) differ.
EDGE = {**ORDINARY, 'psi': '0', 'gamma_i': ring(3, s19=50, s36=50), 'gamma_i_cad': ring(0, s18=50, s1=50)}

# Cases chosen for a reason. The name says which.
NAMED = {
    'sun-above-the-hill': ORDINARY,
    'sun-behind-the-hill': {**ORDINARY, 'psi': '0.6'},
    'sun-behind-the-trees': MORNING,
    'bare-trees-in-winter': {**MORNING, 'h': '500'},
    'bare-trees-in-autumn': {**MORNING, 'h': '7500'},
    'first-hour-of-the-season': {**MORNING, 'h': '2161'},
    'second-hour-of-the-season': {**MORNING, 'h': '2162'},
    'last-hour-with-leaves': {**MORNING, 'h': '6552'},
    'hour-after-the-season': {**MORNING, 'h': '6553'},
    'trees-not-described': {**MORNING, 'trees': 'none'},
    'horizon-not-described': {**ORDINARY, 'psi': '0.6', 'horizon': 'none'},
    'no-masks': {**ORDINARY, 'horizon': 'none', 'trees': 'none'},
    'both-hide-the-sun': {**ORDINARY, 'psi': '0.6', 'gamma_i_cad': ring(60)},
    'sectors-turn-with-the-wall': {**ORDINARY, 'psi': '0.6', 'alpha': '90'},
    'sun-behind-the-surface': {**ORDINARY, 'psi': '3', 'gamma_i': ring(3, s36=40)},
    'sun-behind-on-the-other-side': {**ORDINARY, 'psi': '-3', 'gamma_i': ring(3, s1=40)},
    'east-surface-with-alpha-270': {**ORDINARY, 'psi': '-1.4', 'alpha': '270', 'gamma_i': ring(3, s20=40)},
    'east-surface-with-alpha-minus-90': {**ORDINARY, 'psi': '-1.4', 'alpha': '-90', 'gamma_i': ring(3, s20=40)},
    'sun-a-turn-further': {**ORDINARY, 'psi': '6.9'},
    'sun-on-the-edge-in-front': EDGE,
    'sun-on-the-edge-behind': {**EDGE, 'alpha': '180'},
    'sun-on-another-edge': {**EDGE, 'alpha': '40', 'gamma_i': ring(3, s15=50), 'gamma_i_cad': ring(0, s14=50)},
    'sun-at-the-horizon': {**ORDINARY, 'gamma': '0', 'gamma_i': ring(0), 'trees': 'none'},
    'night': {**ORDINARY, 'gamma': '-0.4', 'h': '4007'},
    'sectors-listed-backwards': {**ORDINARY, 'psi': '0.6', 'i': [str(n) for n in range(36, 0, -1)], 'gamma_i': ring(3, s21=20, s22=35, s23=38, s24=30)[::-1],
                                 'gamma_i_cad': ORDINARY['gamma_i_cad'][::-1]},
    'refused-18-sectors': {**ORDINARY, 'i': [str(n) for n in range(1, 19)], 'gamma_i': ['5'] * 18, 'gamma_i_cad': ['5'] * 18},
    'refused-a-sector-twice': {**ORDINARY, 'i': ['2', *[str(n) for n in range(2, 37)]]},
    'refused-sectors-from-0': {**ORDINARY, 'i': [str(n) for n in range(36)]},
    'refused-horizon-below-zero': {**ORDINARY, 'gamma_i': ring(3, s5=-1)},
    'refused-trees-above-90': {**ORDINARY, 'gamma_i_cad': ring(3, s5=91)},
    'refused-sun-height-in-degrees': {**ORDINARY, 'gamma': '30'},
    'refused-direction-below-minus-180': {**ORDINARY, 'alpha': '-181'},
    'refused-hour-0': {**ORDINARY, 'h': '0'},
    'refused-half-an-hour': {**ORDINARY, 'h': '4000.5'},
    'refused-hour-after-the-year': {**ORDINARY, 'h': '8761'},
    'sun-and-trees-at-the-horizon': {**MORNING, 'gamma': '0', 'gamma_i': ring(0), 'gamma_i_cad': ring(0)},
    'north-surface-with-alpha-minus-180': {**ORDINARY, 'alpha': '-180'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: gamma >= -pi() / 2 -> gamma > -pi() / 2': 'No decimal number is equal to π/2.',
    'domain: gamma <= pi() / 2 -> gamma < pi() / 2': 'No decimal number is equal to π/2.',
}
