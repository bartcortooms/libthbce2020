from samples import pick


def draw(rng):
    return {'H_ue': rng.choice(['0', pick(rng, 2, 200), pick(rng, 2, 200)]), 'H_iu': pick(rng, 1, 80), 'air': rng.choice(['flow', 'type']), 'Q_ue': pick(rng, 0, 400),
            'Q_iu': rng.choice(['0', '0', pick(rng, 5, 60)]), 'U_V_ue': rng.choice(['0', '0.3', '3', '9', pick(rng, 0, 9)]), 'A_ue': pick(rng, 5, 120)}


# A garage with walls of concrete blocks: 60 m² to the outside, and an insulated wall of 15 m² to the house.
GARAGE = {'H_ue': '132', 'H_iu': '4.5', 'air': 'type', 'Q_ue': '0', 'Q_iu': '0', 'U_V_ue': '3', 'A_ue': '60'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'garage-with-default-air': GARAGE,
    'garage-with-known-air': {**GARAGE, 'air': 'flow', 'Q_ue': '80'},
    'air-from-the-house': {**GARAGE, 'air': 'flow', 'Q_ue': '80', 'Q_iu': '30'},
    'attic-with-much-air': {**GARAGE, 'H_ue': '220', 'H_iu': '12', 'U_V_ue': '9', 'A_ue': '110'},
    'space-inside-the-building': {**GARAGE, 'H_ue': '6', 'H_iu': '40', 'U_V_ue': '0.3', 'A_ue': '10'},
    'no-loss-to-the-outside': {**GARAGE, 'H_ue': '0', 'U_V_ue': '0'},
    'only-air-to-the-outside': {**GARAGE, 'H_ue': '0', 'air': 'flow', 'Q_ue': '50'},
    'no-contact-with-the-house': {**GARAGE, 'H_iu': '0'},
    'no-outer-wall': {**GARAGE, 'A_ue': '0'},
    'refused-without-any-loss': {**GARAGE, 'H_ue': '0', 'H_iu': '0', 'U_V_ue': '0'},
    'refused-negative-loss': {**GARAGE, 'H_ue': '-1'},
    'refused-negative-loss-to-the-house': {**GARAGE, 'H_iu': '-1'},
    'refused-negative-flow': {**GARAGE, 'air': 'flow', 'Q_ue': '-1'},
    'refused-negative-flow-from-the-house': {**GARAGE, 'Q_iu': '-1'},
    'refused-negative-area': {**GARAGE, 'A_ue': '-1'},
    'refused-negative-air-loss': {**GARAGE, 'U_V_ue': '-1'},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'domain: D_ue + D_iu > 0 -> D_ue + D_iu >= 0': 'without any loss Formula 4 divides by zero, which is refused too',
}
