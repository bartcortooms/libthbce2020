from samples import pick

GROUP = {'i_relance_gr': '0', 'Q_sys_ch_1': '0', 'Q_sys_fr_1': '0', 'q_m_rep_cond_1': '-0.4', 'theta_i_fin': '20.5'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    given = {'I_vent': '0', 'I_vent_1': '0', **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def share(rng):
    return rng.choice(['0', '0', '0', '1', '1', pick(rng, 0, 1, 2)])


def draw(rng):
    still = rng.random() < 0.15
    groups = []
    for _ in range(rng.choice([1, 2, 2, 3])):
        need = rng.choice(['none', 'none', 'none', 'heat', 'cold'])
        groups.append({'i_relance_gr': rng.choice(['0', '0', '0', '1']), 'Q_sys_ch_1': pick(rng, 1, 9000) if need == 'heat' else '0', 'Q_sys_fr_1': f'-{pick(rng, 1, 9000)}' if need == 'cold' else '0',
                       'q_m_rep_cond_1': '0' if still or rng.random() < 0.15 else str(-rng.randint(1, 3000) / 1000), 'theta_i_fin': pick(rng, 12, 32)})
    return unit(*groups, I_vent=share(rng), I_vent_1=share(rng))


HEAT, COLD, BACK = {'Q_sys_ch_1': '900'}, {'Q_sys_fr_1': '-700'}, {'i_relance_gr': '1'}
WARM = {'theta_i_fin': '26', 'q_m_rep_cond_1': '-0.1'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'empty-hour': unit({}, WARM),
    'people': unit({}, WARM, I_vent='1'),
    'people-for-a-part-of-the-hour': unit({}, WARM, I_vent='0.5'),
    'restart-in-one-group': unit({}, {**WARM, **BACK}),
    'heat-needed-in-the-hour-before': unit({**HEAT}, WARM),
    'cold-needed-in-the-hour-before': unit({}, {**WARM, **COLD}),
    'need-in-the-last-occupied-hour': unit({**HEAT}, {**WARM, **COLD}, I_vent_1='1'),
    'need-in-an-hour-that-was-partly-occupied': unit({**HEAT}, I_vent_1='0.5'),
    'restart-after-an-occupied-hour': unit(BACK, I_vent_1='1'),
    'unit-that-stood-still': unit({'q_m_rep_cond_1': '0'}, {**WARM, 'q_m_rep_cond_1': '0'}),
    'group-without-outlets': unit({}, {**WARM, 'q_m_rep_cond_1': '0'}),
    'refused-no-group': unit(),
    'refused-share-above-1': unit({}, I_vent='1.2'),
    'refused-negative-share': unit({}, I_vent='-0.2'),
    'refused-share-of-the-hour-before-above-1': unit({}, I_vent_1='1.2'),
    'refused-negative-share-of-the-hour-before': unit({}, I_vent_1='-0.2'),
    'refused-half-a-restart': unit({'i_relance_gr': '0.5'}),
    'refused-heat-with-the-wrong-sign': unit({'Q_sys_ch_1': '-3'}),
    'refused-cold-with-the-wrong-sign': unit({'Q_sys_fr_1': '3'}),
    'refused-extraction-with-the-wrong-sign': unit({'q_m_rep_cond_1': '0.4'}),
}

AT_THE_LIMIT = {
    'domain: count(group) > 0 -> count(group) >= 0': 'Refused either way: the largest value of no group does not exist.',
}
