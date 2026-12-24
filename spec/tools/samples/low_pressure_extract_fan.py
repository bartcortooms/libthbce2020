from samples import pick

BLOCK = {'Pventbase': '90', 'Pventpointe': '140', 'Dugd': ['14'], 'q_spec_repris': '-420', 'q_repris_cond': '-450', 'A_cond_rep': '25', 'Ratfuitevc': '0.5', 'R_rep': '0.3', 'b': '0.9',
         'theta_ext': '4', 'theta_i_fin': '19.5', 'omega_i_fin': '0.007'}


def draw(rng):
    flow = 0 if rng.random() < 0.05 else rng.randint(20, 900)
    leak = rng.choice([0, rng.randint(1, 150), rng.randint(1, 150)]) or (1 if flow == 0 else 0)
    warm = rng.random() < 0.1
    return {'Pventbase': pick(rng, 0, 200), 'Pventpointe': pick(rng, 0, 300), 'Dugd': [rng.choice(['0', '7', '14', '28', '168', pick(rng, 0, 168)]) for _ in range(rng.choice([1, 2, 3]))],
            'q_spec_repris': str(-flow), 'q_repris_cond': str(-flow - leak), 'A_cond_rep': rng.choice(['0', pick(rng, 1, 50), pick(rng, 1, 50)]), 'Ratfuitevc': rng.choice(['0', '0.5', '1', pick(rng, 0, 1, 2)]),
            'R_rep': rng.choice(['0', pick(rng, 0, 2, 2)]), 'b': rng.choice(['0', '1', pick(rng, 0, 1, 2)]), 'theta_ext': pick(rng, -15, 38),
            'theta_i_fin': '19' if warm else pick(rng, 10, 33), 'omega_i_fin': '0' if warm else pick(rng, 0, 0.02, 4)}


# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-hour-of-a-block': BLOCK,
    'summer-hour-outdoors-warmer': {**BLOCK, 'theta_ext': '34', 'theta_i_fin': '26', 'omega_i_fin': '0.011'},
    'three-outlets': {**BLOCK, 'Dugd': ['14', '28', '7']},
    'no-high-flow': {**BLOCK, 'Dugd': ['0', '0']},
    'high-flow-all-week': {**BLOCK, 'Dugd': ['168']},
    'one-power': {**BLOCK, 'Pventpointe': '90'},
    'fan-without-power': {**BLOCK, 'Pventbase': '0', 'Pventpointe': '0'},
    'ducts-indoors': {**BLOCK, 'Ratfuitevc': '1', 'q_repris_cond': '-420'},
    'ducts-all-outside': {**BLOCK, 'Ratfuitevc': '0'},
    'no-ducts': {**BLOCK, 'A_cond_rep': '0', 'q_repris_cond': '-420'},
    'no-leaks': {**BLOCK, 'q_repris_cond': '-420'},
    'only-leaks': {**BLOCK, 'q_spec_repris': '0', 'q_repris_cond': '-30'},
    'ducts-without-insulation': {**BLOCK, 'R_rep': '0'},
    'ducts-outdoors': {**BLOCK, 'b': '1'},
    'surroundings-as-warm-as-the-group': {**BLOCK, 'b': '0'},
    'dry-air-at-19-degrees': {**BLOCK, 'theta_i_fin': '19', 'omega_i_fin': '0'},
    'humidity-just-below-0': {**BLOCK, 'omega_i_fin': '-0.0001'},
    'refused-negative-normal-power': {**BLOCK, 'Pventbase': '-1'},
    'refused-negative-high-power': {**BLOCK, 'Pventpointe': '-1'},
    'refused-no-outlets': {**BLOCK, 'Dugd': []},
    'refused-negative-hours': {**BLOCK, 'Dugd': ['14', '-1']},
    'refused-more-than-a-week': {**BLOCK, 'Dugd': ['169']},
    'refused-air-blown-in': {**BLOCK, 'q_spec_repris': '5'},
    'refused-fan-moves-less-than-leaves-the-group': {**BLOCK, 'q_repris_cond': '-419'},
    'refused-no-air-at-all': {**BLOCK, 'q_spec_repris': '0', 'q_repris_cond': '0'},
    'refused-negative-duct-area': {**BLOCK, 'A_cond_rep': '-1'},
    'refused-negative-resistance': {**BLOCK, 'R_rep': '-0.01'},
    'refused-share-below-0': {**BLOCK, 'Ratfuitevc': '-0.1'},
    'refused-share-above-1': {**BLOCK, 'Ratfuitevc': '1.1'},
    'refused-b-below-0': {**BLOCK, 'b': '-0.1'},
    'refused-b-above-1': {**BLOCK, 'b': '1.1'},
    'refused-group-below-absolute-zero': {**BLOCK, 'theta_i_fin': '-300'},
    'refused-impossible-humidity': {**BLOCK, 'omega_i_fin': '-0.7'},
}

AT_THE_LIMIT = {
    'domain: count(terminal) > 0 -> count(terminal) >= 0': 'Refused either way: a list without elements has no largest one.',
    'domain: q_repris_cond < 0 -> q_repris_cond <= 0': 'Refused either way: Eq. 623 divides by the flow.',
    'domain: theta_i_fin > -T_0 -> theta_i_fin >= -T_0': 'Refused either way: the density divides by the temperature in kelvins.',
    'domain: omega_i_fin > -(M_w / M_a) -> omega_i_fin >= -(M_w / M_a)': 'Refused either way: the density divides by 0 there.',
}
