from samples import pick


def draw(rng):
    return {'Q_req_ECS': '0' if rng.random() < 0.2 else pick(rng, 50, 5000, 0), 'qv_aval': pick(rng, 0.15, 1.2, 3), 'theta_retour_aval': pick(rng, 5, 20), 'theta_depart_aval': rng.choice(['53', '53', '48', '55']), 't_puis': rng.choice(['0.26', '0.208', pick(rng, 0.2, 1, 3)]),
            'UA_ech': pick(rng, 800, 8000, 0), 'qv_ecs_nom': pick(rng, 0.3, 2, 3), 'qv_prim_nom': pick(rng, 0.4, 3, 3), 'Type_Circulateur': rng.choice(['constant', 'variable']), 'Mod_min': rng.choice(['0.3', '0.3', '0', '1', pick(rng, 0.1, 0.6)]), 'Pw_circ_prim': rng.choice(['0', '45', pick(rng, 10, 120, 0)])}


HOME = {'Q_req_ECS': '1500', 'qv_aval': '0.24', 'theta_retour_aval': '12', 'theta_depart_aval': '53', 't_puis': '0.26', 'UA_ech': '3000', 'qv_ecs_nom': '0.75', 'qv_prim_nom': '1.2', 'Type_Circulateur': 'constant', 'Mod_min': '0.3', 'Pw_circ_prim': '45'}
FOLLOWS = {**HOME, 'Type_Circulateur': 'variable'}

NAMED = {
    'pump-of-constant-speed': HOME,
    'pump-that-follows-the-draw': FOLLOWS,
    'pump-at-its-smallest-flow': {**FOLLOWS, 'qv_aval': '0.15'},
    'more-water-than-in-the-test': {**FOLLOWS, 'qv_aval': '0.9'},
    'less-flow-on-the-side-of-the-tank': {**HOME, 'qv_prim_nom': '0.2'},
    'equal-flows': {**HOME, 'qv_prim_nom': '0.24'},
    'nothing-asked': {**HOME, 'Q_req_ECS': '0'},
    'pump-that-can-stand-still': {**FOLLOWS, 'Mod_min': '0'},
    'pump-that-cannot-slow-down': {**FOLLOWS, 'Mod_min': '1'},
    'pump-without-power': {**HOME, 'Pw_circ_prim': '0'},
    'no-time': {**HOME, 't_puis': '0'},
    'refused-negative-demand': {**HOME, 'Q_req_ECS': '-1'},
    'refused-negative-power': {**HOME, 'Pw_circ_prim': '-1'},
    'refused-no-hot-water': {**HOME, 'qv_aval': '0'},
    'refused-no-flow-in-the-test': {**HOME, 'qv_ecs_nom': '0'},
    'refused-no-nominal-flow': {**HOME, 'qv_prim_nom': '0'},
    'refused-no-exchanger': {**HOME, 'UA_ech': '0'},
    'refused-smallest-flow-below-0': {**HOME, 'Mod_min': '-0.1'},
    'refused-smallest-flow-above-1': {**HOME, 'Mod_min': '1.1'},
    'refused-water-that-is-not-heated': {**HOME, 'theta_retour_aval': '53'},
    'refused-negative-time': {**HOME, 't_puis': '-0.1'},
}

AT_THE_LIMIT = {
    'domain: UA_ech > 0 -> UA_ech >= 0': 'Refused either way: the effectiveness is 0, and an equation divides by it.',
    'domain: qv_aval > 0 -> qv_aval >= 0': 'Refused either way: an equation divides by it.',
    'domain: qv_prim_nom > 0 -> qv_prim_nom >= 0': 'Refused either way: an equation divides by it.',
}
