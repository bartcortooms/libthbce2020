from samples import pick


def draw(rng):
    other = rng.choice(['nothing', 'pane-or-panel', 'polycarbonate'])
    return {'phi': pick(rng, 10, 60), 'dT': rng.choice(['20', pick(rng, 5, 30)]), 'b_1': pick(rng, 0.19, 0.4, 2), 'U_1': pick(rng, 0.5, 3), 'other_side': other,
            'b_2': '0' if other == 'nothing' else pick(rng, 0.19, 0.4, 2), 'U_2': pick(rng, 0.5, 3), 'psi_mt': rng.choice(['0', pick(rng, 0.1, 1.5, 2)])}


# A pane of the roof in the beam above the windows.
PANE = {'phi': '18', 'dT': '20', 'b_1': '0.2', 'U_1': '1.6', 'other_side': 'nothing', 'b_2': '0', 'U_2': '0', 'psi_mt': '0.5'}
# A rafter between two such panes.
RAFTER = {**PANE, 'phi': '26', 'other_side': 'pane-or-panel', 'b_2': '0.2', 'U_2': '1.6'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'pane-in-the-beam': PANE,
    'rafter-between-two-panes': RAFTER,
    'pane-beside-an-opaque-panel': {**RAFTER, 'U_2': '0.6'},
    'pane-beside-polycarbonate': {**RAFTER, 'other_side': 'polycarbonate', 'U_2': '2.4'},
    'edge-without-extra-heat': {**PANE, 'phi': '16.4'},
    'edge-with-less-heat': {**PANE, 'phi': '16'},
    'profile-without-heat': {**PANE, 'psi_mt': '0'},
    'transmittances-of-zero': {**RAFTER, 'U_1': '0', 'U_2': '0'},
    'no-heat-at-all': {**PANE, 'phi': '0'},
    'refused-negative-heat': {**PANE, 'phi': '-1'},
    'refused-without-a-difference': {**PANE, 'dT': '0'},
    'refused-pane-without-width': {**PANE, 'b_1': '0'},
    'refused-width-of-nothing': {**PANE, 'b_2': '0.2'},
    'refused-second-pane-without-width': {**RAFTER, 'b_2': '0'},
    'refused-negative-transmittance': {**PANE, 'U_1': '-0.1'},
    'refused-negative-second-transmittance': {**RAFTER, 'U_2': '-0.1'},
    'refused-negative-profile': {**PANE, 'psi_mt': '-0.1'},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'domain: dT > 0 -> dT >= 0': 'the formulas divide by dT, so 0 is refused too',
}
