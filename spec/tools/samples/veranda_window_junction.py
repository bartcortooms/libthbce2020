from samples import pick

CASES = ['break-in-the-frame-only', 'break-in-the-window-only', 'breaks-not-in-line', 'no-break-at-all', 'plate-hinged', 'plate-sliding-two-leaves', 'plate-sliding-three-leaves',
         'post-inside-sliding-three-leaves-and-hinged', 'post-inside-sliding-two-leaves-and-hinged', 'post-other', 'corner-two-inside-sliding-two-leaves',
         'corner-two-outside-sliding-two-leaves-or-two-hinged-or-one-of-each', 'corner-two-outside-sliding-three-leaves-or-hinged-and-sliding-three-leaves']


def draw(rng):
    windows = rng.choice(['one', 'two'])
    second = pick(rng, 0.19, 0.4, 2)
    return {'method': rng.choice(['calculated', 'calculated', 'default']), 'case': rng.choice(CASES), 'phi': pick(rng, 10, 60), 'dT': rng.choice(['20', pick(rng, 5, 30)]), 'windows': windows,
            'l_p1': pick(rng, 0.19, 0.4, 2), 'U_p1': pick(rng, 0.5, 2, 2), 'l_p2': second if windows == 'two' else rng.choice(['0', second]), 'U_p2': pick(rng, 0.5, 2, 2),
            'b_f1': pick(rng, 0.05, 0.15, 2), 'U_f1': pick(rng, 1, 5), 'b_f2': pick(rng, 0.05, 0.15, 2) if windows == 'two' else '0', 'U_f2': pick(rng, 1, 5), 'psi_mt': rng.choice(['0', pick(rng, 0.1, 1.5, 2)])}


# The beam under the roof: a window below it and a pane above it.
BEAM = {'method': 'calculated', 'case': 'post-other', 'phi': '29', 'dT': '20', 'windows': 'one', 'l_p1': '0.2', 'U_p1': '1.25', 'l_p2': '0.2', 'U_p2': '1.25', 'b_f1': '0.1', 'U_f1': '2.5',
        'b_f2': '0', 'U_f2': '0', 'psi_mt': '0.6'}
# A post between two windows.
POST = {**BEAM, 'phi': '30', 'windows': 'two', 'b_f2': '0.1', 'U_f2': '3', 'psi_mt': '0.25'}
DEFAULT = {**BEAM, 'method': 'default', 'phi': '0', 'dT': '0', 'l_p1': '0', 'l_p2': '0', 'b_f1': '0', 'psi_mt': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'beam-with-one-window': BEAM,
    'post-between-two-windows': POST,
    'window-beside-masonry': {**BEAM, 'l_p2': '0', 'phi': '24'},
    'panels-of-the-smallest-width': {**POST, 'l_p1': '0.19', 'l_p2': '0.19'},
    'junction-with-less-heat': {**BEAM, 'phi': '26'},
    'transmittances-of-zero': {**POST, 'U_p1': '0', 'U_p2': '0', 'U_f1': '0', 'U_f2': '0', 'psi_mt': '0'},
    **{f'default-{case}': {**DEFAULT, 'case': case} for case in CASES},
    'refused-negative-heat': {**BEAM, 'phi': '-1'},
    'refused-without-a-difference': {**BEAM, 'dT': '0'},
    'refused-panel-too-narrow': {**BEAM, 'l_p1': '0.18'},
    'refused-second-panel-too-narrow': {**BEAM, 'l_p2': '0.18'},
    'refused-second-window-without-a-panel': {**POST, 'l_p2': '0'},
    'refused-window-without-a-frame': {**BEAM, 'b_f1': '0'},
    'refused-second-window-without-a-frame': {**POST, 'b_f2': '0'},
    'refused-frame-without-a-second-window': {**BEAM, 'b_f2': '0.1'},
    'refused-negative-first-panel': {**BEAM, 'U_p1': '-0.1'},
    'refused-negative-second-panel': {**BEAM, 'U_p2': '-0.1'},
    'refused-negative-first-frame': {**BEAM, 'U_f1': '-0.1'},
    'refused-negative-second-frame': {**POST, 'U_f2': '-0.1'},
    'refused-negative-profile': {**BEAM, 'psi_mt': '-0.1'},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'domain: dT > 0 -> dT >= 0': 'the formulas divide by dT, so 0 is refused too',
}
