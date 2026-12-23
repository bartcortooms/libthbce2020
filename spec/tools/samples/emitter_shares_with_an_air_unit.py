from samples import pick

ZONES = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3']


def draw(rng):
    living = pick(rng, 15, 60, 1)
    return {
        'zone_climatique': rng.choice(ZONES), 'S_A': living,
        'S_B': rng.choice(['0', *[pick(rng, 10, int(99 - float(living)), 1)] * 4]),
        'S_SDB': pick(rng, 3, 15, 1), 'S_hors': rng.choice(['0', '0', pick(rng, 5, 60, 1)]),
        'P_air': pick(rng, 1000, 6000, 0), 'besoin_A': pick(rng, 500, 2500, 0),
    }


HOME = {'zone_climatique': 'H1a', 'S_A': '40', 'S_B': '45', 'S_SDB': '5', 'S_hors': '0', 'P_air': '4000', 'besoin_A': '1500'}

# Cases chosen for a reason. The name says which.
NAMED = {
    **{f'home-in-{zone}': {**HOME, 'zone_climatique': zone} for zone in ZONES},
    'home-of-140-m2': {**HOME, 'S_A': '45', 'S_B': '55', 'S_SDB': '10', 'S_hors': '30'},
    'exactly-1.3-times-the-need': {**HOME, 'P_air': '1300', 'besoin_A': '1000'},
    'just-too-small': {**HOME, 'P_air': '1299', 'besoin_A': '1000'},
    'too-small-in-a-large-home': {**HOME, 'P_air': '1000', 'S_B': '90', 'S_hors': '10'},
    'unit-without-power': {**HOME, 'P_air': '0'},
    'one-room': {**HOME, 'S_B': '0', 'S_SDB': '0'},
    'exactly-100-m2': {**HOME, 'S_B': '60'},
    'refused-more-than-100-m2': {**HOME, 'S_B': '60.5'},
    'refused-large-room-with-a-small-unit': {**HOME, 'S_A': '101', 'P_air': '1000'},
    'refused-no-room-for-the-unit': {**HOME, 'S_A': '0'},
    'refused-negative-part-b': {**HOME, 'S_B': '-1'},
    'refused-negative-bathroom': {**HOME, 'S_SDB': '-1'},
    'refused-negative-rest': {**HOME, 'S_hors': '-1'},
    'refused-negative-power': {**HOME, 'P_air': '-1'},
    'refused-no-need': {**HOME, 'besoin_A': '0'},
}
