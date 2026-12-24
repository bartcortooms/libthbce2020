from samples import pick

GROUP = {'q_spec_repris': '-125', 'q_repris_cond': '-140', 'q_spec_souffle': '120', 'q_souffle_cond': '136', 'A_cond_rep': '5', 'A_cond_souffle': '6', 'Ratfuitevc_rep': '0.25', 'Ratfuitevc_souffle': '0.4',
         'R_rep': '0.6', 'R_sou': '1.2', 'theta_i_fin': '20.5', 'omega_i_fin': '0.007', 'rho_air_souffle_1': '1.21'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    given = {'Dugd': ['14'], 'Pvent_base_rep': '18', 'Pvent_pointe_rep': '35', 'Pvent_base_sou': '21', 'Pvent_pointe_sou': '42', 'i_rafnoc_active': '0', 'P_vent_rafnoc_rep': '0', 'P_vent_rafnoc_souf': '0', 'epsilon_saisi': '0.85', 'statut_echangeur': 'certified', 'P_ech': '0',
             'theta_s_ech_rep_LIM': '5', 'isbypass': '1', 'theta_ext_bypass_hiver': '14', 'theta_ext_bypass_ete': '12', 'theta_int_bypass_hiver': '24', 'theta_int_bypass_ete': '22', 'Aut_ch': '1',
             'b_et': '0.9', 'theta_ext': '7', 'we': '0.005',
             **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: value if isinstance(value, list) else str(value) for name, value in changed.items()}}


def draw(rng):
    groups = []
    for index in range(rng.choice([1, 1, 1, 2, 3])):
        # The first group always has air both ways, so that the unit has some.
        out, supply = (0 if index and rng.random() < 0.3 else rng.randint(20, 250) for _ in range(2))
        out_leak, supply_leak = (0 if flow == 0 or rng.random() < 0.15 else rng.randint(1, 50) for flow in (out, supply))
        warm = rng.random() < 0.1
        groups.append({'q_spec_repris': -out, 'q_repris_cond': -out - out_leak, 'q_spec_souffle': supply, 'q_souffle_cond': supply + supply_leak,
                       'A_cond_rep': pick(rng, 0, 15), 'A_cond_souffle': pick(rng, 0, 15), 'Ratfuitevc_rep': rng.choice(['0', '0.25', '1', pick(rng, 0, 1, 2)]), 'Ratfuitevc_souffle': rng.choice(['0', '0.25', '1', pick(rng, 0, 1, 2)]),
                       'R_rep': rng.choice(['0', pick(rng, 0, 2, 2)]), 'R_sou': rng.choice(['0', pick(rng, 0, 2, 2)]), 'theta_i_fin': '20' if warm else pick(rng, 15, 32),
                       'omega_i_fin': '0' if warm else pick(rng, 0, 0.02, 4), 'rho_air_souffle_1': pick(rng, 1.1, 1.3, 2)})
    return unit(*groups, Dugd=[rng.choice(['0', '7', '14', '28', '168', pick(rng, 0, 168)]) for _ in range(rng.choice([1, 2, 3]))],
                Pvent_base_rep=pick(rng, 0, 60), Pvent_pointe_rep=pick(rng, 0, 90), Pvent_base_sou=pick(rng, 0, 60), Pvent_pointe_sou=pick(rng, 0, 90), i_rafnoc_active=rng.choice(['0', '0', '1']), P_vent_rafnoc_rep=pick(rng, 0, 200), P_vent_rafnoc_souf=pick(rng, 0, 200),
                epsilon_saisi=rng.choice(['0', '0.5', pick(rng, 0.3, 1, 2), pick(rng, 0.3, 1, 2)]),
                statut_echangeur=rng.choice(['declared', 'justified', 'certified']), P_ech=rng.choice(['0', pick(rng, 1, 20)]), theta_s_ech_rep_LIM=rng.choice(['5', '0', '-5', pick(rng, -10, 10)]),
                isbypass=rng.choice(['0', '1', '1']), theta_ext_bypass_hiver=pick(rng, 5, 18), theta_ext_bypass_ete=pick(rng, 5, 18), theta_int_bypass_hiver=pick(rng, 18, 26), theta_int_bypass_ete=pick(rng, 18, 26),
                Aut_ch=rng.choice(['0', '1']), b_et=rng.choice(['0', '1', pick(rng, 0, 1, 2), pick(rng, -1, 2, 2)]), theta_ext=rng.choice([pick(rng, -15, 38), pick(rng, 8, 24)]), we=pick(rng, 0, 0.016, 4))


KITCHEN = {'q_spec_souffle': '0', 'q_souffle_cond': '0', 'A_cond_souffle': '0', 'theta_i_fin': '22', 'omega_i_fin': '0.011'}
BEDROOMS = {'q_spec_repris': '0', 'q_repris_cond': '0', 'A_cond_rep': '0', 'theta_i_fin': '18', 'omega_i_fin': '0.008'}
SMALL = {'q_spec_repris': '-45', 'q_repris_cond': '-60', 'q_spec_souffle': '70', 'q_souffle_cond': '71', 'A_cond_rep': '9', 'Ratfuitevc_rep': '0.5', 'R_sou': '0', 'theta_i_fin': '25', 'omega_i_fin': '0.009', 'rho_air_souffle_1': '1.18'}
NO_DUCTS = {'A_cond_rep': '0', 'A_cond_souffle': '0', 'q_repris_cond': '-125', 'q_souffle_cond': '120'}
NO_FANS = {'Pvent_base_rep': '0', 'Pvent_pointe_rep': '0', 'Pvent_base_sou': '0', 'Pvent_pointe_sou': '0'}
MILD = {'theta_ext': '15', 'we': '0.008', 'Aut_ch': '0'}
WARM = {'theta_i_fin': '25'}
FAST = {'theta_i_fin': '26', 'q_spec_repris': '-300', 'q_repris_cond': '-315', 'q_spec_souffle': '280', 'q_souffle_cond': '296'}
FASTER = {'i_rafnoc_active': '1', 'P_vent_rafnoc_rep': '95', 'P_vent_rafnoc_souf': '110', 'theta_ext': '17', 'we': '0.009', 'Aut_ch': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-day': unit({}),
    'justified-efficiency': unit({}, statut_echangeur='justified'),
    'declared-efficiency': unit({}, statut_echangeur='declared'),
    'declared-efficiency-below-the-ceiling': unit({}, statut_echangeur='declared', epsilon_saisi='0.55'),
    'no-exchanger': unit({}, epsilon_saisi='0', theta_ext='-8'),
    'perfect-exchanger': unit({}, epsilon_saisi='1'),
    'frost-stops-the-exchanger': unit({}, theta_ext='-3', we='0.002'),
    'frost-with-a-rotary-exchanger': unit({}, theta_ext='-6', we='0.002', theta_s_ech_rep_LIM='-5', P_ech='12', epsilon_saisi='0.99'),
    'frost-outside-the-heating-season': unit({}, theta_ext='1', Aut_ch='0'),
    'cold-but-above-the-limit-for-frost': unit({}, theta_ext='-3', we='0.002', theta_s_ech_rep_LIM='-1'),
    'rotary-exchanger': unit({}, P_ech='12'),
    'bypass-in-summer': unit(WARM, P_ech='12', **MILD),
    'bypass-in-the-heating-season': unit(WARM, theta_ext='15', we='0.008', P_ech='12'),
    'heating-season-too-cool-for-the-bypass': unit({'theta_i_fin': '23'}, theta_ext='15', we='0.008'),
    'same-hour-outside-the-heating-season': unit({'theta_i_fin': '23'}, **MILD),
    'outdoor-air-too-cold-for-the-bypass': unit(WARM, theta_ext='13', we='0.008'),
    'same-outdoor-air-outside-the-heating-season': unit(WARM, theta_ext='13', we='0.008', Aut_ch='0'),
    'no-bypass-in-summer': unit(WARM, isbypass='0', **MILD),
    'hotter-outside': unit(WARM, theta_ext='34', we='0.012', Aut_ch='0'),
    'outdoors-at-the-limit-of-the-bypass': unit(WARM, theta_ext='12', we='0.008', Aut_ch='0'),
    'extra-flow': unit(FAST, **FASTER),
    'extra-flow-with-a-rotary-exchanger': unit(FAST, P_ech='12', **FASTER),
    'extra-flow-without-a-bypass': unit(FAST, isbypass='0', P_ech='12', **FASTER),
    'extra-flow-at-rest': unit(WARM, **{**FASTER, 'i_rafnoc_active': '0', 'theta_ext': '10'}),
    'extra-flow-in-the-heating-season-and-frost': unit(FAST, **{**FASTER, 'theta_ext': '-3', 'we': '0.002', 'Aut_ch': '1'}),
    'extra-flow-with-hot-air': unit(FAST, **{**FASTER, 'theta_ext': '34'}),
    'extra-flow-in-two-groups': unit(FAST, SMALL, **FASTER),
    'extra-flow-blown-in-only': unit({**FAST, 'q_spec_repris': '-5', 'q_repris_cond': '-20'}, **{**FASTER, 'P_vent_rafnoc_rep': '0'}),
    'extra-flow-drawn-out-only': unit({**FAST, 'q_spec_souffle': '4', 'q_souffle_cond': '10'}, **{**FASTER, 'P_vent_rafnoc_souf': '0'}),
    'refused-half-a-status': unit({}, i_rafnoc_active='0.5'),
    'refused-negative-extra-power': unit({}, P_vent_rafnoc_rep='-1'),
    'refused-negative-extra-supply-power': unit({}, P_vent_rafnoc_souf='-1'),
    'two-groups': unit({}, SMALL),
    'two-groups-and-the-bypass': unit({'theta_i_fin': '21'}, SMALL, theta_int_bypass_ete='21.5', **MILD),
    'kitchen-and-bedrooms-in-two-groups': unit(KITCHEN, BEDROOMS),
    'more-stale-air-than-fresh-air': unit({'q_spec_souffle': '60', 'q_souffle_cond': '65'}),
    'more-fresh-air-than-stale-air': unit({'q_spec_repris': '-60', 'q_repris_cond': '-65'}),
    'ducts-in-the-rooms': unit({'Ratfuitevc_rep': '1', 'Ratfuitevc_souffle': '1', 'q_repris_cond': '-125', 'q_souffle_cond': '120'}),
    'ducts-outdoors': unit({'Ratfuitevc_rep': '0', 'Ratfuitevc_souffle': '0', 'R_rep': '0', 'R_sou': '0'}, b_et='1'),
    'ducts-as-warm-as-the-rooms': unit({}, b_et='0'),
    'no-ducts-and-no-fans': unit(NO_DUCTS, **NO_FANS),
    'fans-at-the-high-flow-all-week': unit({}, Dugd=['14', '168']),
    'outlets-with-different-hours': unit({}, Dugd=['7', '28', '14']),
    'constant-flow': unit({}, Dugd=['0']),
    'dry-rooms-at-20-degrees': unit({'theta_i_fin': '20', 'omega_i_fin': '0'}),
    'outdoor-humidity-just-below-0': unit({}, we='-0.0001', theta_ext='4'),
    'almost-no-fresh-air': unit({'q_spec_souffle': '0.001', 'q_souffle_cond': '0.002'}, isbypass='0'),
    'refused-no-stale-air': unit(BEDROOMS),
    'refused-no-fresh-air': unit(KITCHEN),
    'refused-extraction-with-the-wrong-sign': unit({'q_spec_repris': '5'}),
    'refused-fan-draws-less-than-the-rooms-give': unit({'q_repris_cond': '-100'}),
    'refused-supply-with-the-wrong-sign': unit({'q_spec_souffle': '-5'}),
    'refused-fan-blows-less-than-the-rooms-get': unit({'q_souffle_cond': '100'}),
    **{f'refused-negative-{name}': unit({name: '-0.01'}) for name in ('A_cond_rep', 'A_cond_souffle', 'R_rep', 'R_sou', 'Ratfuitevc_rep', 'Ratfuitevc_souffle')},
    **{f'refused-{name}-above-1': unit({name: '1.1'}) for name in ('Ratfuitevc_rep', 'Ratfuitevc_souffle')},
    'refused-no-outlets': unit({}, Dugd=[]),
    'refused-negative-hours': unit({}, Dugd=['14', '-1']),
    'refused-more-than-a-week': unit({}, Dugd=['169']),
    **{f'refused-negative-{name}': unit({}, **{name: '-1'}) for name in ('Pvent_base_rep', 'Pvent_pointe_rep', 'Pvent_base_sou', 'Pvent_pointe_sou', 'P_ech')},
    'refused-negative-efficiency': unit({}, epsilon_saisi='-0.1'),
    'refused-efficiency-above-1': unit({}, epsilon_saisi='1.1'),
    'refused-limit-below-the-table': unit({}, theta_s_ech_rep_LIM='-10.5'),
    'refused-limit-above-the-table': unit({}, theta_s_ech_rep_LIM='10.5'),
    'refused-half-a-season': unit({}, Aut_ch='0.5'),
    'buffer-space-cooled-below-outdoors': unit({}, b_et='1.4'),
    'buffer-space-warmed-by-the-sun': unit({}, b_et='-0.3'),
    'refused-ducts-below-absolute-zero': unit({}, b_et='30'),
    'refused-outdoors-below-absolute-zero': unit({}, theta_ext='-274', epsilon_saisi='1'),
    'refused-outdoors-at-absolute-zero': unit({}, theta_ext='-273'),
    'refused-rooms-below-absolute-zero': unit({'theta_i_fin': '-274'}),
    'refused-impossible-humidity-indoors': unit({'omega_i_fin': '-0.7'}),
    'refused-impossible-humidity-outdoors': unit({}, we='-0.7'),
    'refused-air-without-density': unit({'rho_air_souffle_1': '0'}, SMALL),
    'limit-at-the-bottom-of-the-table': unit({}, theta_s_ech_rep_LIM='-10'),
    'limit-at-the-top-of-the-table': unit({}, theta_s_ech_rep_LIM='10'),
}

STEP = 'A step. The temperature on one side is a quotient, so rounding decides at the limit itself, and a test there would not be fair.'
AT_THE_LIMIT = {
    'delta_bypass: theta_i_bypass > (theta_int_bypass_hiver if Aut_ch == 1 else theta_int_bypass_ete) -> theta_i_bypass >= (theta_int_bypass_hiver if Aut_ch == 1 else theta_int_bypass_ete)': STEP,
    'epsilon: theta_an < theta_e_ech_min -> theta_an <= theta_e_ech_min': STEP,
    'delta_bypass: theta_an < theta_i_bypass -> theta_an <= theta_i_bypass': STEP,
    'domain: sum_over(group, q_repris_cond) < 0 -> sum_over(group, q_repris_cond) <= 0': 'Refused either way: Eq. 472 divides by the flow.',
    'domain: sum_over(group, q_souffle_cond) > 0 -> sum_over(group, q_souffle_cond) >= 0': 'Refused either way: Eq. 570 divides by the flow.',
    'domain: count(terminal) > 0 -> count(terminal) >= 0': 'Refused either way: there is no largest of nothing.',
    'domain: theta_lnc > -T_0 -> theta_lnc >= -T_0': 'The temperature is a sum of two products, so rounding decides at the limit itself, and a test there would not be fair.',
    'domain: theta_i_fin > -T_0 -> theta_i_fin >= -T_0': 'Refused either way: the density divides by the temperature in kelvins.',
    'domain: omega_i_fin > -(M_w / M_a) -> omega_i_fin >= -(M_w / M_a)': 'Refused either way: the density divides by 0.',
    'domain: we > -(M_w / M_a) -> we >= -(M_w / M_a)': 'Refused either way: the density divides by 0.',
}
