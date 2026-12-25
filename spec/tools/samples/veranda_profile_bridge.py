from samples import pick


def draw(rng):
    first = rng.choice(['0', '0.19', pick(rng, 0.19, 0.4, 2)])
    return {'phi': pick(rng, 1, 40), 'dT': rng.choice(['20', pick(rng, 5, 30)]), 'l_p1': first, 'U_p1': pick(rng, 0.5, 2, 2),
            'l_p2': '0' if first == '0' else rng.choice(['0', first, pick(rng, 0.19, 0.4, 2)]), 'U_p2': pick(rng, 0.5, 2, 2)}


# A post between two windows. Both are replaced by zones without heat flow, so all the heat passes through the post.
POST = {'phi': '5', 'dT': '20', 'l_p1': '0', 'U_p1': '0', 'l_p2': '0', 'U_p2': '0'}
# The beam under the roof, with one panel in place of the pane above it.
BEAM = {**POST, 'phi': '14', 'l_p1': '0.2', 'U_p1': '1.25'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'post-between-two-windows': POST,
    'beam-between-window-and-roof': BEAM,
    'rafter-between-two-panes': {**BEAM, 'l_p2': '0.2', 'U_p2': '1.25'},
    'rafter-between-two-kinds-of-filling': {**BEAM, 'l_p2': '0.3', 'U_p2': '0.8'},
    'panel-of-the-smallest-width': {**BEAM, 'l_p1': '0.19'},
    'second-panel-of-the-smallest-width': {**BEAM, 'l_p2': '0.19', 'U_p2': '1.25'},
    'profile-without-heat': {**BEAM, 'phi': '5'},
    'no-heat-at-all': {**POST, 'phi': '0'},
    'refused-panel-too-narrow': {**BEAM, 'l_p1': '0.18'},
    'refused-second-panel-too-narrow': {**BEAM, 'l_p2': '0.18', 'U_p2': '1.25'},
    'refused-second-panel-alone': {**POST, 'l_p2': '0.2', 'U_p2': '0.5'},
    'refused-more-heat-in-the-panel': {**BEAM, 'phi': '4.9'},
    'refused-negative-heat': {**POST, 'phi': '-1'},
    'refused-without-a-difference': {**POST, 'dT': '0'},
    'refused-negative-transmittance': {**BEAM, 'U_p1': '-0.1'},
    'refused-negative-second-transmittance': {**BEAM, 'l_p2': '0.2', 'U_p2': '-0.1'},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'domain: dT > 0 -> dT >= 0': 'the formula divides by dT, so 0 is refused too',
}
