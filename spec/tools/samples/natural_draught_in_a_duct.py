from samples import pick

# A house of two storeys in winter, with a duct from the bathroom through the roof.
HOUSE = {
    'theta_ext': '5', 'we': '0.004', 'V_ventc': '3', 'z_0': '100', 'hauteur_de_tirage': 'default', 'h_mot_projet': '6', 'delta_permea_verticale': '0', 'h_zone': '5',
    'h_cond': '5', 'Per_cond': '0.5', 'N_id': '1', 'type_bouche': 'fixed', 'A_sect_base': '100', 'A_sect_pointe': '200', 'Dugd': '14',
    'dP_1': '2', 'dP_2': '4', 'dP_3': '8', 'dP_4': '12', 'dP_5': '16', 'dP_6': '20',
    'Q_v1': '30', 'Q_v2': '45', 'Q_v3': '50', 'Q_v4': '52', 'Q_v5': '53', 'Q_v6': '55', 'A_cond': '2.5', 'K_res': '0.0000675',
    'C_extr_1': '-0.6', 'C_extr_2': '-0.5', 'C_extr_3': '-0.4', 'C_extr_4': '-0.25', 'C_extr_5': '-0.1', 'C_extr_6': '0.2', 'C_extr_7': '0.6', 'C_extr_8': '2.5', 'xi_extr': '1.5',
    'Cdep': '1.3', 'theta_i_fin': '20', 'omega_i_fin': '0.006', 'P_ib': '-65', 'rho_ext_prev': '1.26', 'rho_int_prev': '1.19',
}
REGULATING = {**HOUSE, 'type_bouche': 'self-regulating', 'Cdep': '1.15'}
# No wind, the same air on both sides, and P_ib at the floor: only P_ib pushes.
STILL = {**HOUSE, 'V_ventc': '0', 'theta_ext': '19', 'we': '0', 'theta_i_fin': '19', 'omega_i_fin': '0', 'z_0': '0', 'rho_ext_prev': '1.2', 'rho_int_prev': '1.2', 'P_ib': '0'}

CLIFF = {**STILL, 'V_ventc': '4', 'xi_extr': '0', 'h_cond': '0', 'A_cond': '0', 'K_res': '0'}


def draw(rng):
    still = rng.random() < 0.15
    pressures = [round(rng.uniform(0.5, 6), 1)]
    flows = [rng.randint(5, 60)]
    coefficients = [round(rng.uniform(-1.2, 0.2), 2)]
    for _ in range(5):
        pressures.append(round(pressures[-1] + rng.uniform(1, 25), 1))
        flows.append(flows[-1] + rng.randint(1, 25))
    for _ in range(7):
        coefficients.append(round(coefficients[-1] + rng.choice([0, rng.uniform(0, 0.5)]), 2))
    coefficients[7] = round(coefficients[7] + rng.uniform(0, 3), 2)
    z_0 = rng.choice([0, rng.randint(0, 900)])
    before = [round(rng.uniform(1.14, 1.35), 3), round(rng.uniform(1.15, 1.23), 3)]
    push = rng.uniform(-8, 6)
    given = {
        'theta_ext': pick(rng, -10, 35), 'we': pick(rng, -0.002, 0.015, 4), 'V_ventc': rng.choice(['0', pick(rng, 0, 2), pick(rng, 0, 12)]), 'z_0': str(z_0),
        'hauteur_de_tirage': rng.choice(['default', 'default', 'project']), 'h_mot_projet': pick(rng, 0, 20), 'delta_permea_verticale': rng.choice(['0', '1']), 'h_zone': pick(rng, 2, 15),
        'h_cond': pick(rng, 0, 15), 'Per_cond': pick(rng, 0.2, 1.5, 2), 'N_id': str(rng.choice([1, 1, 2, 5])), 'type_bouche': rng.choice(['fixed', 'self-regulating']),
        'A_sect_base': pick(rng, 20, 300, 0), 'A_sect_pointe': pick(rng, 20, 500, 0), 'Dugd': rng.choice(['0', '14', '28', pick(rng, 0, 168)]),
        **{f'dP_{i + 1}': str(p) for i, p in enumerate(pressures)}, **{f'Q_v{i + 1}': str(q) for i, q in enumerate(flows)},
        'A_cond': rng.choice(['0', pick(rng, 0.5, 15), pick(rng, 0.5, 15)]), 'K_res': rng.choice(['0', '0.0000675', '0.0000675', '0.000027', '0.0002']),
        **{f'C_extr_{i + 1}': str(c) for i, c in enumerate(coefficients)}, 'xi_extr': rng.choice(['0', '0.01', *[pick(rng, 0.2, 4)] * 8]), 'Cdep': rng.choice(['1', '1.15', '1.3', pick(rng, 0.5, 1.5, 2)]),
        'theta_i_fin': pick(rng, 14, 32), 'omega_i_fin': pick(rng, 0, 0.015, 4),
        'P_ib': str(round(push - 9.81 * z_0 * (before[0] - before[1]), 1)), 'rho_ext_prev': str(before[0]), 'rho_int_prev': str(before[1]),
    }
    if still:
        given.update(V_ventc='0', theta_ext=given['theta_i_fin'], we=given['omega_i_fin'], z_0='0', rho_int_prev=given['rho_ext_prev'], P_ib=rng.choice(['0', '4', '-3']))
    return given


# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-hour-of-a-house': HOUSE,
    'summer-hour-air-comes-down': {**HOUSE, 'theta_ext': '34', 'we': '0.011', 'theta_i_fin': '26', 'omega_i_fin': '0.011', 'V_ventc': '1', 'z_0': '0', 'P_ib': '-1'},
    'cold-air-comes-down': {**HOUSE, 'V_ventc': '0', 'P_ib': '-76'},
    'no-wind': {**HOUSE, 'V_ventc': '0'},
    'light-wind-beyond-the-test': {**HOUSE, 'V_ventc': '0.05', 'P_ib': '-50'},
    'light-wind-between-the-two-models': {**HOUSE, 'V_ventc': '0.6', 'P_ib': '-60', 'xi_extr': '0.4'},
    'wind-of-the-test': {**HOUSE, 'V_ventc': '8'},
    'strong-wind': {**HOUSE, 'V_ventc': '14', 'P_ib': '-68'},
    'strong-wind-pushes-air-down': {**HOUSE, 'V_ventc': '10', 'C_extr_1': '0.1', 'C_extr_2': '0.15', 'C_extr_3': '0.2', 'C_extr_4': '0.3', 'C_extr_5': '0.4', 'C_extr_6': '0.5'},
    'three-steps-exactly': {**STILL, 'V_ventc': '4', 'C_extr_8': '4.5', 'xi_extr': '0.5', 'P_ib': '40'},
    'two-steps-exactly': {**STILL, 'V_ventc': '1', 'C_extr_8': '2', 'xi_extr': '0.5', 'P_ib': '6'},
    'nineteen-steps-exactly': {**STILL, 'V_ventc': '0.5', 'C_extr_8': '36.1', 'xi_extr': '0.1', 'P_ib': '30'},
    'twenty-steps-exactly': {**STILL, 'V_ventc': '0.5', 'C_extr_8': '40', 'xi_extr': '0.1', 'P_ib': '30'},
    'many-steps': {**HOUSE, 'V_ventc': '0.5', 'C_extr_8': '12', 'xi_extr': '0.1', 'P_ib': '-50'},
    'loss-too-weak-for-twenty-steps': {**HOUSE, 'C_extr_8': '30', 'xi_extr': '0.05'},
    'loss-too-weak-in-a-gale': {**HOUSE, 'V_ventc': '20', 'xi_extr': '0.05', 'P_ib': '-60'},
    'loss-too-weak-and-a-flow-beyond-the-test': {**STILL, 'V_ventc': '14', 'C_extr_7': '-0.05', 'C_extr_6': '-0.1', 'C_extr_8': '0', 'xi_extr': '0', 'P_ib': '200', 'A_sect_base': '900', 'A_sect_pointe': '900'},
    # Without a duct the losses are round numbers: 11.04 Pa at the end of the test, 4 m/s.
    'cowl-that-falls-hardly-slower-than-the-bend-rises': {**CLIFF, 'C_extr_8': '43.69', 'P_ib': '500'},
    'refused-cowl-that-falls-a-little-faster': {**CLIFF, 'C_extr_8': '43.8', 'P_ib': '500'},
    'nearly-the-largest-push-with-one-flow': {**CLIFF, 'C_extr_8': '100', 'P_ib': '220.7'},
    'refused-push-a-little-larger': {**CLIFF, 'C_extr_8': '100', 'P_ib': '220.9'},
    'cowl-without-loss': {**HOUSE, 'V_ventc': '0', 'xi_extr': '0'},
    'self-regulating': REGULATING,
    'self-regulating-below-the-first-point': {**REGULATING, 'P_ib': '-70', 'V_ventc': '1'},
    'self-regulating-second-line': {**REGULATING, 'P_ib': '-66'},
    'self-regulating-third-line': {**REGULATING, 'P_ib': '-61'},
    'self-regulating-fourth-line': {**REGULATING, 'P_ib': '-57'},
    'self-regulating-fifth-line': {**REGULATING, 'P_ib': '-53'},
    'self-regulating-beyond-the-last-point': {**REGULATING, 'P_ib': '-40'},
    'self-regulating-air-comes-down': {**REGULATING, 'P_ib': '-80', 'N_id': '3'},
    'self-regulating-flow-falls-less-than-leaks-grow': {**REGULATING, 'Q_v5': '51.9', 'P_ib': '-55'},
    'self-regulating-without-leaks': {**REGULATING, 'K_res': '0', 'P_ib': '-58'},
    'four-ducts-of-collective-housing': {**HOUSE, 'N_id': '4', 'Dugd': '28', 'A_cond': '8', 'h_cond': '14', 'Per_cond': '0.8'},
    'high-flow-all-week': {**HOUSE, 'Dugd': '168'},
    'no-high-flow': {**HOUSE, 'Dugd': '0'},
    'air-moves-between-storeys': {**HOUSE, 'delta_permea_verticale': '1', 'h_zone': '9'},
    'height-of-the-project': {**HOUSE, 'hauteur_de_tirage': 'project', 'h_mot_projet': '11'},
    'at-sea-level': {**HOUSE, 'z_0': '0', 'P_ib': '-1'},
    'at-900-m': {**HOUSE, 'z_0': '900', 'P_ib': '-616'},
    'below-sea-level': {**HOUSE, 'z_0': '-3', 'P_ib': '1.1'},
    'duct-without-leaks': {**HOUSE, 'K_res': '0'},
    'leaky-duct': {**HOUSE, 'K_res': '0.0005', 'A_cond': '15'},
    'narrow-duct': {**HOUSE, 'Per_cond': '0.25', 'h_cond': '12'},
    'vent-without-a-duct': {**HOUSE, 'h_cond': '0', 'A_cond': '0'},
    'no-excess': {**HOUSE, 'Cdep': '1'},
    'nothing-pushes-the-air': STILL,
    'nothing-pushes-the-air-self-regulating': {**STILL, 'type_bouche': 'self-regulating'},
    'excess-0': {**HOUSE, 'Cdep': '0'},
    'excess-at-its-limit': {**HOUSE, 'Cdep': '1.5'},
    'humidity-just-below-0': {**HOUSE, 'we': '-0.0002'},
    'flat-coefficients': {**HOUSE, **{f'C_extr_{i}': '-0.3' for i in range(1, 9)}},
    'fixed-vent-with-meaningless-measurements': {**HOUSE, **{f'dP_{i}': '0' for i in range(1, 7)}, **{f'Q_v{i}': '-1' for i in range(1, 7)}},
    'self-regulating-without-openings': {**REGULATING, 'A_sect_base': '0', 'A_sect_pointe': '0'},
    'self-regulating-no-flow-at-later-points': {**REGULATING, 'Q_v1': '0.001', 'Q_v2': '0', 'Q_v3': '0', 'Q_v4': '0', 'Q_v5': '0', 'Q_v6': '0'},
    'closed-at-the-normal-flow': {**HOUSE, 'A_sect_base': '0'},
    'closed-at-the-high-flow': {**HOUSE, 'A_sect_pointe': '0'},
    'flat-zone-and-height-0': {**HOUSE, 'h_zone': '0', 'hauteur_de_tirage': 'project', 'h_mot_projet': '0', 'P_ib': '-60'},
    'refused-outdoors-at-absolute-zero': {**HOUSE, 'theta_ext': '-273'},
    'refused-group-below-absolute-zero': {**HOUSE, 'theta_i_fin': '-300'},
    'refused-impossible-outdoor-humidity': {**HOUSE, 'we': '-0.7'},
    'refused-impossible-indoor-humidity': {**HOUSE, 'omega_i_fin': '-0.7'},
    'refused-negative-wind': {**HOUSE, 'V_ventc': '-1'},
    'refused-no-density-outdoors-before': {**HOUSE, 'rho_ext_prev': '0'},
    'refused-no-density-indoors-before': {**HOUSE, 'rho_int_prev': '0'},
    'refused-negative-duct-height': {**HOUSE, 'h_cond': '-1'},
    'refused-negative-own-height': {**HOUSE, 'h_mot_projet': '-1'},
    'refused-negative-zone-height': {**HOUSE, 'h_zone': '-1'},
    'refused-half-an-indicator': {**HOUSE, 'delta_permea_verticale': '0.5'},
    'refused-no-perimeter': {**HOUSE, 'Per_cond': '0'},
    'refused-no-ducts': {**HOUSE, 'N_id': '0'},
    'refused-negative-opening': {**HOUSE, 'A_sect_base': '-1'},
    'refused-negative-high-opening': {**HOUSE, 'A_sect_pointe': '-1'},
    'refused-negative-hours': {**HOUSE, 'Dugd': '-1'},
    'refused-more-than-a-week': {**HOUSE, 'Dugd': '169'},
    'refused-closed-vent': {**HOUSE, 'A_sect_base': '0', 'A_sect_pointe': '0'},
    'refused-negative-duct-area': {**HOUSE, 'A_cond': '-1'},
    'refused-negative-leak': {**HOUSE, 'K_res': '-0.00001'},
    'refused-no-first-flow': {**REGULATING, 'Q_v1': '0'},
    'refused-negative-flow': {**REGULATING, 'Q_v2': '-1'},
    'refused-negative-last-flow': {**REGULATING, 'Q_v6': '-1'},
    'refused-first-pressure-0': {**REGULATING, 'dP_1': '0'},
    'refused-second-pressure-as-the-first': {**REGULATING, 'dP_2': '2'},
    'refused-third-pressure-as-the-second': {**REGULATING, 'dP_3': '4'},
    'refused-fifth-pressure-as-the-fourth': {**REGULATING, 'dP_5': '12'},
    'refused-sixth-pressure-as-the-fifth': {**REGULATING, 'dP_6': '16'},
    'refused-second-total-as-the-first': {**REGULATING, 'K_res': '0', 'Q_v2': '30'},
    'refused-third-total-as-the-second': {**REGULATING, 'K_res': '0', 'Q_v3': '45'},
    'refused-fifth-total-as-the-fourth': {**REGULATING, 'K_res': '0', 'Q_v5': '52'},
    'refused-sixth-total-as-the-fifth': {**REGULATING, 'K_res': '0', 'Q_v6': '53'},
    'refused-two-equal-pressures': {**REGULATING, 'dP_3': '12'},
    'refused-flow-that-falls': {**REGULATING, 'Q_v5': '40'},
    'refused-equal-totals': {**REGULATING, 'K_res': '0', 'Q_v4': '50'},
    'refused-coefficients-that-fall': {**HOUSE, 'C_extr_4': '-0.45'},
    'refused-negative-loss': {**HOUSE, 'xi_extr': '-0.1'},
    'refused-push-with-several-flows': {**CLIFF, 'C_extr_8': '200', 'P_ib': '1870', 'A_sect_base': '2000', 'A_sect_pointe': '2000'},
    'refused-negative-excess': {**HOUSE, 'Cdep': '-0.1'},
    'refused-too-much-excess': {**HOUSE, 'Cdep': '1.51'},
    'refused-negative-pressure-for-a-fixed-vent': {**HOUSE, 'dP_1': '-1'},
}

AT_THE_LIMIT = {
    'q_v_cond solvable: dP_mot <= dP_extr_lim2 + n_lim * pertes_lim1 -> dP_mot < dP_extr_lim2 + n_lim * pertes_lim1': 'With ordinary floating-point numbers a case exactly on this limit is calculated or refused by chance.',
    'part_fuites: q_v_cond <= q_total_1 -> q_v_cond < q_total_1': 'Both lines give the same value there.',
    'part_fuites: q_v_cond <= q_total_2 -> q_v_cond < q_total_2': 'Both lines give the same value there.',
    'part_fuites: q_v_cond <= q_total_3 -> q_v_cond < q_total_3': 'Both lines give the same value there.',
    'part_fuites: q_v_cond <= q_total_4 -> q_v_cond < q_total_4': 'Both lines give the same value there.',
    'part_fuites: q_v_cond <= q_total_5 -> q_v_cond < q_total_5': 'Both lines give the same value there.',
    'part_fuites: q_v_cond > q_total_6 -> q_v_cond >= q_total_6': 'Both lines give the same value there.',
    'q_rep_fuites: q_v_cond >= 0 -> q_v_cond > 0': 'Without flow all four are 0 either way.',
    'q_rep_dep: q_v_cond >= 0 -> q_v_cond > 0': 'Without flow all four are 0 either way.',
    'q_souf_fuites: q_v_cond >= 0 -> q_v_cond > 0': 'Without flow all four are 0 either way.',
    'q_souf_dep: q_v_cond >= 0 -> q_v_cond > 0': 'Without flow all four are 0 either way.',
    'v_cond_s_lim1: V_ventc > 0 -> V_ventc >= 0': 'Without wind the formula gives 0 too.',
    'dP_cowl(): v <= 0 -> v < 0': 'Both lines give the same value there.',
    'dP_cowl(): v > lim2 -> v >= lim2': 'Both lines give the same value there.',
    'dP_cowl(): v <= lim1 -> v < lim1': 'Both lines give the same value there.',
    'C_cowl(): v <= v_2 -> v < v_2': 'Both lines give the same value there.',
    'C_cowl(): v <= v_3 -> v < v_3': 'Both lines give the same value there.',
    'C_cowl(): v <= v_4 -> v < v_4': 'Both lines give the same value there.',
    'C_cowl(): v <= v_5 -> v < v_5': 'Both lines give the same value there.',
    'C_cowl(): v <= v_6 -> v < v_6': 'Both lines give the same value there.',
    'C_cowl(): v <= v_7 -> v < v_7': 'Both lines give the same value there.',
    'dP_vent(): q > q6 -> q >= q6': 'Both lines give the same value there.',
    'dP_vent(): q <= 0 -> q < 0': 'Both lines give the same value there.',
    'dP_vent(): q <= q1 -> q < q1': 'Both lines give the same value there.',
    'dP_vent(): q <= q2 -> q < q2': 'Both lines give the same value there.',
    'dP_vent(): q <= q3 -> q < q3': 'Both lines give the same value there.',
    'dP_vent(): q <= q4 -> q < q4': 'Both lines give the same value there.',
    'dP_vent(): q <= q5 -> q < q5': 'Both lines give the same value there.',
    'domain: theta_ext > -T_0 -> theta_ext >= -T_0': 'Refused either way: the density divides by the temperature in kelvins.',
    'domain: theta_i_fin > -T_0 -> theta_i_fin >= -T_0': 'Refused either way: the density divides by the temperature in kelvins.',
    'domain: we > -(M_w / M_a) -> we >= -(M_w / M_a)': 'Refused either way: the density divides by 0 there.',
    'domain: omega_i_fin > -(M_w / M_a) -> omega_i_fin >= -(M_w / M_a)': 'Refused either way: the density divides by 0 there.',
    'domain: Per_cond > 0 -> Per_cond >= 0': 'Refused either way: the diameter divides by it.',
    'domain: 0 < dP_1 -> 0 <= dP_1': 'Refused either way: q_low divides by it.',
}
