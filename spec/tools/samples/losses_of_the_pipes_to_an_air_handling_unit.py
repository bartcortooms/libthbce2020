from samples import pick


def draw(rng):
    heats = rng.random() < 0.6
    runs = rng.random() < 0.8
    asked = pick(rng, 50, 20000, 0) if runs else '0'
    shares = rng.choice((['1'], ['0.75', '0.25'], ['0.5', '0.3', '0.2']))
    departure = pick(rng, 15, 80) if heats else pick(rng, 5, 18)
    if not runs:
        departure = '20' if heats else '26'
    back = departure if not runs else str(round(float(departure) + (-1 if heats else 1) * rng.uniform(1, 15), 1))
    part = rng.choice(('1', '1', pick(rng, 0.1, 1, 2))) if runs else '0'
    return {
        'id_type': rng.choice(('water', 'water', 'water', 'none')), 'id_fonction_ch': '1' if heats else '0',
        'Q_sys_ch_CTA': asked if heats else '0', 'Q_sys_fr_CTA': '0' if heats or not runs else '-' + asked,
        'Rat_surf': shares, 'theta_room': '20' if heats else '26',
        'theta_dep': departure, 'theta_ret': back, 'Mod_pertes': part, 'Mod_circ': rng.choice((part, pick(rng, 0, 1, 2))) if runs else '0',
        'theta_ext': pick(rng, -10, 35), 'b_therm': rng.choice(('1', '1', '0.6', pick(rng, 0, 1, 2))),
        'L_vc': rng.choice(('0', pick(rng, 5, 200, 0))), 'L_hvc': rng.choice(('0', pick(rng, 5, 200, 0))),
        'U_moyen_vc': pick(rng, 0.1, 0.6, 2), 'U_moyen_hvc': pick(rng, 0.1, 0.6, 2), 'P_aux': pick(rng, 0, 300, 0),
    }


HEATS = {
    'id_type': 'water', 'id_fonction_ch': '1', 'Q_sys_ch_CTA': '4200', 'Q_sys_fr_CTA': '0', 'Rat_surf': ['0.6', '0.4'],
    'theta_room': '20', 'theta_dep': '60', 'theta_ret': '44', 'Mod_pertes': '1', 'Mod_circ': '0.8', 'theta_ext': '-3', 'b_therm': '0.6',
    'L_vc': '30', 'L_hvc': '20', 'U_moyen_vc': '0.2', 'U_moyen_hvc': '0.3', 'P_aux': '80',
}
COOLS = {
    **HEATS, 'id_fonction_ch': '0', 'Q_sys_ch_CTA': '0', 'Q_sys_fr_CTA': '-2500',
    'theta_room': '26', 'theta_dep': '7', 'theta_ret': '12', 'theta_ext': '31',
}

# Cases chosen for a reason. The name says which.
NAMED = {
    'heating': HEATS,
    'cooling': COOLS,
    'part-of-the-hour': {**HEATS, 'Mod_pertes': '0.4', 'Mod_circ': '0.4'},
    'water-colder-than-the-rooms': {**HEATS, 'theta_dep': '19', 'theta_ret': '15'},
    'water-warmer-than-outdoors-while-it-cools': {**COOLS, 'theta_ext': '5', 'b_therm': '1'},
    'electric-coil': {**HEATS, 'id_type': 'none'},
    'coil-that-cools-the-air-directly': {**COOLS, 'id_type': 'none'},
    'at-rest': {**HEATS, 'Q_sys_ch_CTA': '0', 'theta_dep': '20', 'theta_ret': '20', 'Mod_pertes': '0', 'Mod_circ': '0'},
    'pipes-in-the-open-air': {**HEATS, 'b_therm': '1'},
    'refused-heat-of-a-network-that-cools': {**COOLS, 'Q_sys_ch_CTA': '10'},
    'refused-cold-of-a-network-that-heats': {**HEATS, 'Q_sys_fr_CTA': '-10'},
    'refused-negative-length': {**HEATS, 'L_vc': '-1'},
}
