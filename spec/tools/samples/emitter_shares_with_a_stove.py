from samples import pick


def draw(rng):
    day = pick(rng, 15, 60, 1)
    return {
        'poele': rng.choice(['wood-with-thermostat', 'wood-by-hand', 'gas']),
        'S_A': day,
        'S_B': rng.choice(['0', pick(rng, 10, int(99 - float(day)), 1), pick(rng, 10, int(99 - float(day)), 1)]),
        'S_SDB': pick(rng, 3, 15, 1),
        'S_hors': rng.choice(['0', '0', pick(rng, 5, 60, 1)]),
    }


HOUSE = {'poele': 'wood-with-thermostat', 'S_A': '40', 'S_B': '45', 'S_SDB': '5', 'S_hors': '0'}
LARGE = {**HOUSE, 'S_A': '45', 'S_B': '55', 'S_SDB': '10', 'S_hors': '30'}
# Areas that add up to 64 m², so that ordinary arithmetic has no rounding.
EVEN = {**HOUSE, 'S_A': '16', 'S_B': '32', 'S_SDB': '6', 'S_hors': '10'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'pellet-stove-with-thermostat': HOUSE,
    'log-stove-controlled-by-hand': {**HOUSE, 'poele': 'wood-by-hand'},
    'gas-stove': {**HOUSE, 'poele': 'gas'},
    'house-of-140-m2-with-thermostat': LARGE,
    'house-of-140-m2-by-hand': {**LARGE, 'poele': 'wood-by-hand'},
    'house-of-140-m2-gas': {**LARGE, 'poele': 'gas'},
    'day-room-equal-to-the-rooms-out-of-reach': EVEN,
    'day-room-just-larger': {**EVEN, 'S_A': '17', 'S_B': '31'},
    'wood-is-not-the-main-heating': {**HOUSE, 'S_A': '20', 'S_B': '60', 'S_SDB': '10', 'S_hors': '30'},
    'stove-that-serves-one-room': {**HOUSE, 'S_B': '0', 'S_hors': '30'},
    'stove-by-hand-in-one-room-without-more': {**HOUSE, 'poele': 'wood-by-hand', 'S_B': '0', 'S_SDB': '0'},
    'exactly-100-m2': {**HOUSE, 'S_B': '60'},
    'refused-more-than-100-m2': {**HOUSE, 'S_B': '60.5'},
    'refused-no-room-for-the-stove': {**HOUSE, 'S_A': '0'},
    'refused-negative-part-b': {**HOUSE, 'S_B': '-1'},
    'refused-negative-bathroom': {**HOUSE, 'S_SDB': '-1'},
    'refused-negative-rest': {**HOUSE, 'S_hors': '-1'},
}
