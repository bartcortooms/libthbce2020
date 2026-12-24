from samples import pick

TYPES = ('one-sash', 'two-sashes', 'window-door')


def draw(rng):
    return {
        'type_baie': rng.choice(TYPES), 'Q_ouvrant': rng.choice([pick(rng, 0, 5, 2), pick(rng, 5, 40, 1), pick(rng, 5, 40, 1), pick(rng, 5, 25, 1)]),
        'A_parieto': pick(rng, 0.6, 2.4, 2), 'U_sp_vert_base': pick(rng, 0.7, 1.6, 2), 'U_ap_vert_base': pick(rng, 0.6, 1.3, 2),
        'Sw1_sp_c_base': pick(rng, 0.2, 0.45, 3), 'Sw2_sp_c_base': pick(rng, 0, 0.1, 3), 'Sw3_sp_c_base': rng.choice(['0', pick(rng, 0, 0.02, 3)]),
        'Sw1_sp_e_base': pick(rng, 0.2, 0.45, 3), 'Sw2_sp_e_base': pick(rng, 0, 0.12, 3), 'Sw3_sp_e_base': rng.choice(['0', pick(rng, 0, 0.02, 3)]),
        'Sw2_ap_c_base': pick(rng, 0, 0.05, 3), 'Sw3_ap_c_base': rng.choice(['0', pick(rng, 0, 0.05, 3)]), 'Sw2_ap_e_base': pick(rng, 0, 0.05, 3), 'Sw3_ap_e_base': rng.choice(['0', pick(rng, 0, 0.05, 3)])}


# Invented numbers.
WINDOW = {
    'type_baie': 'two-sashes', 'Q_ouvrant': '15', 'A_parieto': '1.2', 'U_sp_vert_base': '1.1', 'U_ap_vert_base': '0.9', 'Sw1_sp_c_base': '0.33', 'Sw2_sp_c_base': '0.06', 'Sw3_sp_c_base': '0',
    'Sw1_sp_e_base': '0.34', 'Sw2_sp_e_base': '0.07', 'Sw3_sp_e_base': '0', 'Sw2_ap_c_base': '0.03', 'Sw3_ap_c_base': '0', 'Sw2_ap_e_base': '0.035', 'Sw3_ap_e_base': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'two-sashes': WINDOW,
    'one-sash': {**WINDOW, 'type_baie': 'one-sash'},
    'window-door': {**WINDOW, 'type_baie': 'window-door', 'A_parieto': '1.8'},
    'air-that-stands-still': {**WINDOW, 'Q_ouvrant': '0'},
    **{f'{t}-at-5-m3-per-hour': {**WINDOW, 'type_baie': t, 'Q_ouvrant': '5'} for t in TYPES},
    **{f'{t}-just-above-5-m3-per-hour': {**WINDOW, 'type_baie': t, 'Q_ouvrant': '5.01'} for t in TYPES},
    **{f'{t}-at-40-m3-per-hour': {**WINDOW, 'type_baie': t, 'Q_ouvrant': '40', 'A_parieto': '2.5'} for t in TYPES},
    'small-sash-with-much-air': {**WINDOW, 'type_baie': 'one-sash', 'Q_ouvrant': '30', 'A_parieto': '0.7'},
    'second-part-that-would-fall-below-zero': {**WINDOW, 'Sw2_sp_c_base': '0.01', 'Sw2_sp_e_base': '0.02'},
    'nothing-to-start-from': {k: ('0' if k.endswith('_base') else v) for k, v in WINDOW.items()},
    'refused-more-than-40-m3-per-hour': {**WINDOW, 'Q_ouvrant': '40.1'},
    'refused-negative-flow': {**WINDOW, 'Q_ouvrant': '-1'},
    'refused-no-area': {**WINDOW, 'A_parieto': '0'},
    **{f'refused-negative-{k.lower().replace("_", "-")}': {**WINDOW, k: '-0.01'} for k in WINDOW if k.endswith('_base')},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: A_parieto > 0 -> A_parieto >= 0': 'The U-value would then divide by zero, which is refused too.',
}
