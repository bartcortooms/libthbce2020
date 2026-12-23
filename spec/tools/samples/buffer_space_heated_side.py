from samples import pick


def draw(rng):
    size = rng.randint(1, 4)

    def each(low, high):
        return [rng.choice(['0', pick(rng, low, high)]) for _ in range(size)]
    return {'H_ges_set': each(1, 30), 'H_Th_set_op': [pick(rng, 1, 60) for _ in range(size)], 'H_Th_set_pt': each(0.1, 8),
            'theta_i_fin': [pick(rng, 14, 30) for _ in range(size)]}


# A garage beside a living room (first group) and under a bedroom (second group).
GARAGE = {'H_ges_set': ['0', '0'], 'H_Th_set_op': ['7.5', '5'], 'H_Th_set_pt': ['1.5', '1'], 'theta_i_fin': ['20', '17']}
# A veranda in front of a living room, behind a wall and a glass door.
VERANDA = {'H_ges_set': ['7.2'], 'H_Th_set_op': ['2.4'], 'H_Th_set_pt': ['0.9'], 'theta_i_fin': ['19']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'garage-beside-two-groups': GARAGE,
    'veranda-behind-one-group': VERANDA,
    'first-hour-with-two-groups-at-19': {**GARAGE, 'theta_i_fin': ['19', '19']},
    'round-numbers': {**GARAGE, 'H_Th_set_op': ['100', '50'], 'H_Th_set_pt': ['0', '0'], 'theta_i_fin': ['20', '26']},
    'group-without-conductance': {**GARAGE, 'H_Th_set_op': ['12', '0'], 'H_Th_set_pt': ['0', '0']},
    'veranda-behind-two-groups': {**GARAGE, 'H_ges_set': ['9', '4.5']},
    'refused-without-any-group': {name: [] for name in GARAGE},
    'refused-without-conductance': {**VERANDA, 'H_ges_set': ['0'], 'H_Th_set_op': ['0'], 'H_Th_set_pt': ['0']},
    'refused-negative-window': {**VERANDA, 'H_ges_set': ['-0.1']},
    'refused-negative-wall': {**VERANDA, 'H_Th_set_op': ['-0.1']},
    'refused-negative-bridge': {**VERANDA, 'H_Th_set_pt': ['-0.1']},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'domain: H_et_th_int_eq > 0 -> H_et_th_int_eq >= 0': 'without a conductance Eq. 108 divides by zero, which is refused too',
}
