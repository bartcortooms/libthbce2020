from samples import pick

GROUP = {'Q_sys_ch': '0', 'Q_sys_fr': '0', 'theta_i_moy': '21', 'rho_air_souffle': '1.21', 'q_souCH_cond': '3100', 'q_spec_souCH': '3030', 'q_souZN_cond': '900', 'q_repCH_cond': '-3050', 'q_spec_repCH': '-2990', 'theta_i_fin': '20.6', 'rho_air_souffle_1': '1.22'}
UNIT = {'type_ete': 'none', 'Is_chaud': '1', 'Is_froid': '1', 'Aut_ch': '1', 'Aut_fr': '0', 'i_rafnoc_active': '0', 'Pvent_rep_CH': '900', 'Pvent_sou_CH': '1200', 'Q_req_tot_ar_ch_1': '4000', 'Q_fou_ch_1': '4000', 'Q_req_tot_ar_fr_1': '0', 'Q_fou_fr_1': '0'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    given = {**UNIT, **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def left(rng, on):
    asked = str(rng.randint(100, 20000)) if on else '0'
    return asked, rng.choice([asked, asked, '0', str(rng.randint(0, int(asked)))])


def draw(rng):
    groups = []
    heat, cold = rng.choice([(1, 0), (0, 1), (1, 1), (0, 0)])
    for _ in range(rng.choice([1, 2, 2, 3])):
        active, back = rng.choice([0, rng.randint(100, 9000), rng.randint(100, 9000), rng.randint(100, 9000)]), rng.choice([0, rng.randint(100, 9000), rng.randint(100, 9000)])
        groups.append({'Q_sys_ch': rng.randint(1, 9000) if heat and rng.random() < 0.6 else '0', 'Q_sys_fr': -rng.randint(1, 9000) if cold and rng.random() < 0.6 else '0',
                       'theta_i_moy': pick(rng, 14, 30), 'rho_air_souffle': pick(rng, 1.12, 1.28, 3), 'q_souCH_cond': active, 'q_spec_souCH': f'{active * rng.choice([1, 0.97, 0.8]):.2f}',
                       'q_souZN_cond': rng.choice([active, 0, active // 3]), 'q_repCH_cond': -back, 'q_spec_repCH': f'{-back * rng.choice([1, 0.96, 0.8]):.2f}' if back else '0', 'theta_i_fin': pick(rng, 14, 30), 'rho_air_souffle_1': pick(rng, 1.12, 1.28, 3)})
    (a, b), (c, d) = left(rng, rng.random() < 0.5), left(rng, rng.random() < 0.5)
    return unit(*groups, type_ete=rng.choice(['none', 'none', 'direct', 'indirect']), Is_chaud=rng.choice(['0', '1', '1', '1']), Is_froid=rng.choice(['0', '1', '1', '1']), Aut_ch=rng.choice(['0', '1', '1']), Aut_fr=rng.choice(['0', '1', '1']),
                i_rafnoc_active=rng.choice(['0'] * 7 + ['1']), Pvent_rep_CH=pick(rng, 0, 3000), Pvent_sou_CH=pick(rng, 0, 3000), Q_req_tot_ar_ch_1=a, Q_fou_ch_1=b, Q_req_tot_ar_fr_1=c, Q_fou_fr_1=d)


HEAT, COLD, SMALL = {'Q_sys_ch': '2500'}, {'Q_sys_fr': '-1800'}, {'q_souCH_cond': '700', 'q_spec_souCH': '690', 'q_souZN_cond': '700', 'q_repCH_cond': '-650', 'q_spec_repCH': '-600', 'theta_i_moy': '18', 'rho_air_souffle': '1.18'}
SUMMER = {'Aut_ch': '0', 'Aut_fr': '1'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'heat-for-one-group': unit(HEAT, SMALL),
    'cold-for-one-group': unit(COLD, SMALL, **SUMMER),
    'no-need': unit({}, SMALL),
    'heat-and-cold': unit(HEAT, {**SMALL, **COLD}, Aut_fr='1'),
    'heat-and-cold-without-a-cold-coil': unit(HEAT, {**SMALL, **COLD}, Aut_fr='1', Is_froid='0'),
    'heat-and-cold-without-a-warm-coil': unit(HEAT, {**SMALL, **COLD}, Aut_fr='1', Is_chaud='0'),
    'heat-without-a-warm-coil': unit(HEAT, Is_chaud='0'),
    'only-heat-left-over': unit({}, SMALL, Q_fou_ch_1='1000'),
    'heat-left-over-by-rounding': unit({}, SMALL, Q_fou_ch_1='3999.999999999'),
    'only-cold-left-over': unit({}, SMALL, **SUMMER, Q_req_tot_ar_fr_1='3000', Q_fou_fr_1='2000'),
    'cold-left-over-by-rounding': unit({}, SMALL, **SUMMER, Q_req_tot_ar_fr_1='3000', Q_fou_fr_1='2999.999999999'),
    'heat-left-over-after-the-season': unit({}, SMALL, **SUMMER, Q_fou_ch_1='1000'),
    'cold-left-over-after-the-season': unit({}, SMALL, Q_req_tot_ar_fr_1='3000'),
    'heat-and-cold-left-over': unit({}, Aut_fr='1', Q_fou_ch_1='0', Q_req_tot_ar_fr_1='3000'),
    'stronger-ventilation': unit(COLD, **SUMMER, i_rafnoc_active='1'),
    'water-in-the-supply-air-in-summer': unit(COLD, **SUMMER, type_ete='direct'),
    'water-in-the-supply-air-in-winter': unit(HEAT, type_ete='direct'),
    'water-in-the-supply-air-with-both-seasons': unit(HEAT, type_ete='direct', Aut_fr='1'),
    'water-in-the-stale-air-in-summer': unit(COLD, **SUMMER, type_ete='indirect'),
    'more-leaks-than-air': unit({**HEAT, 'q_souCH_cond': '100', 'q_spec_souCH': '0', 'rho_air_souffle': '1.13', 'rho_air_souffle_1': '1.25', 'q_repCH_cond': '-100', 'q_spec_repCH': '0', 'theta_i_moy': '26', 'theta_i_fin': '19'}),
    'group-without-terminals': unit(HEAT, {'q_souCH_cond': '0', 'q_spec_souCH': '0', 'q_souZN_cond': '0', 'q_repCH_cond': '0', 'q_spec_repCH': '0'}),
    'refused-no-group': unit(),
    'refused-heating-season-by-half': unit(HEAT, Aut_ch='0.5'),
    'refused-cooling-season-by-half': unit(HEAT, Aut_fr='0.5'),
    'refused-stronger-ventilation-by-half': unit(HEAT, i_rafnoc_active='0.5'),
    'refused-negative-heat': unit({'Q_sys_ch': '-1'}),
    'refused-positive-cold': unit({'Q_sys_fr': '1'}),
    **{f'refused-negative-{name}': unit(HEAT, **{name: '-1'}) for name in ('Q_req_tot_ar_ch_1', 'Q_fou_ch_1', 'Q_req_tot_ar_fr_1', 'Q_fou_fr_1', 'Pvent_rep_CH', 'Pvent_sou_CH')},
    'refused-more-air-in-the-group-than-at-the-fan': unit({'q_spec_souCH': '3200'}),
    'refused-negative-supply': unit({'q_spec_souCH': '-1'}),
    'refused-negative-neutral-supply': unit({'q_souZN_cond': '-1'}),
    'refused-more-air-out-of-the-group-than-at-the-fan': unit({'q_spec_repCH': '-3100'}),
    'refused-positive-extraction': unit({'q_spec_repCH': '1'}),
    'refused-air-without-weight': unit({'rho_air_souffle': '0'}),
    'refused-air-of-the-hour-before-without-weight': unit({'rho_air_souffle_1': '0'}),
}
