from samples import pick

GROUP = {'Q_sys': '3000', 'theta_i_moy': '20.5', 'T_air_souffle': '17', 'q_m_sou_spec_ZN': '0.3', 'q_m_sou_spec_g': '1.0', 'q_m_sou_cond_g': '1.03', 'q_m_rep_cond_g': '-0.9', 'H_cond_sou_ext': '12', 'theta_lnc': '9'}
UNIT = {'type_centrale': '4', 'sens': 'heating', 'isreport': '0', 'omega_air_souffle': '0.005', 'theta_souf2': '18', 'omega_souf2': '0.0055', 'theta_nom': '32', 'trop_chaud_1': '0'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    given = {**UNIT, **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    cools = rng.random() < 0.5
    groups = []
    for number in range(rng.choice([1, 2, 2, 3])):
        flow = 0 if number and rng.random() < 0.15 else rng.randint(50, 3000) / 1000
        need = 0 if rng.random() < 0.2 else rng.randint(1, 12000)
        groups.append({'Q_sys': -need if cools else need, 'theta_i_moy': pick(rng, 22, 28) if cools else pick(rng, 15, 23), 'T_air_souffle': pick(rng, 14, 30) if cools else pick(rng, 8, 24),
                       'q_m_sou_spec_ZN': f'{flow * rng.choice([0, 0.3, 1]):.4f}', 'q_m_sou_spec_g': f'{flow * rng.choice([1, 0.95]):.5f}', 'q_m_sou_cond_g': f'{flow:.4f}', 'q_m_rep_cond_g': f'-{rng.randint(50, 3000) / 1000}', 'H_cond_sou_ext': rng.choice(['0', pick(rng, 0, 40)]), 'theta_lnc': pick(rng, 18, 34) if cools else pick(rng, 0, 20)})
    return unit(*groups, type_centrale=rng.choice(['3', '4', '4', '4']), sens='cooling' if cools else 'heating', isreport=rng.choice(['0', '0', '0', '1']), omega_air_souffle=pick(rng, 0.002, 0.014, 4), omega_souf2=pick(rng, 0.002, 0.014, 4),
                theta_souf2=pick(rng, 14, 32) if cools else pick(rng, 8, 24), theta_nom=pick(rng, 11, 25) if cools else pick(rng, 18, 45), trop_chaud_1=rng.randint(0, 7))


OTHER = {'Q_sys': '500', 'theta_i_moy': '18', 'T_air_souffle': '16.4', 'q_m_sou_spec_ZN': '0.1', 'q_m_sou_spec_g': '0.4', 'q_m_sou_cond_g': '0.41', 'q_m_rep_cond_g': '-0.5', 'H_cond_sou_ext': '5', 'theta_lnc': '14'}
WARM = {'Q_sys': '-3500', 'theta_i_moy': '25.5', 'T_air_souffle': '22', 'theta_lnc': '29'}
WARM_OTHER = {**OTHER, 'Q_sys': '-600', 'theta_i_moy': '24', 'T_air_souffle': '22.5', 'theta_lnc': '27'}
COOLS = {'sens': 'cooling', 'theta_nom': '15', 'theta_souf2': '23', 'omega_souf2': '0.011', 'omega_air_souffle': '0.0105'}
CLOSED = {'Q_sys': '0', 'q_m_sou_spec_ZN': '0', 'q_m_sou_spec_g': '0', 'q_m_sou_cond_g': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'heats-for-a-part-of-the-hour': unit({}, OTHER),
    'heats-for-the-whole-hour': unit({'Q_sys': '30000'}, OTHER),
    'cools-for-a-part-of-the-hour': unit(WARM, WARM_OTHER, **COOLS),
    'cools-for-the-whole-hour': unit({**WARM, 'Q_sys': '-30000'}, WARM_OTHER, **COOLS),
    'fresh-air-colder-than-the-nominal-air': unit(WARM, WARM_OTHER, **{**COOLS, 'theta_souf2': '11'}),
    'constant-flow-that-heats': unit({}, OTHER, type_centrale='3'),
    'constant-flow-that-cools': unit(WARM, WARM_OTHER, type_centrale='3', **COOLS),
    'only-heat-left-over': unit({'Q_sys': '0'}, isreport='1'),
    'heat-left-over-and-a-small-need': unit({}, OTHER, isreport='1'),
    'heat-left-over-and-a-large-need': unit({'Q_sys': '30000'}, isreport='1'),
    'only-cold-left-over': unit({**WARM, 'Q_sys': '0'}, **COOLS, isreport='1'),
    'cold-left-over-and-a-small-need': unit(WARM, WARM_OTHER, **COOLS, isreport='1'),
    'nominal-air-colder-than-the-rooms': unit({}, theta_nom='15'),
    'nominal-air-that-brings-nothing-more': unit({'q_m_sou_spec_ZN': '0'}, theta_nom='20.5'),
    'nominal-air-warmer-than-the-rooms-while-it-cools': unit({**WARM, 'T_air_souffle': '20'}, **{**COOLS, 'theta_nom': '29', 'theta_souf2': '30'}),
    'group-without-inlets': unit({}, CLOSED),
    'hotter-than-the-coil-can-make-it': unit({'Q_sys': '60000'}, trop_chaud_1='6'),
    'no-longer-too-hot': unit({}, trop_chaud_1='6'),
    'refused-no-group': unit(),
    'refused-energy-left-over-by-half': unit({}, isreport='0.5'),
    'refused-negative-heat': unit({'Q_sys': '-1'}),
    'refused-positive-cold': unit({**WARM, 'Q_sys': '1'}, **COOLS),
    'refused-negative-first-flow': unit({'q_m_sou_spec_ZN': '-0.1'}),
    'refused-negative-flow': unit({}, {**OTHER, 'q_m_sou_spec_g': '-0.1'}),
    'refused-more-air-in-the-group-than-at-the-fan': unit({'q_m_sou_spec_g': '1.2'}),
    'refused-positive-extraction': unit({'q_m_rep_cond_g': '0.1'}),
    'refused-no-air': unit(CLOSED),
    'refused-negative-loss': unit({'H_cond_sou_ext': '-1'}),
    'refused-air-far-too-dry': unit({}, omega_souf2='-1'),
    'refused-negative-count': unit({}, trop_chaud_1='-1'),
    'nothing-to-do-and-air-that-brings-nothing': unit({'Q_sys': '0', 'theta_i_moy': '20', 'T_air_souffle': '20', 'H_cond_sou_ext': '0', 'q_m_sou_spec_ZN': '1', 'q_m_sou_cond_g': '1'}, theta_nom='20'),
    'nothing-to-do-and-air-that-brings-nothing-in-summer': unit({**WARM, 'Q_sys': '0', 'theta_i_moy': '20', 'T_air_souffle': '20', 'H_cond_sou_ext': '0', 'q_m_sou_spec_ZN': '1', 'q_m_sou_cond_g': '1'}, **{**COOLS, 'theta_nom': '20'}),
}
