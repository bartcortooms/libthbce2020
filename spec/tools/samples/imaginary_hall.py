from samples import pick


def zone(flows, temperatures, waters):
    return {'q_m_hall': [str(flow) for flow in flows], 'theta_i': [str(value) for value in temperatures], 'omega_i_fin': [str(value) for value in waters]}


def draw(rng):
    count = rng.choice([2, 2, 3, 4, 5])
    flows = [f'-{pick(rng, 0.001, 0.1, 3)}'] + [rng.choice(['0', pick(rng, -0.1, -0.001, 3), pick(rng, 0.001, 0.1, 3)]) for _ in range(count - 1)]
    rng.shuffle(flows)
    return zone(flows, [pick(rng, 10, 32) for _ in range(count)], [pick(rng, 0, 0.02, 4) for _ in range(count)])


# Cases chosen for a reason. The name says which.
NAMED = {
    'one-group-gives-to-one': zone([-0.02, 0.02], [21, 19], ['0.007', '0.006']),
    'two-groups-give': zone([-0.02, -0.01, 0.03], [21, 18, 19], ['0.007', '0.006', '0.005']),
    'six-groups': zone([-0.02, 0.01, -0.03, 0.035, -0.01, 0.015], [20, 19, 22, 18, 24, 17], ['0.006', '0.005', '0.007', '0.008', '0.009', '0.004']),
    'group-without-exchange': zone([-0.02, 0, 0.02], [21, 40, 19], ['0.007', '0.02', '0.006']),
    'flows-that-do-not-quite-balance': zone(['-0.02', '0.0200001'], [21, 19], ['0.007', '0.006']),
    'very-little-air': zone(['-0.000001', '0.000001'], [21, 19], ['0.007', '0.006']),
    'refused-no-air-to-the-hall': zone([0, 0], [21, 19], ['0.007', '0.006']),
    'refused-only-taking': zone([0.01, 0.02], [21, 19], ['0.007', '0.006']),
    'refused-without-groups': zone([], [], []),
}

AT_THE_LIMIT = {
    'domain: q_hall > 0 -> q_hall >= 0': 'Refused either way: the mixture divides by the air that is given.',
}
