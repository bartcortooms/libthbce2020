from samples import pick


def draw(rng):
    groups = rng.choice([1, 1, 1, 2, 3])
    return {
        'air': rng.choice(['mixed', 'mixed', 'mixed', 'extract']),
        'theta_ext': rng.choice([pick(rng, -5, 10), pick(rng, -5, 10), pick(rng, -15, 35), '-5', '10']),
        'T_air_extrait': pick(rng, 14, 30),
        'q_m_air_extrait': pick(rng, 0.01, 0.15, 3),
        'theta_i_fin': [rng.choice(['19', pick(rng, 15, 30)]) for _ in range(groups)],
        'omega_i_fin': [rng.choice(['0', pick(rng, 0.003, 0.014, 4)]) for _ in range(groups)],
    }


WINTER = {'air': 'mixed', 'theta_ext': '4', 'T_air_extrait': '20', 'q_m_air_extrait': '0.035', 'theta_i_fin': ['19'], 'omega_i_fin': ['0']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'mixture-in-winter': WINTER,
    'the-same-machine-on-extracted-air-alone': {**WINTER, 'air': 'extract'},
    'humid-and-warmer-rooms': {**WINTER, 'theta_i_fin': ['21.5'], 'omega_i_fin': ['0.008']},
    'colder-than-minus-5': {**WINTER, 'theta_ext': '-5.1'},
    'exactly-minus-5': {**WINTER, 'theta_ext': '-5'},
    'just-above-minus-5': {**WINTER, 'theta_ext': '-4.9'},
    'just-below-10': {**WINTER, 'theta_ext': '9.9'},
    'exactly-10': {**WINTER, 'theta_ext': '10'},
    'warmer-than-10': {**WINTER, 'theta_ext': '10.1'},
    'summer': {**WINTER, 'theta_ext': '31', 'T_air_extrait': '27.5'},
    'no-extracted-air-while-it-mixes': {**WINTER, 'q_m_air_extrait': '0'},
    'all-air-is-extracted-air': {**WINTER, 'q_m_air_extrait': '0.117'},
    'more-extracted-air-than-350-m3': {**WINTER, 'q_m_air_extrait': '0.15'},
    'two-groups': {**WINTER, 'theta_i_fin': ['18', '22.4'], 'omega_i_fin': ['0.006', '0.009']},
    'refused-no-group': {**WINTER, 'theta_i_fin': [], 'omega_i_fin': []},
    'refused-negative-flow': {**WINTER, 'q_m_air_extrait': '-0.035'},
    'refused-negative-humidity': {**WINTER, 'omega_i_fin': ['-0.001']},
}
