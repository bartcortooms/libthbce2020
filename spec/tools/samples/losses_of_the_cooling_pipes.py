from samples import pick


def draw(rng):
    count = rng.choice((1, 1, 2, 3))
    leaves = round(rng.uniform(5, 26), 1)
    room = pick(rng, 20, 30)
    return {
        'Q_sys_fr_em': [pick(rng, -3000, -1, 0) for _ in range(count)],
        'theta_dep': str(leaves), 'theta_ret': str(round(leaves + rng.uniform(0, 8), 1)),
        'Mod_pertes': rng.choice(('1', '0', pick(rng, 0.1, 0.9, 2))), 'Mod_circ': rng.choice(('1', '0', pick(rng, 0.1, 1.3, 2))),
        'theta_i_mean': room, 'theta_ext': rng.choice((pick(rng, 12, 38), room)), 'b_therm': rng.choice(('1', '0', '0.5', pick(rng, -0.8, 1.1, 2))),
        'L_vc': rng.choice(('0', pick(rng, 5, 80))), 'L_hvc': pick(rng, 0, 30),
        'U_moyen_vc_fr': pick(rng, 0.1, 0.4, 2), 'U_moyen_hvc_fr': pick(rng, 0.1, 0.4, 2), 'P_aux_fr': pick(rng, 0, 80, 0),
    }


ORDINARY = {
    'Q_sys_fr_em': ['-2500'], 'theta_dep': '7', 'theta_ret': '12', 'Mod_pertes': '1', 'Mod_circ': '0.6', 'theta_i_mean': '26', 'theta_ext': '32', 'b_therm': '0.8',
    'L_vc': '40', 'L_hvc': '10', 'U_moyen_vc_fr': '0.3', 'U_moyen_hvc_fr': '0.2', 'P_aux_fr': '30',
}

# Cases chosen for a reason. The name says which.
NAMED = {
    'pipes-inside-and-in-an-unheated-space': ORDINARY,
    'part-of-the-hour': {**ORDINARY, 'Mod_pertes': '0.4', 'Mod_circ': '0.4'},
    'network-at-rest': {**ORDINARY, 'Q_sys_fr_em': ['0'], 'theta_dep': '26', 'theta_ret': '26', 'Mod_pertes': '0', 'Mod_circ': '0'},
    'pipes-outdoors': {**ORDINARY, 'b_therm': '1'},
    'cool-night-outdoors': {**ORDINARY, 'theta_dep': '18', 'theta_ret': '21', 'theta_ext': '15', 'b_therm': '1'},
    'space-as-warm-as-the-group': {**ORDINARY, 'b_therm': '0'},
    'space-beyond-the-outdoor-air': {**ORDINARY, 'b_therm': '1.1'},
    'negative-factor-of-the-space': {**ORDINARY, 'b_therm': '-0.8'},
    'water-warmer-than-the-room': {**ORDINARY, 'theta_dep': '25', 'theta_ret': '29'},
    'return-warmer-than-the-room': {**ORDINARY, 'theta_dep': '18', 'theta_ret': '30'},
    'all-pipes-inside': {**ORDINARY, 'L_hvc': '0', 'U_moyen_hvc_fr': '0'},
    'all-pipes-outside': {**ORDINARY, 'L_vc': '0', 'U_moyen_vc_fr': '0'},
    'without-a-pump': {**ORDINARY, 'Mod_circ': '0', 'P_aux_fr': '0'},
    'pump-above-its-power': {**ORDINARY, 'Mod_circ': '1.4'},
    'three-emitters': {**ORDINARY, 'Q_sys_fr_em': ['-900', '0', '-1600']},
    'refused-positive-demand': {**ORDINARY, 'Q_sys_fr_em': ['10']},
    'refused-negative-length-inside': {**ORDINARY, 'L_vc': '-1'},
    'refused-negative-length-outside': {**ORDINARY, 'L_hvc': '-1'},
    'refused-negative-loss-per-metre-inside': {**ORDINARY, 'U_moyen_vc_fr': '-0.1'},
    'refused-negative-loss-per-metre-outside': {**ORDINARY, 'U_moyen_hvc_fr': '-0.1'},
    'refused-negative-power': {**ORDINARY, 'P_aux_fr': '-5'},
    'refused-more-than-the-whole-hour': {**ORDINARY, 'Mod_pertes': '1.1'},
    'refused-less-than-no-time': {**ORDINARY, 'Mod_pertes': '-0.1'},
    'refused-negative-pump-factor': {**ORDINARY, 'Mod_circ': '-0.1'},
    'refused-return-colder-than-departure': {**ORDINARY, 'theta_ret': '6'},
}
