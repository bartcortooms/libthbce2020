from samples import pick


def draw(rng):
    return {'P_ech_ecs': pick(rng, 5, 150), 'Type_Application': rng.choice(['one-home', 'one-home', 'several-homes'])}


HOME = {'P_ech_ecs': '25', 'Type_Application': 'one-home'}

NAMED = {
    'coil-of-a-home': HOME,
    'coil-of-a-building': {'P_ech_ecs': '100', 'Type_Application': 'several-homes'},
    'small-coil': {**HOME, 'P_ech_ecs': '1'},
    'refused-no-power': {**HOME, 'P_ech_ecs': '0'},
}

AT_THE_LIMIT = {}
