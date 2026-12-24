from samples import pick

GROUP = {'Q_sys_ch': '900', 'Q_sys_fr': '0', 'theta_i_mean': '20', 'q_dep_rep': '-120', 'q_dep_sou': '118', 'q_fuites_rep': '-14', 'q_fuites_sou': '12', 'A_cond_rep': '5', 'A_cond_souffle': '6', 'Ratfuitevc_rep': '0.25',
         'Ratfuitevc_souffle': '0.4', 'R_rep': '0.6', 'R_sou': '1.2', 'T_air_souffle': '3.6', 'q_m_spec_souffle': '0.041', 'W_aux_v_gr': '40'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group. An invented unit, not a product."""
    given = {'Idfonction': 'heating', 'Aut_ch': '1', 'Aut_fr': '0', 'theta_ext': '3', 'b_et': '0.9', 'q_rep_modeCH_dep': '180', 'q_sou_modeCH_dep': '175', 'q_rep_modeFR_dep': '0', 'q_sou_modeFR_dep': '0',
             'Pvent_rep_modeCH': '38', 'Pvent_sou_modeCH': '44', 'Pvent_rep_modeFR': '0', 'Pvent_sou_modeFR': '0', 'epsilon_modeCH_saisi': '0', 'epsilon_modeFR_saisi': '0', 'statut_echangeur_CH': 'certified', 'statut_echangeur_FR': 'certified',
             'delta_bypass': '0', 'theta_souf2': '3.9', 'T_air_extrait': '18.6', 'q_m_air_extrait': '0.045', 'W_vent': '40',
             'Q_req_tot_ar_ch_1': '1000', 'Q_fou_ch_1': '1000', 'Q_req_tot_ar_fr_1': '0', 'Q_fou_fr_1': '0', 'rho_air_souffle_recalcule_1': '1.27',
             **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: value if isinstance(value, list) else str(value) for name, value in changed.items()}}


COOLS = {'Idfonction': 'heating-and-cooling', 'q_rep_modeFR_dep': '200', 'q_sou_modeFR_dep': '210', 'Pvent_rep_modeFR': '46', 'Pvent_sou_modeFR': '52'}
SUMMER = {**COOLS, 'Aut_ch': '0', 'Aut_fr': '1', 'theta_ext': '29', 'theta_souf2': '29.9', 'T_air_extrait': '27.1', 'rho_air_souffle_recalcule_1': '1.16', 'epsilon_modeFR_saisi': '0.6', 'delta_bypass': '0'}
WARM = {'Q_sys_ch': '0', 'Q_sys_fr': '-800', 'theta_i_mean': '26', 'T_air_souffle': '29.7'}
COOL_NIGHT = {'Q_sys_ch': '0', 'Q_sys_fr': '-60', 'theta_i_mean': '26', 'T_air_souffle': '18.4'}
EXCHANGER = {'epsilon_modeCH_saisi': '0.8', 'theta_souf2': '16.5', 'T_air_extrait': '7.2', 'rho_air_souffle_recalcule_1': '1.21'}
RECOVERED = {'T_air_souffle': '16.3', 'Q_sys_ch': '450'}
MORE = {'q_rep_modeCH_dep': '240', 'q_sou_modeCH_dep': '250'}
KITCHEN = {'q_dep_sou': '0', 'q_fuites_sou': '0', 'A_cond_souffle': '0', 'q_m_spec_souffle': '0', 'theta_i_mean': '21', 'Q_sys_ch': '0', 'W_aux_v_gr': '0'}
BEDROOMS = {'q_dep_rep': '0', 'q_fuites_rep': '0', 'A_cond_rep': '0', 'theta_i_mean': '18', 'Q_sys_ch': '300'}
SMALL = {'q_dep_rep': '-45', 'q_dep_sou': '60', 'q_fuites_rep': '-6', 'q_fuites_sou': '3', 'A_cond_rep': '9', 'Ratfuitevc_rep': '0.5', 'R_sou': '0', 'theta_i_mean': '17.5', 'Q_sys_ch': '150', 'T_air_souffle': '3.8', 'q_m_spec_souffle': '0.02', 'W_aux_v_gr': '16'}


def draw(rng):
    groups = []
    warm = rng.random() < 0.4
    for index in range(rng.choice([1, 1, 1, 2, 3])):
        out, supply = (0 if index and rng.random() < 0.3 else rng.randint(20, 200) for _ in range(2))
        out_leak, supply_leak = (0 if flow == 0 or rng.random() < 0.15 else rng.randint(1, 30) for flow in (out, supply))
        groups.append({'Q_sys_ch': '0' if warm and rng.random() < 0.8 or rng.random() < 0.2 else rng.randint(10, 3000), 'Q_sys_fr': '0' if not warm or rng.random() < 0.3 else -rng.randint(10, 2500),
                       'theta_i_mean': pick(rng, 22, 30) if warm else rng.choice(['20', pick(rng, 15, 23)]), 'q_dep_rep': -out, 'q_dep_sou': supply, 'q_fuites_rep': -out_leak, 'q_fuites_sou': supply_leak,
                       'A_cond_rep': pick(rng, 0, 15), 'A_cond_souffle': pick(rng, 0, 15), 'Ratfuitevc_rep': rng.choice(['0', '0.25', '1', pick(rng, 0, 1, 2)]), 'Ratfuitevc_souffle': rng.choice(['0', '0.25', '1', pick(rng, 0, 1, 2)]),
                       'R_rep': rng.choice(['0', pick(rng, 0, 2, 2)]), 'R_sou': rng.choice(['0', pick(rng, 0, 2, 2)]), 'T_air_souffle': pick(rng, 14, 33) if warm else pick(rng, -8, 19),
                       'q_m_spec_souffle': '0' if supply == 0 else pick(rng, 0.005, 0.07, 3), 'W_aux_v_gr': pick(rng, 0, 60)})
    out, supply = sum(-g['q_dep_rep'] for g in groups), sum(g['q_dep_sou'] for g in groups)
    flows = {name: str(flow + rng.choice([0, 0, rng.randint(1, 200)])) for name, flow in (('q_rep_modeCH_dep', out), ('q_sou_modeCH_dep', supply), ('q_rep_modeFR_dep', out), ('q_sou_modeFR_dep', supply))}
    asked, cold = rng.choice([0, rng.randint(100, 3000)]), rng.choice([0, rng.randint(100, 3000)])
    share = [1, 1, 1, round(rng.uniform(0, 1), 1)]
    return unit(*groups, **flows, Idfonction=rng.choice(['heating', 'heating-and-cooling', 'heating-and-cooling']), Aut_ch=rng.choice(['0', '1', '1', '1']), Aut_fr=rng.choice(['0', '1']), theta_ext=pick(rng, 14, 35) if warm else pick(rng, -15, 16),
                b_et=rng.choice(['0', '1', pick(rng, 0, 1, 2)]), **{name: pick(rng, 0, 90) for name in ('Pvent_rep_modeCH', 'Pvent_sou_modeCH', 'Pvent_rep_modeFR', 'Pvent_sou_modeFR')},
                **{name: rng.choice(['0', pick(rng, 0.3, 1, 2), pick(rng, 0.3, 1, 2)]) for name in ('epsilon_modeCH_saisi', 'epsilon_modeFR_saisi')}, **{name: rng.choice(['declared', 'justified', 'certified']) for name in ('statut_echangeur_CH', 'statut_echangeur_FR')},
                delta_bypass=rng.choice(['0', '0', '0', '1']), theta_souf2=pick(rng, 14, 35) if warm else pick(rng, -8, 19), T_air_extrait=pick(rng, 3, 30), q_m_air_extrait=pick(rng, 0.01, 0.1, 3), W_vent=pick(rng, 5, 90),
                Q_req_tot_ar_ch_1=asked, Q_fou_ch_1=round(asked * rng.choice(share), 1), Q_req_tot_ar_fr_1=cold, Q_fou_fr_1=round(cold * rng.choice(share), 1), rho_air_souffle_recalcule_1=pick(rng, 1.15, 1.32, 2))


# Cases chosen for a reason. The name says which.
NAMED = {
    'heating-with-more-air': unit({}),
    'heating-at-the-flow-for-ventilation': unit({}, q_rep_modeCH_dep='120', q_sou_modeCH_dep='118', Pvent_rep_modeCH='18', Pvent_sou_modeCH='22'),
    'heating-behind-an-exchanger': unit(RECOVERED, **EXCHANGER),
    'heating-behind-a-justified-exchanger': unit(RECOVERED, **EXCHANGER, statut_echangeur_CH='justified'),
    'heating-behind-a-declared-exchanger': unit(RECOVERED, **EXCHANGER, statut_echangeur_CH='declared'),
    'heating-behind-a-declared-exchanger-below-the-ceiling': unit(RECOVERED, **{**EXCHANGER, 'epsilon_modeCH_saisi': '0.5'}, statut_echangeur_CH='declared'),
    'heating-in-frost': unit(RECOVERED, **{**EXCHANGER, 'theta_ext': '-10'}),
    'heating-with-an-open-bypass': unit({**RECOVERED, 'T_air_souffle': '15.2'}, **{**EXCHANGER, 'theta_ext': '15', 'theta_souf2': '15.4', 'T_air_extrait': '19'}, delta_bypass='1'),
    'heating-with-warmer-air-than-before': unit({**RECOVERED, 'T_air_souffle': '9'}, **EXCHANGER),
    'heating-equal-flows': unit({'q_fuites_rep': '-12', 'q_dep_sou': '120'}, q_sou_modeCH_dep='180', **EXCHANGER),
    'heating-only-what-was-left-over': unit({'Q_sys_ch': '0'}, Q_fou_ch_1='700'),
    'nothing-left-over-but-rounding': unit({'Q_sys_ch': '0'}, Q_fou_ch_1='999.9999999999'),
    'no-demand': unit({'Q_sys_ch': '0'}),
    'demand-outside-the-season': unit({}, Aut_ch='0'),
    'cold-asked-of-a-unit-that-only-heats': unit(WARM, Aut_ch='0', Aut_fr='1', theta_ext='29'),
    'cooling': unit(WARM, **SUMMER),
    'cooling-behind-a-justified-exchanger': unit(WARM, **SUMMER, statut_echangeur_FR='justified'),
    'cooling-behind-a-declared-exchanger': unit(WARM, **SUMMER, statut_echangeur_FR='declared'),
    'cooling-with-cool-air-outdoors': unit(COOL_NIGHT, **{**SUMMER, 'theta_ext': '18', 'theta_souf2': '18.6', 'delta_bypass': '1'}),
    'cooling-only-what-was-left-over': unit({**WARM, 'Q_sys_fr': '0'}, **SUMMER, Q_req_tot_ar_fr_1='500', Q_fou_fr_1='350'),
    'heat-and-cold-asked-at-once': unit(WARM, SMALL, **{**SUMMER, 'Aut_ch': '1'}, **MORE),
    'heating-with-a-unit-that-can-cool': unit({}, **COOLS),
    'kitchen-and-bedrooms': unit(KITCHEN, BEDROOMS, b_et='1'),
    'two-groups': unit({}, SMALL, **MORE),
    'two-groups-behind-an-exchanger': unit(RECOVERED, {**SMALL, 'T_air_souffle': '15.8'}, **EXCHANGER, **MORE),
    'ducts-in-the-heated-volume': unit({'Ratfuitevc_rep': '1', 'Ratfuitevc_souffle': '1'}),
    'ducts-outdoors-without-insulation': unit({'Ratfuitevc_rep': '0', 'Ratfuitevc_souffle': '0', 'R_rep': '0', 'R_sou': '0'}, b_et='1'),
    'ducts-in-a-warm-place': unit({}, b_et='0'),
    'no-power-for-the-fans': unit({}, Pvent_rep_modeCH='0', Pvent_sou_modeCH='0'),
    'perfect-exchanger-for-cooling': unit(WARM, **{**SUMMER, 'epsilon_modeFR_saisi': '1'}),
    'no-leaks': unit({'q_fuites_rep': '0', 'q_fuites_sou': '0'}),
    'refused-less-air-drawn-out-than-for-ventilation': unit({}, q_rep_modeCH_dep='119'),
    'refused-less-air-blown-in-than-for-ventilation': unit({}, q_sou_modeCH_dep='117'),
    'refused-less-air-drawn-out-for-cooling': unit(WARM, **{**SUMMER, 'q_rep_modeFR_dep': '119'}),
    'refused-less-air-blown-in-for-cooling': unit(WARM, **{**SUMMER, 'q_sou_modeFR_dep': '117'}),
    'refused-extracted-air-as-a-positive-number': unit({'q_dep_rep': '120'}),
    'refused-negative-need-for-heat': unit({'Q_sys_ch': '-1'}),
    'refused-positive-need-for-cold': unit({'Q_sys_fr': '1'}),
    'refused-more-heat-given-than-asked': unit({}, Q_fou_ch_1='1001'),
    'refused-more-cold-given-than-asked': unit({}, Q_fou_fr_1='1'),
    'refused-efficiency-above-1': unit({}, epsilon_modeCH_saisi='1.1'),
    'refused-half-a-bypass': unit({}, delta_bypass='0.5'),
    'refused-negative-fan-power': unit({}, Pvent_sou_modeCH='-1'),
    'refused-share-above-1': unit({'Ratfuitevc_rep': '1.1'}),
    'refused-supply-air-at-absolute-zero': unit({'T_air_souffle': '-273'}),
}
