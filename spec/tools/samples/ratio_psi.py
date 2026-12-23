from samples import pick


def building(bridges, area=100):
    """bridges: transmittance, reduction and length of each."""
    return {'Psi_l': [str(b[0]) for b in bridges], 'b_l': [str(b[1]) for b in bridges], 'l_l': [str(b[2]) for b in bridges], 'SREF': str(area)}


def draw(rng):
    return building([(pick(rng, 0, 0.9, 2), '1' if rng.random() < 0.7 else pick(rng, 0.1, 0.95, 2), pick(rng, 1, 60)) for _ in range(rng.randint(1, 7))],
                    pick(rng, 40, 900))


# Cases chosen for a reason. The name says which.
NAMED = {
    'a-house': building([(0.15, 1, 40), (0.5, 1, 40), (0.05, 1, 60)]),
    'one-bridge-beside-a-garage': building([(0.15, 1, 40), (0.5, 0.8, 10)]),
    'a-long-good-one-and-a-short-bad-one': building([(0.01, 1, 100), (1, 1, 1)]),
    'no-bridges': building([]),
    'bridges-that-lose-nothing': building([(0.5, 0, 10), (0, 1, 10), (0.5, 1, 0)]),
    'refused-no-floor-area': building([(0.15, 1, 40)], area=0),
    'refused-negative-transmittance': building([(-0.05, 1, 10)]),
    'refused-reduction-above-one': building([(0.15, 1.1, 40)]),
    'refused-negative-length': building([(0.15, 1, -4)]),
}

# Comparisons that give the same result either way.
AT_THE_LIMIT = {'domain: SREF > 0 -> SREF >= 0': 'Without a floor area Eq. 440 divides by zero, which is refused too.'}
