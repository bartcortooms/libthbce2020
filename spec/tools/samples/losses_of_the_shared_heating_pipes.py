from samples import pick

PUMPS = ('none', 'constant-speed', 'constant-pressure', 'reduced-pressure')


def draw(rng):
    count = rng.choice((1, 2, 2, 3))
    runs = rng.random() < 0.85
    design = [pick(rng, 0.05, 1.5, 2) for _ in range(count)]
    whole = round(sum(map(float, design)), 2)
    asks = runs and rng.random() < 0.85
    return {
        'Q_sys_ch_ds': [pick(rng, 0, 6000, 0) if asks else '0' for _ in range(count)],
        'A_gr': [pick(rng, 20, 400, 0) for _ in range(count)], 'Rat_eff_ch_ds': [rng.choice(('1', '1', pick(rng, 0.2, 1))) for _ in range(count)],
        'Mod_pertes_ds': [rng.choice(('1', '0', pick(rng, 0.1, 0.9, 2))) if runs else '0' for _ in range(count)], 'q_nom_ch_ds': design,
        'delta_fonct': '1' if runs else '0', 'q_eff': rng.choice((str(whole), str(round(whole * rng.uniform(0.1, 1.3), 2)))) if runs else '0',
        'theta_moy': rng.choice(('20', pick(rng, 15, 65), pick(rng, 25, 65))) if runs else '20', 'theta_ext': rng.choice(('20', pick(rng, -12, 25), pick(rng, -12, 15))),
        'b_therm': rng.choice(('1', '0', '0.5', pick(rng, -0.5, 1.2, 2))),
        'L_vc': rng.choice(('0', pick(rng, 10, 300, 0))), 'L_hvc': rng.choice(('0', pick(rng, 5, 150, 0))),
        'U_moyen_vc_ch': pick(rng, 0.1, 0.5, 2), 'U_moyen_hvc_ch': pick(rng, 0.1, 0.5, 2),
        'id_circ_ch': rng.choice(PUMPS), 'P_aux_ch': pick(rng, 0, 400, 0),
    }


# Three groups in a block of flats: 60 m of pipes in a cellar and 140 m in the heated shafts.
ORDINARY = {
    'Q_sys_ch_ds': ['3000', '4500', '1500'], 'A_gr': ['120', '180', '70'], 'Rat_eff_ch_ds': ['1', '1', '0.9'], 'Mod_pertes_ds': ['1', '1', '1'], 'q_nom_ch_ds': ['0.4', '0.6', '0.2'],
    'delta_fonct': '1', 'q_eff': '0.9', 'theta_moy': '45', 'theta_ext': '4', 'b_therm': '0.8', 'L_vc': '140', 'L_hvc': '60', 'U_moyen_vc_ch': '0.3', 'U_moyen_hvc_ch': '0.2',
    'id_circ_ch': 'constant-pressure', 'P_aux_ch': '180',
}
PART = {**ORDINARY, 'Mod_pertes_ds': ['0.4', '0.7', '0'], 'Q_sys_ch_ds': ['3000', '4500', '0'], 'q_eff': '1'}
REST = {**ORDINARY, 'Q_sys_ch_ds': ['0', '0', '0'], 'Mod_pertes_ds': ['0', '0', '0'], 'delta_fonct': '0', 'q_eff': '0', 'theta_moy': '20'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'three-groups-with-pipes-in-a-cellar': ORDINARY,
    'pump-that-lowers-the-pressure': {**ORDINARY, 'id_circ_ch': 'reduced-pressure'},
    'pump-of-constant-speed': {**ORDINARY, 'id_circ_ch': 'constant-speed'},
    'without-a-pump': {**ORDINARY, 'id_circ_ch': 'none'},
    'groups-that-run-for-a-part-of-the-hour': PART,
    'part-of-the-hour-with-constant-speed': {**PART, 'id_circ_ch': 'constant-speed'},
    'at-rest': REST,
    'at-rest-in-a-cold-cellar': {**REST, 'b_therm': '1', 'theta_ext': '-7'},
    'water-flows-and-nobody-asks': {**ORDINARY, 'Q_sys_ch_ds': ['0', '0', '0']},
    'one-group': {**ORDINARY, 'Q_sys_ch_ds': ['3000'], 'A_gr': ['120'], 'Rat_eff_ch_ds': ['1'], 'Mod_pertes_ds': ['0.6'], 'q_nom_ch_ds': ['0.4'], 'q_eff': '0.4'},
    'no-length-and-no-pump-as-in-a-house': {**ORDINARY, 'L_vc': '0', 'L_hvc': '0', 'id_circ_ch': 'none', 'P_aux_ch': '0'},
    'water-at-20-degrees': {**ORDINARY, 'theta_moy': '20'},
    'water-colder-than-the-rooms': {**ORDINARY, 'theta_moy': '18'},
    'water-colder-than-all-around': {**ORDINARY, 'theta_moy': '18', 'theta_ext': '24', 'b_therm': '1'},
    'pipes-outdoors': {**ORDINARY, 'b_therm': '1', 'theta_ext': '-7'},
    'cellar-as-warm-as-the-rooms': {**ORDINARY, 'b_therm': '0'},
    'cellar-colder-than-outdoors': {**ORDINARY, 'b_therm': '1.1'},
    'pump-at-the-design-flow': {**ORDINARY, 'q_eff': '1.2'},
    'flow-above-the-design-flow': {**ORDINARY, 'q_eff': '1.5'},
    'flow-above-the-design-flow-with-a-falling-pressure': {**ORDINARY, 'q_eff': '1.5', 'id_circ_ch': 'reduced-pressure'},
    'constant-speed-without-a-design-flow': {**ORDINARY, 'id_circ_ch': 'constant-speed', 'q_nom_ch_ds': ['0', '0', '0']},
    'emitters-that-heat-nothing-in-one-group': {**ORDINARY, 'Rat_eff_ch_ds': ['1', '1', '0']},
    'pipes-that-lose-nothing': {**ORDINARY, 'U_moyen_vc_ch': '0', 'U_moyen_hvc_ch': '0'},
    'no-flow-although-one-group-gives-a-part-of-the-hour': {**REST, 'Mod_pertes_ds': ['0', '0.5', '0'], 'theta_moy': '45'},
    'refused-variable-speed-without-a-design-flow': {**ORDINARY, 'q_nom_ch_ds': ['0', '0', '0']},
    'refused-negative-demand': {**ORDINARY, 'Q_sys_ch_ds': ['3000', '-1', '1500']},
    'refused-group-without-area': {**ORDINARY, 'A_gr': ['120', '0', '70']},
    'refused-negative-share': {**ORDINARY, 'Rat_eff_ch_ds': ['1', '1', '-0.1']},
    'refused-pipes-that-serve-nothing': {**ORDINARY, 'Rat_eff_ch_ds': ['0', '0', '0']},
    'refused-more-than-the-whole-hour': {**ORDINARY, 'Mod_pertes_ds': ['1', '1.1', '1']},
    'refused-less-than-no-time': {**ORDINARY, 'Mod_pertes_ds': ['1', '-0.1', '1']},
    'refused-indicator-of-a-half': {**ORDINARY, 'delta_fonct': '0.5'},
    'refused-negative-flow': {**ORDINARY, 'q_eff': '-0.1'},
    'refused-negative-design-flow': {**ORDINARY, 'q_nom_ch_ds': ['0.4', '0.6', '-0.2']},
    'refused-negative-length-inside': {**ORDINARY, 'L_vc': '-1'},
    'refused-negative-length-outside': {**ORDINARY, 'L_hvc': '-1'},
    'refused-negative-loss-per-metre-inside': {**ORDINARY, 'U_moyen_vc_ch': '-0.1'},
    'refused-negative-loss-per-metre-outside': {**ORDINARY, 'U_moyen_hvc_ch': '-0.1'},
    'refused-negative-power': {**ORDINARY, 'P_aux_ch': '-5'},
}

AT_THE_LIMIT = {
    'domain: A_dess_ch > 0 -> A_dess_ch >= 0': 'Refused either way: the shares divide by it.',
    'domain: q_nom_ch > 0 -> q_nom_ch >= 0': 'Refused either way: Eq. 908 divides by it.',
}
