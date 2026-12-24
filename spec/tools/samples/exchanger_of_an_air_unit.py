from samples import pick

UNIT = {'theta_extr3': '20.8', 'theta_i_bypass': '20.5', 'theta_an': '7', 'we': '0.005', 'q_m_air_neuf': '0.047', 'q_m_air_extrait': '0.05', 'Aut_ch': '1', 'i_rafnoc_active': '0', 'Aut_adiab_indirect': '0', 'type_echangeur': 'simplified', 'epsilon_saisi': '0.85',
        'statut_echangeur': 'certified', 'UA': '0', 'sens_ecoulement': 'counter', 'isbypass': '1', 'theta_ext_bypass_hiver': '14', 'theta_ext_bypass_ete': '12', 'theta_int_bypass_hiver': '24', 'theta_int_bypass_ete': '22', 'Is_antigel': '0',
        'theta_s_ech_rep_LIM': '5', 'P_ech': '12'}


def unit(**changed):
    return {**UNIT, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    fresh, stale = (0 if rng.random() < 0.05 else rng.randint(10, 900) for _ in range(2))
    if rng.random() < 0.2:
        stale = fresh
    room = float(pick(rng, 15, 30))
    kind = rng.choice(['none', 'simplified', 'simplified', 'detailed', 'detailed', 'detailed'])
    return unit(theta_extr3=round(room + rng.uniform(-3, 3), 1), theta_i_bypass=room, theta_an=rng.choice([pick(rng, -18, 8), pick(rng, -15, 38), pick(rng, 8, 24)]), we=pick(rng, 0, 0.016, 4), q_m_air_neuf=fresh / 1000, q_m_air_extrait=stale / 1000,
                Aut_ch=rng.choice(['0', '1', '1']), i_rafnoc_active=rng.choice(['0', '0', '0', '0', '1']), Aut_adiab_indirect=rng.choice(['0', '0', '0', '1']), type_echangeur=kind, epsilon_saisi=rng.choice(['0', '0.5', pick(rng, 0.3, 1, 2), pick(rng, 0.3, 1, 2)]),
                statut_echangeur=rng.choice(['declared', 'justified', 'certified']), UA=pick(rng, 5, 3000), sens_ecoulement=rng.choice(['counter', 'parallel', 'crossed']), isbypass=rng.choice(['0', '1', '1']),
                theta_ext_bypass_hiver=pick(rng, 5, 18), theta_ext_bypass_ete=pick(rng, 5, 18), theta_int_bypass_hiver=pick(rng, 18, 26), theta_int_bypass_ete=pick(rng, 18, 26), Is_antigel=rng.choice(['0', '1']),
                theta_s_ech_rep_LIM=rng.choice(['5', '0', '-5', pick(rng, -10, 10)]), P_ech=rng.choice(['0', pick(rng, 1, 300)]))


DETAILED = {'type_echangeur': 'detailed', 'epsilon_saisi': '0', 'UA': '150'}
MILD = {'theta_an': '15', 'we': '0.008', 'theta_extr3': '25.3', 'theta_i_bypass': '25'}
FROST = {'theta_an': '-7', 'we': '0.002'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-day': unit(),
    'no-exchanger': unit(type_echangeur='none'),
    'justified-efficiency': unit(statut_echangeur='justified'),
    'declared-efficiency': unit(statut_echangeur='declared'),
    'declared-efficiency-below-the-ceiling': unit(statut_echangeur='declared', epsilon_saisi='0.55'),
    'perfect-exchanger': unit(epsilon_saisi='1'),
    'simplified-exchanger-of-0': unit(epsilon_saisi='0'),
    'much-more-fresh-air-than-stale-air': unit(q_m_air_extrait='0.02'),
    'much-more-stale-air-than-fresh-air': unit(q_m_air_neuf='0.02'),
    **{f'detailed-{way}': unit(**DETAILED, sens_ecoulement=way) for way in ('counter', 'parallel', 'crossed')},
    **{f'detailed-{way}-with-equal-flows': unit(**DETAILED, sens_ecoulement=way, q_m_air_extrait='0.047') for way in ('counter', 'parallel', 'crossed')},
    **{f'detailed-{way}-with-more-fresh-air': unit(**DETAILED, sens_ecoulement=way, q_m_air_extrait='0.02') for way in ('counter', 'parallel', 'crossed')},
    'detailed-with-a-declared-value': unit(**DETAILED, statut_echangeur='declared'),
    'detailed-with-a-justified-value': unit(**DETAILED, statut_echangeur='justified'),
    'frost-without-a-coil': unit(**FROST),
    'frost-with-a-coil': unit(**FROST, Is_antigel='1'),
    'frost-with-a-coil-and-a-detailed-exchanger': unit(**FROST, **DETAILED, Is_antigel='1'),
    'frost-with-a-coil-and-more-fresh-air': unit(**FROST, Is_antigel='1', q_m_air_extrait='0.02'),
    'frost-with-a-coil-outside-the-heating-season': unit(**FROST, Is_antigel='1', Aut_ch='0'),
    'frost-without-a-coil-outside-the-heating-season': unit(**FROST, Aut_ch='0'),
    'coil-against-frost-without-frost': unit(Is_antigel='1'),
    'coil-against-frost-without-an-exchanger': unit(**FROST, Is_antigel='1', type_echangeur='none'),
    'coil-against-frost-with-stronger-ventilation': unit(**FROST, Is_antigel='1', i_rafnoc_active='1'),
    'rotary-exchanger-outside-homes': unit(**FROST, theta_s_ech_rep_LIM='-5'),
    'bypass-in-summer': unit(**MILD, Aut_ch='0'),
    'bypass-in-the-heating-season': unit(**MILD),
    'heating-season-too-cool-for-the-bypass': unit(**{**MILD, 'theta_i_bypass': '23'}),
    'same-hour-outside-the-heating-season': unit(**{**MILD, 'theta_i_bypass': '23'}, Aut_ch='0'),
    'outdoor-air-too-cold-for-the-bypass': unit(**{**MILD, 'theta_an': '13'}),
    'same-outdoor-air-outside-the-heating-season': unit(**{**MILD, 'theta_an': '13'}, Aut_ch='0'),
    'no-bypass-in-summer': unit(**MILD, Aut_ch='0', isbypass='0'),
    'humidifier-in-the-stale-air-closes-the-bypass': unit(**MILD, Aut_ch='0', Aut_adiab_indirect='1'),
    'hotter-outside': unit(theta_an='34', theta_extr3='25.3', theta_i_bypass='25', Aut_ch='0'),
    'fresh-air-as-warm-as-the-rooms': unit(**{**MILD, 'theta_an': '25'}, Aut_ch='0'),
    'fresh-air-at-the-setting': unit(**{**MILD, 'theta_an': '14'}),
    'fresh-air-at-the-setting-in-summer': unit(**{**MILD, 'theta_an': '12'}, Aut_ch='0'),
    'rooms-at-the-setting': unit(**{**MILD, 'theta_i_bypass': '24'}),
    'rooms-at-the-setting-in-summer': unit(**{**MILD, 'theta_i_bypass': '22'}, Aut_ch='0'),
    'stronger-ventilation': unit(**MILD, Aut_ch='0', i_rafnoc_active='1'),
    'stronger-ventilation-without-a-bypass': unit(**MILD, Aut_ch='0', i_rafnoc_active='1', isbypass='0'),
    'stronger-ventilation-below-the-settings': unit(i_rafnoc_active='1'),
    'stronger-ventilation-with-a-humidifier': unit(**MILD, Aut_ch='0', i_rafnoc_active='1', Aut_adiab_indirect='1'),
    'unit-that-stands-still': unit(q_m_air_neuf='0', q_m_air_extrait='0'),
    'detailed-unit-that-stands-still': unit(**DETAILED, q_m_air_neuf='0', q_m_air_extrait='0', Is_antigel='1'),
    'detailed-without-stale-air': unit(**DETAILED, q_m_air_extrait='0'),
    'crossed-without-stale-air': unit(**DETAILED, q_m_air_extrait='0', sens_ecoulement='crossed'),
    'detailed-without-fresh-air': unit(**DETAILED, q_m_air_neuf='0'),
    'simplified-without-stale-air': unit(q_m_air_extrait='0'),
    'simplified-without-fresh-air': unit(q_m_air_neuf='0'),
    'limit-at-the-bottom-of-the-table': unit(theta_s_ech_rep_LIM='-10'),
    'limit-at-the-top-of-the-table': unit(theta_s_ech_rep_LIM='10'),
    'refused-negative-fresh-air': unit(q_m_air_neuf='-0.01'),
    'refused-negative-stale-air': unit(q_m_air_extrait='-0.01'),
    'refused-half-a-season': unit(Aut_ch='0.5'),
    'refused-half-a-status': unit(i_rafnoc_active='0.5'),
    'refused-half-a-humidifier': unit(Aut_adiab_indirect='0.5'),
    'refused-negative-efficiency': unit(epsilon_saisi='-0.1'),
    'refused-efficiency-above-1': unit(epsilon_saisi='1.1'),
    'refused-negative-UA': unit(UA='-1'),
    'refused-detailed-without-a-UA-value': unit(**{**DETAILED, 'UA': '0'}),
    'refused-negative-power': unit(P_ech='-1'),
    'refused-limit-below-the-table': unit(theta_s_ech_rep_LIM='-10.5'),
    'refused-limit-above-the-table': unit(theta_s_ech_rep_LIM='10.5'),
    **{f'refused-{name}-at-absolute-zero': unit(**{name: '-273'}) for name in ('theta_an', 'theta_extr3', 'theta_i_bypass')},
}

AT_THE_LIMIT = {
    'epsilon: theta_an < theta_e_ech_min -> theta_an <= theta_e_ech_min': 'A step. The temperature on one side is a quotient, so rounding decides at the limit itself, and a test there would not be fair.',
    'antigel_actif: epsilon_echange > 0 -> epsilon_echange >= 0': 'No difference: with an efficiency of 0 the threshold is −273 °C, so the coil gives no heat.',
}
