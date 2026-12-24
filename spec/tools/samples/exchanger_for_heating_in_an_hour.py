from samples import pick


def draw(rng):
    back = pick(rng, 18, 45)
    return {'qv_aval': '0' if rng.random() < 0.08 else pick(rng, 0.05, 3, 3), 'theta_entrant': back, 'theta_depart_aval': back if rng.random() < 0.06 else str(round(float(back) + rng.uniform(1, 20), 1)),
            'Nb_assembl': rng.choice(['1', '1', '1', '2', '3']), 'UA_ech': pick(rng, 100, 6000, 0), 'qv_prim': pick(rng, 0.1, 3, 3)}


HOUR = {'qv_aval': '0.4', 'theta_entrant': '30', 'theta_depart_aval': '40', 'Nb_assembl': '1', 'UA_ech': '1200', 'qv_prim': '0.5'}

NAMED = {
    'more-flow-from-the-tank': HOUR,
    'more-flow-in-the-networks': {**HOUR, 'qv_aval': '0.8'},
    'equal-flows': {**HOUR, 'qv_aval': '0.5'},
    'large-exchanger': {**HOUR, 'UA_ech': '6000'},
    'small-exchanger': {**HOUR, 'UA_ech': '150'},
    'two-tanks': {**HOUR, 'Nb_assembl': '2'},
    'equal-flows-with-two-tanks': {**HOUR, 'Nb_assembl': '2', 'qv_aval': '1'},
    'networks-that-stand-still': {**HOUR, 'qv_aval': '0'},
    'networks-that-ask-for-no-warmer-water': {**HOUR, 'theta_depart_aval': '30'},
    'refused-negative-flow': {**HOUR, 'qv_aval': '-0.1'},
    'refused-no-flow-from-the-tank': {**HOUR, 'qv_prim': '0'},
    'refused-no-exchanger': {**HOUR, 'UA_ech': '0'},
    'refused-no-exchanger-and-no-flow': {**HOUR, 'UA_ech': '0', 'qv_aval': '0'},
    'refused-no-tank': {**HOUR, 'Nb_assembl': '0'},
    'refused-half-a-tank': {**HOUR, 'Nb_assembl': '1.5'},
    'refused-water-that-comes-back-warmer': {**HOUR, 'theta_depart_aval': '29'},
}

AT_THE_LIMIT = {
    'domain: qv_prim > 0 -> qv_prim >= 0': 'Refused either way: an equation divides by it.',
}
