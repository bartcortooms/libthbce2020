from samples import pick

ROOM = {'q_spec_souffle': '120', 'I_climatique': 'no', 'T_air_out': '11', 'theta_ext': '4', 'we': '0.004'}
VERANDA = {**ROOM, 'I_climatique': 'yes'}


def draw(rng):
    return {'q_spec_souffle': rng.choice(['0', pick(rng, 5, 2000), pick(rng, 5, 2000)]), 'I_climatique': rng.choice(['yes', 'no']), 'T_air_out': pick(rng, -10, 45), 'theta_ext': pick(rng, -15, 38),
            'we': pick(rng, -0.002, 0.018, 4)}


# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-hour': ROOM,
    'summer-hour': {**ROOM, 'theta_ext': '31', 'we': '0.012'},
    'through-a-veranda': VERANDA,
    'closed-windows': {**ROOM, 'q_spec_souffle': '0'},
    'dry-air-at-19-degrees': {**ROOM, 'theta_ext': '19', 'we': '0'},
    'humidity-just-below-0': {**ROOM, 'we': '-0.0001'},
    'refused-air-that-leaves': {**ROOM, 'q_spec_souffle': '-1'},
    'refused-outdoors-at-absolute-zero': {**ROOM, 'theta_ext': '-273'},
    'refused-outdoors-at-absolute-zero-behind-a-veranda': {**VERANDA, 'theta_ext': '-273'},
    'refused-veranda-at-absolute-zero-even-if-unused': {**ROOM, 'T_air_out': '-273'},
    'refused-impossible-humidity': {**ROOM, 'we': '-0.7'},
}

AT_THE_LIMIT = {
    'domain: we > -(M_w / M_a) -> we >= -(M_w / M_a)': 'Refused either way: the density divides by 0 there.',
}
