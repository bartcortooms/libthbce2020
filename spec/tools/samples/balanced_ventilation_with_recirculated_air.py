from samples import pick

GROUP = {'Q_sys_ch': '900', 'Q_sys_fr': '0', 'theta_i_mean': '20', 'q_dep_rep': '-120', 'q_dep_sou': '118', 'q_fuites_rep': '-14', 'q_fuites_sou': '12', 'A_cond_rep': '5', 'A_cond_souffle': '6', 'Ratfuitevc_rep': '0.25',
         'Ratfuitevc_souffle': '0.4', 'R_rep': '0.6', 'R_sou': '1.2', 'T_air_souffle': '3.6', 'q_m_spec_souffle': '0.041', 'rho_air_souffle_1': '1.27',
         'Q_sys_ch_sans': '950', 'Q_sys_fr_sans': '0', 'T_air_souffle_sans': '3.7', 'q_m_spec_souffle_sans': '0.042', 'W_aux_v_gr_sans': '41'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group. An invented unit, not a product."""
    given = {'Idmode_CH': 'with', 'Idmode_FR': 'without', 'id_ch': '1', 'id_fr': '0', 'q_recycleCH': '200', 'q_recycleFR': '0', 'q_recycleCH_extr': '150', 'q_recycleFR_extr': '0',
             'classe_recyclage': 'B', 'surface_recyclage_connue': 'yes', 'A_cond_recyclage_saisi': '5', 'R_recyclage': '0.6', 'Ratvc_recyclage': '0.25',
             'Pvent_rep_modeCH': '38', 'Pvent_sou_modeCH': '44', 'Pvent_rep_modeFR': '0', 'Pvent_sou_modeFR': '0', 'epsilon': '0', 'theta_ext': '3', 'b_et': '0.9',
             'T_air_extrait_sans': '18.6', 'q_m_air_extrait_sans': '0.045', 'W_vent_sans': '41', 'theta_i_aval_eq_sans': '3.7', 'rho_air_recycle_1': '1.2',
             **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: value if isinstance(value, list) else str(value) for name, value in changed.items()}}


COOLS = {'Idmode_FR': 'with', 'q_recycleFR': '260', 'q_recycleFR_extr': '180', 'Pvent_rep_modeFR': '46', 'Pvent_sou_modeFR': '52'}
SUMMER = {**COOLS, 'id_ch': '0', 'id_fr': '1', 'theta_ext': '31', 'rho_air_recycle_1': '1.17', 'T_air_extrait_sans': '27.1', 'theta_i_aval_eq_sans': '31.4'}
WARM = {'Q_sys_ch': '0', 'Q_sys_fr': '-800', 'theta_i_mean': '26', 'T_air_souffle': '31.5', 'rho_air_souffle_1': '1.155', 'Q_sys_ch_sans': '0', 'Q_sys_fr_sans': '-820'}
COOL_NIGHT = {'Q_sys_ch': '0', 'Q_sys_fr': '-40', 'theta_i_mean': '26', 'T_air_souffle': '26.5', 'q_m_spec_souffle': '0.03', 'rho_air_souffle_1': '1.2', 'Q_sys_ch_sans': '0', 'Q_sys_fr_sans': '-10'}
EXCHANGER = {'epsilon': '0.8'}
RECOVERED = {'T_air_souffle': '16.3', 'Q_sys_ch': '450', 'rho_air_souffle_1': '1.215'}
KITCHEN = {'q_dep_sou': '0', 'q_fuites_sou': '0', 'A_cond_souffle': '0', 'q_m_spec_souffle': '0', 'theta_i_mean': '21', 'Q_sys_ch': '0'}
BEDROOMS = {'q_dep_rep': '0', 'q_fuites_rep': '0', 'A_cond_rep': '0', 'theta_i_mean': '18', 'Q_sys_ch': '300'}
SMALL = {'q_dep_rep': '-45', 'q_dep_sou': '60', 'q_fuites_rep': '-6', 'q_fuites_sou': '3', 'A_cond_rep': '9', 'Ratfuitevc_rep': '0.5', 'R_sou': '0', 'theta_i_mean': '17.5', 'Q_sys_ch': '150', 'T_air_souffle': '3.8', 'q_m_spec_souffle': '0.02', 'W_aux_v_gr_sans': '16'}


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
                       'q_m_spec_souffle': '0' if supply == 0 else pick(rng, 0.005, 0.07, 3), 'rho_air_souffle_1': pick(rng, 1.14, 1.32, 2), 'Q_sys_ch_sans': rng.randint(0, 3000), 'Q_sys_fr_sans': -rng.randint(0, 2500),
                       'T_air_souffle_sans': pick(rng, -8, 33), 'q_m_spec_souffle_sans': pick(rng, 0, 0.1, 3), 'W_aux_v_gr_sans': pick(rng, 0, 60)})
    mode = rng.choice([0, 1, 1, 1, 1])
    return unit(*groups, Idmode_CH=rng.choice(['with', 'with', 'with', 'without']), Idmode_FR=rng.choice(['with', 'with', 'without']), id_ch=int(mode and not warm), id_fr=int(mode and warm),
                **{name: rng.choice([0, *[rng.randint(20, 400)] * 4]) for name in ('q_recycleCH', 'q_recycleFR', 'q_recycleCH_extr', 'q_recycleFR_extr')},
                classe_recyclage=rng.choice(['A', 'B', 'C', 'other']), surface_recyclage_connue=rng.choice(['yes', 'no']), A_cond_recyclage_saisi=rng.choice(['0', pick(rng, 0, 15)]), R_recyclage=rng.choice(['0', pick(rng, 0, 2, 2)]),
                Ratvc_recyclage=rng.choice(['0', '1', pick(rng, 0, 1, 2)]), **{name: pick(rng, 0, 90) for name in ('Pvent_rep_modeCH', 'Pvent_sou_modeCH', 'Pvent_rep_modeFR', 'Pvent_sou_modeFR')},
                epsilon=rng.choice(['0', '0', pick(rng, 0.3, 1, 2), pick(rng, 0.3, 1, 2)]),
                theta_ext=pick(rng, 14, 35) if warm else pick(rng, -15, 16), b_et=rng.choice(['0', '1', pick(rng, 0, 1, 2)]), T_air_extrait_sans=pick(rng, 3, 30), q_m_air_extrait_sans=pick(rng, 0.01, 0.1, 3), W_vent_sans=pick(rng, 5, 90),
                theta_i_aval_eq_sans=pick(rng, -8, 33), rho_air_recycle_1=rng.choice(['1.2', pick(rng, 1.15, 1.3, 2)]))


# Cases chosen for a reason. The name says which.
NAMED = {
    'heating': unit({}),
    'heating-behind-an-exchanger': unit(RECOVERED, **EXCHANGER),
    'heating-that-takes-more-from-the-group': unit({'T_air_souffle': '9'}, theta_ext='0'),
    'heating-with-more-fresh-air-than-stale-air': unit({**RECOVERED, 'q_dep_rep': '-90'}, epsilon='0.9'),
    'ducts-of-class-a': unit({}, classe_recyclage='A'),
    'ducts-of-class-c': unit({}, classe_recyclage='C'),
    'ducts-of-an-unknown-class-and-area': unit({}, classe_recyclage='other', surface_recyclage_connue='no', A_cond_recyclage_saisi='0'),
    'area-from-the-larger-flow-for-cooling': unit({}, **{**COOLS, 'q_recycleFR': '320'}, surface_recyclage_connue='no'),
    'ducts-of-the-recirculated-air-in-the-rooms': unit({}, Ratvc_recyclage='1'),
    'ducts-of-the-recirculated-air-outdoors-without-insulation': unit({}, Ratvc_recyclage='0', R_recyclage='0', b_et='1', theta_ext='-7'),
    'ducts-in-a-warm-place': unit({}, b_et='0'),
    'only-outdoor-air-added': unit({}, q_recycleCH='0', A_cond_recyclage_saisi='0'),
    'only-air-of-the-rooms': unit({}, q_recycleCH_extr='0'),
    'the-hour-before-was-warmer': unit({}, rho_air_recycle_1='1.17', Ratvc_recyclage='0'),
    'two-groups': unit({}, SMALL),
    'two-groups-behind-an-exchanger': unit(RECOVERED, {**SMALL, 'T_air_souffle': '15.8'}, **EXCHANGER),
    'kitchen-and-bedrooms': unit(KITCHEN, BEDROOMS, b_et='1'),
    'a-warm-group-that-asks-nothing': unit({'theta_i_mean': '22', 'Q_sys_ch': '0', 'T_air_souffle': '16'}, {**SMALL, 'theta_i_mean': '16'}, epsilon='0.7', b_et='1', theta_ext='-5'),
    'cooling': unit(WARM, **SUMMER),
    'cooling-behind-an-exchanger': unit({**WARM, 'T_air_souffle': '27.4'}, **SUMMER, **EXCHANGER),
    'cooling-until-nothing-is-asked': unit(COOL_NIGHT, **{**SUMMER, 'theta_ext': '17'}),
    'heating-by-a-unit-that-only-recirculates-for-cooling': unit({}, **COOLS, Idmode_CH='without'),
    'cooling-by-a-unit-that-only-recirculates-for-heating': unit(WARM, **{**SUMMER, 'Idmode_FR': 'without'}),
    'ventilation-alone': unit({'Q_sys_ch': '0', 'Q_sys_ch_sans': '0'}, id_ch='0', rho_air_recycle_1='1.19'),
    'no-leaks': unit({'q_fuites_rep': '0', 'q_fuites_sou': '0'}, A_cond_recyclage_saisi='0'),
    'fans-without-power-and-a-perfect-exchanger': unit(RECOVERED, epsilon='1', Pvent_rep_modeCH='0', Pvent_sou_modeCH='0'),
    'refused-nothing-drawn-out': unit({'q_dep_rep': '0', 'q_fuites_rep': '-3'}),
    'refused-nothing-blown-in': unit({'q_dep_sou': '0'}),
    'refused-heating-and-cooling-at-once': unit({}, id_fr='1'),
    'refused-negative-recirculation': unit({}, q_recycleCH='-1'),
    'refused-negative-outdoor-air': unit({}, q_recycleCH_extr='-1'),
    'refused-share-above-1': unit({}, Ratvc_recyclage='1.1'),
    'refused-efficiency-above-1': unit({}, epsilon='1.1'),
    'refused-extracted-air-as-a-positive-number': unit({'q_dep_rep': '120'}),
    'refused-negative-fan-power': unit({}, Pvent_sou_modeCH='-1'),
    'refused-negative-need-for-heat': unit({'Q_sys_ch': '-1'}),
    'refused-positive-need-for-cold': unit({'Q_sys_fr': '1'}),
}
