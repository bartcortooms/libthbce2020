from samples import pick


def draw(rng):
    straight = pick(rng, 0, 0.8, 2)
    return {'phi': pick(rng, 5, 60), 'dT': rng.choice(['20', pick(rng, 5, 30)]), 'b_t': pick(rng, 0.2, 1.3, 2), 'tau_e_nh': straight, 'q_i': pick(rng, 0, 0.2, 2), 'tau_v_nh': pick(rng, 0, 0.9, 2)}


# A clear sheet for a roof, 1 m wide.
CLEAR = {'phi': '48', 'dT': '20', 'b_t': '1', 'tau_e_nh': '0.6', 'q_i': '0.1', 'tau_v_nh': '0.6'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'clear-sheet': CLEAR,
    'white-sheet': {**CLEAR, 'tau_e_nh': '0.24', 'q_i': '0.16', 'tau_v_nh': '0.2'},
    'narrow-drawing': {**CLEAR, 'phi': '12', 'b_t': '0.25'},
    'all-light-passes': {**CLEAR, 'tau_e_nh': '1', 'q_i': '0', 'tau_v_nh': '1'},
    'nothing-passes': {**CLEAR, 'phi': '0', 'tau_e_nh': '0', 'q_i': '0', 'tau_v_nh': '0'},
    'refused-negative-heat': {**CLEAR, 'phi': '-1'},
    'refused-without-a-difference': {**CLEAR, 'dT': '0'},
    'refused-without-width': {**CLEAR, 'b_t': '0'},
    'refused-negative-energy': {**CLEAR, 'tau_e_nh': '-0.1'},
    'refused-negative-heat-inside': {**CLEAR, 'q_i': '-0.1'},
    'refused-more-energy-than-sun': {**CLEAR, 'tau_e_nh': '0.95'},
    'refused-negative-light': {**CLEAR, 'tau_v_nh': '-0.1'},
    'refused-more-light-than-falls': {**CLEAR, 'tau_v_nh': '1.1'},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'domain: dT > 0 -> dT >= 0': 'Formula 157 divides by dT, so 0 is refused too',
    'domain: b_t > 0 -> b_t >= 0': 'the same for the width',
}
