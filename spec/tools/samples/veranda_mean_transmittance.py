from samples import pick


def draw(rng):
    size = rng.randint(1, 5)
    return {'A_ue': [pick(rng, 1, 25) for _ in range(size)], 'U_ue': [pick(rng, 1, 6) for _ in range(size)]}


# Two sides, a front and a roof.
VERANDA = {'A_ue': ['6', '6', '10', '15'], 'U_ue': ['2.5', '2.5', '2', '3']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'four-faces': VERANDA,
    'one-face': {'A_ue': ['12'], 'U_ue': ['1.8']},
    'face-without-area': {**VERANDA, 'A_ue': ['0', '6', '10', '15']},
    'face-without-loss': {**VERANDA, 'U_ue': ['0', '2.5', '2', '3']},
    'refused-without-any-face': {'A_ue': [], 'U_ue': []},
    'refused-without-area': {'A_ue': ['0'], 'U_ue': ['1.8']},
    'refused-negative-area': {**VERANDA, 'A_ue': ['-1', '6', '10', '15']},
    'refused-negative-transmittance': {**VERANDA, 'U_ue': ['-1', '2.5', '2', '3']},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'domain: sum_over(face, A_ue) > 0 -> sum_over(face, A_ue) >= 0': 'the formula divides by the area, so 0 is refused too',
}
