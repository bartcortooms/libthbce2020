from samples import pick


def draw(rng):
    return {'phi_rejet': '0' if rng.random() < 0.15 else '-' + pick(rng, 1, 4000)}


# Cases chosen for a reason. The name says which.
NAMED = {
    'takes-heat': {'phi_rejet': '-900'},
    'at-rest': {'phi_rejet': '0'},
    'takes-little': {'phi_rejet': '-0.3'},
    'refused-gives-heat': {'phi_rejet': '1'},
}
