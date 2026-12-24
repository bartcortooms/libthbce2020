from samples import pick

GROUP = {'q_m_sou_cond_g': '1.3', 'q_m_sou_plein_g': '1.3', 'neutre_g': '0', 'q_m_rep_cond_g': '-1.25', 'Taux_AN_min': '0.3', 'theta_i_fin': '21', 'theta_i_moy_g': '20.6'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    given = {'calcul': 'first', 'theta_an': '5', 'T_ENC': '10', 'T_ENF': '18', 'Type_regul_AN': 'standard', 'type_ete': 'none', 'Aut_adiab': '0', 'occupied': '1', 'i_rafnoc_active': '0',
             **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    groups = []
    still = rng.random() < 0.08
    for _ in range(rng.choice([1, 2, 2, 3])):
        active = rng.randint(50, 3000)
        percent = rng.choice([0, 100, rng.randint(0, 100), rng.randint(0, 100)])
        neutral = still or rng.random() < 0.3
        flow = 0 if still else (rng.randint(0, active) if neutral else rng.choice([active, rng.randint(-(-active * percent // 100), active)]))
        groups.append({'q_m_sou_cond_g': str(flow / 1000), 'q_m_sou_plein_g': str(active / 1000), 'neutre_g': '1' if neutral else '0', 'Taux_AN_min': str(percent / 100),
                       'q_m_rep_cond_g': '0' if still or rng.random() < 0.15 else str(-rng.randint(1, 3000) / 1000), 'theta_i_fin': pick(rng, 15, 30), 'theta_i_moy_g': pick(rng, 15, 30)})
    way = rng.choice(['none', 'direct', 'indirect'])
    low = rng.randint(2, 15)
    return unit(*groups, calcul=rng.choice(['first', 'second']), theta_an=pick(rng, -10, 35), T_ENC=low, T_ENF=low + rng.choice([0, 3, 8, 12]), Type_regul_AN=rng.choice(['standard', 'optimised', 'optimised']), type_ete=way,
                Aut_adiab='0' if way == 'none' else rng.choice(['0', '1']), occupied=rng.choice(['0', '1', '1']), i_rafnoc_active=rng.choice(['0'] * 9 + ['1']))


OTHER = {'q_m_sou_cond_g': '0.4', 'q_m_sou_plein_g': '0.4', 'q_m_rep_cond_g': '-0.5', 'Taux_AN_min': '0.6', 'theta_i_fin': '25'}
NEUTRAL = {'q_m_sou_cond_g': '0.45', 'neutre_g': '1', 'q_m_rep_cond_g': '-0.44'}
STILL = {'q_m_sou_cond_g': '0', 'neutre_g': '1', 'q_m_rep_cond_g': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'cold-day': unit({}, OTHER),
    'second-calculation-with-optimised-control': unit({}, {**OTHER, 'theta_i_moy_g': '19'}, theta_an='20.2', Type_regul_AN='optimised', calcul='second'),
    'second-calculation-without-outlets': unit({'q_m_rep_cond_g': '0'}, theta_an='20.8', Type_regul_AN='optimised', calcul='second'),
    'refused-mean-at-absolute-zero': unit({'theta_i_moy_g': '-273'}),
    'mild-day': unit({}, OTHER, theta_an='15'),
    'warm-day': unit({}, OTHER, theta_an='20'),
    'warm-day-with-optimised-control': unit({}, OTHER, theta_an='20', Type_regul_AN='optimised'),
    'hot-day-with-optimised-control': unit({}, OTHER, theta_an='28', Type_regul_AN='optimised'),
    'as-warm-as-the-rooms': unit({}, theta_an='21', Type_regul_AN='optimised'),
    'exactly-at-the-lower-limit': unit({}, theta_an='10'),
    'exactly-at-the-upper-limit': unit({}, theta_an='18'),
    'exactly-at-the-upper-limit-with-optimised-control': unit({}, theta_an='18', Type_regul_AN='optimised'),
    'the-two-limits-are-one': unit({}, theta_an='10', T_ENF='10'),
    'above-the-one-limit': unit({}, theta_an='10.5', T_ENF='10', Type_regul_AN='optimised'),
    'neutral-flow': unit(NEUTRAL, {**OTHER, **NEUTRAL}),
    'one-group-at-the-neutral-flow': unit(NEUTRAL, OTHER),
    'flow-between-the-two': unit({'q_m_sou_cond_g': '0.8', 'q_m_rep_cond_g': '-0.8'}, type_ete='direct', Aut_adiab='1', theta_an='28'),
    'empty-hour-on-a-mild-day': unit({}, OTHER, theta_an='15', occupied='0'),
    'empty-hour-on-a-warm-day': unit({}, theta_an='19', occupied='0', Type_regul_AN='optimised'),
    'empty-hour-without-fresh-air': unit({'Taux_AN_min': '0'}, occupied='0'),
    'stronger-ventilation': unit({}, i_rafnoc_active='1'),
    'stronger-ventilation-below-the-fresh-air-of-hygiene': unit({'q_m_sou_cond_g': '0.1'}, i_rafnoc_active='1'),
    'water-in-the-stale-air': unit({}, OTHER, type_ete='indirect', Aut_adiab='1'),
    'water-in-the-stale-air-that-rests': unit({}, type_ete='indirect'),
    'water-in-the-supply-air': unit({}, type_ete='direct', Aut_adiab='1', theta_an='30'),
    'draws-out-less-than-it-recirculates': unit({'q_m_rep_cond_g': '-0.5'}),
    'draws-out-exactly-what-it-recirculates': unit({'q_m_rep_cond_g': '-0.91'}),
    'no-outlets': unit({'q_m_rep_cond_g': '0'}, theta_an='20', Type_regul_AN='optimised'),
    'no-recirculation-possible': unit({'Taux_AN_min': '1'}),
    'stands-still': unit(STILL, {**STILL, 'theta_i_fin': '17'}, occupied='0', theta_an='20', Type_regul_AN='optimised'),
    'refused-no-group': unit(),
    'refused-negative-supply': unit({'q_m_sou_cond_g': '-0.1', 'neutre_g': '1'}),
    'refused-negative-active-flow': unit({'q_m_sou_plein_g': '-0.1'}),
    'refused-extraction-with-the-wrong-sign': unit({'q_m_rep_cond_g': '0.1'}),
    'refused-neutral-by-half': unit({'neutre_g': '0.5'}),
    'refused-negative-share': unit({'Taux_AN_min': '-0.1'}),
    'refused-share-above-1': unit({'Taux_AN_min': '1.1', 'neutre_g': '1'}),
    'less-air-than-hygiene-asks': unit({'q_m_sou_cond_g': '0.3'}),
    'exactly-the-air-that-hygiene-asks': unit({'q_m_sou_cond_g': '0.5', 'q_m_sou_plein_g': '1', 'Taux_AN_min': '0.5'}),
    'refused-limits-the-wrong-way-round': unit({}, T_ENC='19'),
    'refused-water-by-half': unit({}, type_ete='direct', Aut_adiab='0.5'),
    'refused-people-by-half': unit({}, occupied='0.5'),
    'refused-stronger-ventilation-by-half': unit({}, i_rafnoc_active='0.5'),
    'refused-air-at-absolute-zero': unit({}, theta_an='-273'),
    'refused-rooms-at-absolute-zero': unit({'theta_i_fin': '-273'}),
}

AT_THE_LIMIT = {
    'q_m_air_neuf_libre: theta_an <= T_ENC -> theta_an < T_ENC': 'No difference: the line between the two temperatures begins at the smallest flow.',
    'q_m_rep_cond: Taux_AN < 1 -> Taux_AN <= 1': 'No difference: with fresh air only nothing is recirculated, so the limit is 0.',
    'q_m_air_extrait: Taux_AN < 1 -> Taux_AN <= 1': 'No difference: with fresh air only the unit recirculates 0.',
    'domain: count(group) > 0 -> count(group) >= 0': 'Refused either way: the mean of no group divides by 0.',
}
