from samples import pick

# A house in an hour in which the draught is enough.
NATURAL = {
    'type_vent': 'natural', 'Usage_number': '1', 'Hleg': '15', 'Dugd': '14', 'V_ventc': '3', 'theta_ext': '5', 'we': '0.004', 'V_lim_hyb': '2', 'theta_lim_hyb': '12',
    'q_v_cond': '90', 'q_rep_dep_nat': '-105', 'q_rep_fuites_nat': '-9', 'q_souf_dep_nat': '0', 'q_souf_fuites_nat': '0',
    'q_spec_rep_conv_pointe': '165', 'q_spec_rep_conv_base': '75', 'Cdep': '1.3', 'N_id': '1', 'K_res': '0.0000675', 'A_cond': '2.5', 'Ratfuitevc': '0.25', 'R_rep': '0.6', 'b': '0.9',
    'P_vent_pointe': '20', 'v_vent_reg': [], 'theta_ext_reg': [], 'P_vent': ['8'], 'k_regime': ['1'], 'l_regime': ['1'], 'rho_ext': '1.26', 'rho_int': '1.19', 'theta_i_fin': '20',
}
DOWN = {**NATURAL, 'q_v_cond': '-40', 'q_rep_dep_nat': '0', 'q_rep_fuites_nat': '0', 'q_souf_dep_nat': '47', 'q_souf_fuites_nat': '4'}
HYBRID = {**NATURAL, 'type_vent': 'hybrid'}
MILD = {**HYBRID, 'V_ventc': '1', 'theta_ext': '15'}


def table(rows, columns, first=5):
    """A table of powers in which every cell has another one."""
    cells = [(k, l) for k in range(1, rows + 1) for l in range(1, columns + 1)]
    return {'P_vent': [str(first + 10 * (k - 1) + 3 * (l - 1)) for k, l in cells], 'k_regime': [str(k) for k, _ in cells], 'l_regime': [str(l) for _, l in cells]}


STEPS = {**MILD, 'v_vent_reg': ['1.75', '1.5', '0.5'], 'theta_ext_reg': ['13', '18'], **table(4, 3)}


def draw(rng):
    limit, warm = round(rng.uniform(1, 5), 1), round(rng.uniform(5, 18), 1)
    winds = sorted({round(rng.uniform(0, limit - 0.1), 1) for _ in range(rng.choice([0, 1, 2, 3]))}, reverse=True)
    temperatures = sorted({round(rng.uniform(warm + 0.1, warm + 15), 1) for _ in range(rng.choice([0, 1, 2, 3]))})
    down = rng.random() < 0.25
    number = rng.choice([1, 1, 2, 5])
    flow = 0 if rng.random() < 0.05 else round(rng.uniform(5, 200), 1)
    leaks = round(number * flow * rng.choice([0, rng.uniform(0, 0.4)]), 1)
    vents = round((number * flow - leaks) * rng.choice([1, 1.15, 1.3]), 1)
    out = {'q_v_cond': str(flow), 'q_rep_dep_nat': str(-vents), 'q_rep_fuites_nat': str(-leaks), 'q_souf_dep_nat': '0', 'q_souf_fuites_nat': '0'}
    back = {'q_v_cond': str(-flow), 'q_rep_dep_nat': '0', 'q_rep_fuites_nat': '0', 'q_souf_dep_nat': str(vents), 'q_souf_fuites_nat': str(leaks)}
    return {
        'type_vent': rng.choice(['natural', 'hybrid', 'hybrid', 'hybrid']), 'Usage_number': rng.choice(['1', '2']), 'Hleg': str(rng.choice([rng.randint(1, 24), 12, 19])), 'Dugd': rng.choice(['0', '14', '28', '14', pick(rng, 0, 168)]),
        'V_ventc': rng.choice(['0', pick(rng, 0, 3), pick(rng, 0, 10)]), 'theta_ext': pick(rng, -5, 35), 'we': pick(rng, 0, 0.015, 4), 'V_lim_hyb': str(limit), 'theta_lim_hyb': str(warm),
        **(back if down else out), 'q_spec_rep_conv_pointe': pick(rng, 0, 300, 0), 'q_spec_rep_conv_base': pick(rng, 0, 150, 0), 'Cdep': rng.choice(['1', '1.15', '1.3', pick(rng, 0, 1.5, 2)]),
        'N_id': str(number), 'K_res': rng.choice(['0', '0.0000675', '0.000027']), 'A_cond': rng.choice(['0', pick(rng, 0.5, 15), pick(rng, 0.5, 15)]), 'Ratfuitevc': rng.choice(['0', '1', '0.25', '0.5', pick(rng, 0, 1, 2)]),
        'R_rep': rng.choice(['0', pick(rng, 0, 2, 2)]), 'b': rng.choice(['0', '1', '0.9', pick(rng, 0, 1, 2)]), 'P_vent_pointe': pick(rng, 0, 60),
        'v_vent_reg': [str(v) for v in winds], 'theta_ext_reg': [str(t) for t in temperatures], **table(len(winds) + 1, len(temperatures) + 1, rng.randint(0, 30)),
        'rho_ext': pick(rng, 1.14, 1.35, 3), 'rho_int': pick(rng, 1.15, 1.23, 3), 'theta_i_fin': pick(rng, 14, 32),
    }


# Cases chosen for a reason. The name says which.
NAMED = {
    'natural': NATURAL,
    'natural-air-comes-down': DOWN,
    'natural-at-cooking-time-in-mild-air': {**NATURAL, 'Hleg': '12', 'V_ventc': '1', 'theta_ext': '15'},
    'hybrid-draught-is-enough': HYBRID,
    'hybrid-air-comes-down': {**DOWN, 'type_vent': 'hybrid'},
    'hybrid-weak-wind-and-mild-air': MILD,
    'hybrid-weak-wind-but-cold': {**MILD, 'theta_ext': '3'},
    'hybrid-mild-but-windy': {**MILD, 'V_ventc': '4'},
    'hybrid-wind-at-the-limit': {**MILD, 'V_ventc': '2'},
    'hybrid-temperature-at-the-limit': {**MILD, 'theta_ext': '12'},
    'fan-stops-air-that-comes-down': {**DOWN, 'type_vent': 'hybrid', 'V_ventc': '0', 'theta_ext': '28'},
    'house-hour-that-ends-at-11': {**HYBRID, 'Hleg': '11'},
    'house-hour-that-ends-at-12': {**HYBRID, 'Hleg': '12'},
    'house-hour-that-ends-at-13': {**HYBRID, 'Hleg': '13'},
    'house-hour-that-ends-at-18': {**HYBRID, 'Hleg': '18'},
    'house-hour-that-ends-at-19': {**HYBRID, 'Hleg': '19'},
    'house-hour-that-ends-at-20': {**HYBRID, 'Hleg': '20'},
    'flats-hour-that-ends-at-11': {**HYBRID, 'Usage_number': '2', 'Dugd': '28', 'Hleg': '11'},
    'flats-hour-that-ends-at-13': {**HYBRID, 'Usage_number': '2', 'Dugd': '28', 'Hleg': '13'},
    'flats-hour-that-ends-at-14': {**HYBRID, 'Usage_number': '2', 'Dugd': '28', 'Hleg': '14'},
    'flats-hour-that-ends-at-18': {**HYBRID, 'Usage_number': '2', 'Dugd': '28', 'Hleg': '18'},
    'flats-hour-that-ends-at-20': {**HYBRID, 'Usage_number': '2', 'Dugd': '28', 'Hleg': '20'},
    'flats-hour-that-ends-at-21': {**HYBRID, 'Usage_number': '2', 'Dugd': '28', 'Hleg': '21'},
    'no-high-flow': {**HYBRID, 'Dugd': '0', 'Hleg': '12'},
    'high-flow-all-week': {**MILD, 'Dugd': '168'},
    'midnight': {**MILD, 'Hleg': '24'},
    'midnight-as-0': {**MILD, 'Hleg': '0'},
    'first-row-above-the-first-threshold': {**STEPS, 'V_ventc': '1.875'},
    'first-row-below-the-first-threshold': {**STEPS, 'V_ventc': '1.625'},
    'at-the-second-threshold': {**STEPS, 'V_ventc': '1.5'},
    'second-row': STEPS,
    'at-the-last-threshold': {**STEPS, 'V_ventc': '0.5'},
    'last-row': {**STEPS, 'V_ventc': '0.25'},
    'first-column-below-the-first-threshold': {**STEPS, 'theta_ext': '12.5'},
    'at-the-last-temperature': {**STEPS, 'theta_ext': '18'},
    'last-column': {**STEPS, 'theta_ext': '25'},
    'last-row-and-column': {**STEPS, 'V_ventc': '0', 'theta_ext': '30'},
    'steps-at-cooking-time': {**STEPS, 'Hleg': '12'},
    'threshold-of-no-wind': {**STEPS, 'v_vent_reg': ['1', '0'], 'V_ventc': '0'},
    'still-air-in-the-duct': {**NATURAL, 'q_v_cond': '0', 'q_rep_dep_nat': '0', 'q_rep_fuites_nat': '0'},
    'still-air-in-a-duct-indoors': {**NATURAL, 'q_v_cond': '0', 'q_rep_dep_nat': '0', 'q_rep_fuites_nat': '0', 'Ratfuitevc': '1'},
    'fan-in-a-duct-without-draught': {**MILD, 'q_v_cond': '0', 'q_rep_dep_nat': '0', 'q_rep_fuites_nat': '0'},
    'fan-without-flow': {**MILD, 'q_spec_rep_conv_pointe': '0', 'q_spec_rep_conv_base': '0', 'K_res': '0'},
    'four-ducts': {**MILD, 'N_id': '4', 'Usage_number': '2', 'Dugd': '28', 'A_cond': '8'},
    'duct-indoors': {**MILD, 'Ratfuitevc': '1'},
    'duct-outdoors': {**NATURAL, 'Ratfuitevc': '0', 'b': '1', 'R_rep': '0'},
    'surroundings-as-warm-as-the-group': {**NATURAL, 'b': '0'},
    'no-duct': {**MILD, 'A_cond': '0'},
    'excess-0': {**MILD, 'Cdep': '0'},
    'excess-at-its-limit': {**MILD, 'Cdep': '1.5'},
    'fan-without-power': {**MILD, 'P_vent': ['0'], 'P_vent_pointe': '0'},
    'natural-without-a-table-of-powers': {**NATURAL, 'P_vent': [], 'k_regime': [], 'l_regime': []},
    'natural-with-meaningless-steps': {**NATURAL, 'v_vent_reg': ['-1', '9'], 'theta_ext_reg': ['-50']},
    'never-in-any-wind': {**MILD, 'V_lim_hyb': '0', 'V_ventc': '0'},
    'refused-hour-25': {**HYBRID, 'Hleg': '25'},
    'refused-hour-below-0': {**HYBRID, 'Hleg': '-1'},
    'refused-negative-hours': {**HYBRID, 'Dugd': '-1'},
    'refused-more-than-a-week': {**HYBRID, 'Dugd': '169'},
    'refused-negative-wind': {**HYBRID, 'V_ventc': '-1'},
    'refused-negative-limit': {**HYBRID, 'V_lim_hyb': '-1'},
    'refused-extraction-above-0': {**HYBRID, 'q_rep_dep_nat': '1'},
    'refused-leaks-above-0': {**HYBRID, 'q_rep_fuites_nat': '1'},
    'refused-supply-below-0': {**HYBRID, 'q_souf_dep_nat': '-1'},
    'refused-supply-leaks-below-0': {**HYBRID, 'q_souf_fuites_nat': '-1'},
    'refused-negative-high-flow': {**HYBRID, 'q_spec_rep_conv_pointe': '-1'},
    'refused-negative-normal-flow': {**HYBRID, 'q_spec_rep_conv_base': '-1'},
    'refused-negative-excess': {**HYBRID, 'Cdep': '-0.1'},
    'refused-too-much-excess': {**HYBRID, 'Cdep': '1.51'},
    'refused-no-ducts': {**HYBRID, 'N_id': '0'},
    'refused-negative-leak': {**HYBRID, 'K_res': '-0.00001'},
    'refused-negative-duct-area': {**HYBRID, 'A_cond': '-1'},
    'refused-negative-resistance': {**HYBRID, 'R_rep': '-0.01'},
    'refused-share-below-0': {**HYBRID, 'Ratfuitevc': '-0.1'},
    'refused-share-above-1': {**HYBRID, 'Ratfuitevc': '1.1'},
    'refused-b-below-0': {**HYBRID, 'b': '-0.1'},
    'refused-b-above-1': {**HYBRID, 'b': '1.1'},
    'refused-negative-high-power': {**HYBRID, 'P_vent_pointe': '-1'},
    'refused-negative-power': {**HYBRID, 'P_vent': ['-1']},
    'refused-threshold-at-the-limit': {**STEPS, 'v_vent_reg': ['2', '1.5', '0.5']},
    'refused-negative-threshold': {**STEPS, 'v_vent_reg': ['1', '-1']},
    'refused-temperature-at-the-limit': {**STEPS, 'theta_ext_reg': ['12', '18']},
    'refused-no-power': {**HYBRID, 'P_vent': [], 'k_regime': [], 'l_regime': []},
    'refused-power-missing': {**STEPS, 'V_ventc': '0', **table(2, 2)},
    'refused-two-powers-for-one-cell': {**HYBRID, 'P_vent': ['8', '9'], 'k_regime': ['1', '1'], 'l_regime': ['1', '1']},
    'refused-no-density-outdoors': {**HYBRID, 'rho_ext': '0'},
    'refused-no-density-indoors': {**HYBRID, 'rho_int': '0'},
}

AT_THE_LIMIT = {}
