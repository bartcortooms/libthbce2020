from samples import pick


def draw(rng):
    n = rng.choice([1, 1, 2, 2, 3])
    regulation = rng.choice(['fixed', 'self-regulating'])
    low = rng.choice(['0', pick(rng, 0, 30)])
    high = str(round(float(low) + rng.uniform(5, 100), 1))
    inlets = rng.random() < 0.8
    buffer = rng.random() < 0.3
    fans = rng.choice(['none', 'extract', 'strong extract', 'supply', 'both', 'balanced'])
    theta_ext = pick(rng, -10, 35)
    height = pick(rng, 2, 25)
    modules = [pick(rng, 5, 200, 0) if inlets and rng.random() < 0.85 else '0' for _ in range(n)]
    supply = [pick(rng, 0, 0.08, 3) if fans in ('supply', 'both', 'balanced') else '0' for _ in range(n)]
    extract = ['-' + v if float(v) else '0' for v in reversed(supply)] if fans == 'balanced' else [
        pick(rng, -0.4, -0.1, 3) if fans == 'strong extract' else pick(rng, -0.08, 0, 3) if fans in ('extract', 'both') else '0' for _ in range(n)]

    def each(low, high, digits=1):
        return [pick(rng, low, high, digits) for _ in range(n)]

    sealed = regulation == 'fixed' and inlets and rng.random() < 0.25

    def coefficients(low, high):
        return ['0'] * n if sealed else [pick(rng, low, high) if rng.random() < 0.8 else '0' for _ in range(n)]
    return {
        'theta_ext': theta_ext, 'we': pick(rng, -0.002, 0.015, 4), 'V_ventc': rng.choice(['0', pick(rng, 0, 12), pick(rng, 0, 5)]),
        'z': rng.choice(['0', pick(rng, 0, 1200, 0)]), 'h_plancher': pick(rng, -3, 30), 'h_zone': height,
        'delta_permea_verticale': rng.choice(['0', '1']) if float(height) >= 3 else '0', 'regulation': regulation, 'dP_1': low, 'dP_2': high,
        'Cp_v': each(0.05, 0.8, 2), 'Cp_s': each(-0.7, -0.05, 2), 'Cp_t': each(-0.7, 0, 2),
        'C_def_facade': coefficients(5, 200), 'C_def_toit': coefficients(5, 100),
        'T_AN': each(-5, 30) if buffer else [theta_ext] * n,
        'M': modules, 'M_prime': [str(round(float(m) * (float(low) / float(high)) ** 0.5 + rng.uniform(0.2, 60), 1)) for m in modules],
        'r': [rng.choice(['0', '1', pick(rng, 0, 1, 2)]) for _ in range(n)],
        'q_m_spec_souffle': supply, 'q_m_spec_repris': extract,
        'theta_i_fin': each(14, 32), 'omega_i_fin': each(0.002, 0.015, 4),
    }


# A house of one group in winter, with extraction and fixed inlets.
HOUSE = {
    'theta_ext': '5', 'we': '0.004', 'V_ventc': '3', 'z': '100', 'h_plancher': '0', 'h_zone': '2.5',
    'delta_permea_verticale': '0', 'regulation': 'fixed', 'dP_1': '0', 'dP_2': '0',
    'Cp_v': ['0.25'], 'Cp_s': ['-0.5'], 'Cp_t': ['-0.6'], 'C_def_facade': ['25'], 'C_def_toit': ['20'], 'T_AN': ['5'],
    'M': ['120'], 'M_prime': ['0'], 'r': ['1'], 'q_m_spec_souffle': ['0'], 'q_m_spec_repris': ['-0.03'],
    'theta_i_fin': ['20'], 'omega_i_fin': ['0.006'],
}
REGULATING = {**HOUSE, 'regulation': 'self-regulating', 'dP_1': '5', 'dP_2': '30', 'M_prime': ['60']}
NO_INLET = {**HOUSE, 'M': ['0']}
BALANCED = {**HOUSE, 'q_m_spec_souffle': ['0.03']}
# Air is drawn out of the wet rooms and enters through the inlets of the others. The third group is the hall.
FLAT = {
    **HOUSE, 'z': '0', 'Cp_v': ['0.25'] * 3, 'Cp_s': ['-0.5'] * 3, 'Cp_t': ['-0.6'] * 3, 'C_def_facade': ['30', '10', '0'],
    'C_def_toit': ['0', '0', '5'], 'T_AN': ['5'] * 3, 'M': ['90', '0', '0'], 'M_prime': ['0'] * 3, 'r': ['1', '0', '0.5'],
    'q_m_spec_souffle': ['0'] * 3, 'q_m_spec_repris': ['0', '-0.03', '0'], 'theta_i_fin': ['20', '20', '20'], 'omega_i_fin': ['0.006'] * 3,
}
WARM_AND_COLD = {**FLAT, 'theta_i_fin': ['20', '21', '19']}
OFFICE = {**REGULATING, 'h_zone': '12', 'delta_permea_verticale': '1', 'h_plancher': '6'}
STILL = {**HOUSE, 'V_ventc': '0', 'q_m_spec_repris': ['0']}
SEALED = {**HOUSE, 'C_def_facade': ['0'], 'C_def_toit': ['0']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'house-with-extraction': HOUSE,
    'house-with-balanced-ventilation': BALANCED,
    'house-without-inlets': NO_INLET,
    'strong-extraction-draws-air-in-everywhere': {**HOUSE, 'q_m_spec_repris': ['-0.2']},
    'strong-supply-drives-air-out-everywhere': {**HOUSE, 'q_m_spec_repris': ['0'], 'q_m_spec_souffle': ['0.2']},
    'supply-against-closed-anti-backflow-devices': {**HOUSE, 'q_m_spec_repris': ['0'], 'q_m_spec_souffle': ['0.05'], 'r': ['0']},
    'half-open-anti-backflow-device': {**HOUSE, 'q_m_spec_repris': ['0'], 'q_m_spec_souffle': ['0.05'], 'r': ['0.5']},
    'no-wind-no-fan': STILL,
    'wind-without-difference-in-density': {**HOUSE, 'q_m_spec_repris': ['0'], 'theta_ext': '20', 'we': '0.006', 'T_AN': ['20']},
    'summer-heat': {**HOUSE, 'theta_ext': '32', 'T_AN': ['32'], 'theta_i_fin': ['26'], 'we': '0.012', 'omega_i_fin': ['0.011']},
    'inlets-through-a-buffer-space': {**HOUSE, 'T_AN': ['12']},
    'self-regulating-first-piece': REGULATING,
    'self-regulating-straight-piece': {**REGULATING, 'q_m_spec_repris': ['-0.06']},
    'self-regulating-above-the-second-threshold': {**REGULATING, 'q_m_spec_repris': ['-0.2']},
    'self-regulating-with-a-flat-piece': {**REGULATING, 'dP_2': '20', 'q_m_spec_repris': ['-0.06']},
    'tall-zone-with-vertical-transfer': OFFICE,
    'taller-than-fifteen-metres': {**OFFICE, 'h_zone': '40', 'Cp_v': ['0.45']},
    'taller-than-three-metres-without-vertical-transfer': {**HOUSE, 'h_zone': '6'},
    'floor-below-ground': {**HOUSE, 'z': '0', 'h_plancher': '-2.5'},
    'zone-of-height-zero': {**HOUSE, 'h_zone': '0'},
    'the-same-house-at-sea-level': {**HOUSE, 'z': '0'},
    'no-roof': {**HOUSE, 'C_def_toit': ['0']},
    'leaks-in-the-roof-only': {**HOUSE, 'C_def_facade': ['0']},
    'flat-with-a-hall': FLAT,
    'flat-with-groups-of-different-temperatures': WARM_AND_COLD,
    'the-same-flat-at-five-hundred-metres': {**WARM_AND_COLD, 'z': '500'},
    'each-group-keeps-its-own-anti-backflow-device': {
        **WARM_AND_COLD, 'M': ['60', '60', '60'], 'r': ['0', '0.5', '1'], 'q_m_spec_repris': ['0'] * 3, 'q_m_spec_souffle': ['0.02'] * 3},
    'air-drier-than-dry-after-the-altitude-correction': {**HOUSE, 'we': '-0.0005', 'omega_i_fin': ['-0.0001']},
    'no-leaks-and-extraction': SEALED,
    'no-leaks-and-extraction-against-closed-anti-backflow-devices': {**SEALED, 'r': ['0']},
    'no-leaks-and-supply': {**SEALED, 'q_m_spec_repris': ['0'], 'q_m_spec_souffle': ['0.02']},
    'no-leaks-and-no-fan': {**SEALED, 'q_m_spec_repris': ['0']},
    'no-leaks-in-a-flat-with-groups-of-different-temperatures': {**WARM_AND_COLD, 'C_def_facade': ['0'] * 3, 'C_def_toit': ['0'] * 3, 'M': ['90', '30', '0'], 'r': ['0', '0.5', '0']},
    'refused-no-leaks-and-no-inlets': {**SEALED, 'M': ['0']},
    'refused-no-leaks-and-supply-against-closed-anti-backflow-devices': {**SEALED, 'r': ['0'], 'q_m_spec_repris': ['0'], 'q_m_spec_souffle': ['0.02']},
    'refused-no-leaks-and-balanced-fans-with-closed-anti-backflow-devices': {**SEALED, 'r': ['0'], 'q_m_spec_souffle': ['0.03']},
    'refused-no-leaks-with-self-regulating-inlets': {**REGULATING, 'C_def_facade': ['0'], 'C_def_toit': ['0']},
    'refused-humidity-that-makes-the-density-infinite': {**HOUSE, 'we': '-0.7'},
    'refused-no-group': {k: [] if isinstance(v, list) else v for k, v in HOUSE.items()},
    'refused-extracted-air-as-a-positive-number': {**HOUSE, 'q_m_spec_repris': ['0.03']},
    'refused-supplied-air-as-a-negative-number': {**HOUSE, 'q_m_spec_souffle': ['-0.03']},
    'refused-negative-leakage': {**HOUSE, 'C_def_toit': ['-1']},
    'refused-negative-wind-speed': {**HOUSE, 'V_ventc': '-1'},
    'refused-indicator-between-zero-and-one': {**HOUSE, 'delta_permea_verticale': '0.5'},
    'refused-site-below-sea-level': {**HOUSE, 'z': '-1'},
    'refused-backflow-above-one': {**HOUSE, 'r': ['1.1']},
    'refused-falling-inlet-flow': {**REGULATING, 'M_prime': ['48']},
    'self-regulating-from-zero-pressure-to-a-closed-inlet': {**REGULATING, 'dP_1': '0', 'M_prime': ['0']},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: C_def_zone > 0 -> C_def_zone >= 0': 'A zone without leaks where a sum is exactly 0 is refused by P_low, P_high or `solvable` as well.',
    'domain: q_m_excess >= 0 -> q_m_excess > 0': 'A zone without leaks where a sum is exactly 0 is refused by P_low, P_high or `solvable` as well.',
    'domain: sum_over(group, opening(one_pascal, M)) > 0 -> sum_over(group, opening(one_pascal, M)) >= 0': 'A zone without leaks where a sum is exactly 0 is refused by P_low, P_high or `solvable` as well.',
    'domain: q_m_excess <= 0 -> q_m_excess < 0': 'A zone without leaks where a sum is exactly 0 is refused by P_low, P_high or `solvable` as well.',
    'domain: sum_over(group, r * opening(one_pascal, M)) > 0 -> sum_over(group, r * opening(one_pascal, M)) >= 0': 'A zone without leaks where a sum is exactly 0 is refused by P_low, P_high or `solvable` as well.',
    'P_low: q_m_excess >= 0 -> q_m_excess > 0': 'The added term is 0 here, and P_low is only where the search for the pressure starts.',
    'P_high: q_m_excess <= 0 -> q_m_excess < 0': 'The added term is 0 here, and P_high is only where the search for the pressure ends.',
    'rho_of(): dP <= 0 -> dP < 0': 'No pressure difference, no flow, whatever the density.',
    'inlet(): dP < 0 -> dP <= 0': 'No pressure difference, no flow.',
    'inlet(): dP <= p1 -> dP < p1': 'The two pieces meet here.',
    'inlet(): dP <= p2 -> dP < p2': 'The two pieces meet here.',
    'leak(): dP > 0 -> dP >= 0': 'No pressure difference, no flow.',
    'leak(): dP < 0 -> dP <= 0': 'No pressure difference, no flow.',
    'domain: theta_ext > -T_0 -> theta_ext >= -T_0': 'Refused either way: a density divides by the temperature in kelvins.',
    'domain: T_AN > -T_0 -> T_AN >= -T_0': 'Refused either way: a density divides by the temperature in kelvins.',
    'domain: theta_i_fin > -T_0 -> theta_i_fin >= -T_0': 'Refused either way: a density divides by the temperature in kelvins.',
    'domain: we > -(M_w / M_a) -> we >= -(M_w / M_a)': 'Refused either way: a density divides by 0.',
    'domain: omega_i_fin > -(M_w / M_a) -> omega_i_fin >= -(M_w / M_a)': 'Refused either way: a density divides by 0.',
    'P_ib solvable: sum_over(group, M) > 0 -> sum_over(group, M) >= 0': 'Refused either way: without leaks and inlets the balance divides by 0.',
    'domain: dP_1 < dP_2 -> dP_1 <= dP_2': 'Refused either way: the straight piece divides by dP_2 − dP_1.',
}
