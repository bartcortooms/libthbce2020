from samples import pick

DEFAULT = {'a_CH': '-0.00000095502', 'b_CH': '0.07943663', 'c_CH': '-407.54714'}


def draw(rng):
    n = rng.choice([1, 1, 2, 3])
    modules = rng.choice([1, 2, 4, 10])
    indirect = rng.random() < 0.6
    quiet = rng.random() < 0.15
    # Between 1 and 8 kW for each module while the water runs. The curve of a small exchanger is linear in the power.
    curve = rng.choice([{'a_CH': '0', 'b_CH': '0', 'c_CH': pick(rng, 200, 900, 0)}, {'a_CH': '-0.000001', 'b_CH': '0.05', 'c_CH': pick(rng, 150, 500, 0)}, DEFAULT])
    out = {'q_eff_ds': [], 'theta_dep_ds': [], 'theta_ret_ds': [], 'Q_sys_ch_ds': []}
    for _ in range(n):
        rests = quiet or n > 1 and rng.random() < 0.2
        dep, drop = rng.uniform(30, 58), rng.uniform(4, 15)
        room = pick(rng, 17, 24)
        out['q_eff_ds'].append('0' if rests else pick(rng, 0.05 * modules / n, 0.45 * modules / n, 3))
        out['theta_dep_ds'].append(room if rests else str(round(dep, 1)))
        out['theta_ret_ds'].append(room if rests else str(round(dep - drop, 1)))
        out['Q_sys_ch_ds'].append('0' if rests else pick(rng, 100, 6000 * modules / n, 0))
    return {'id_fonction': 'indirect' if indirect else 'direct', **out, 'theta_in_prim_nom': pick(rng, 60, 85), 'Nb_mod': str(modules), **curve}


def flats(**changed):
    """Four flats in two groups, one with radiators and one with heated floors. A list holds a value for each group."""
    return {
        'id_fonction': 'direct', 'q_eff_ds': ['0.4', '0.6'], 'theta_dep_ds': ['50', '35'], 'theta_ret_ds': ['40', '30'], 'Q_sys_ch_ds': ['4700', '3500'],
        'theta_in_prim_nom': '70', 'Nb_mod': '4', 'a_CH': '0', 'b_CH': '0', 'c_CH': '300', **changed,
    }


REST = {'q_eff_ds': ['0', '0'], 'theta_dep_ds': ['20', '19'], 'theta_ret_ds': ['20', '19'], 'Q_sys_ch_ds': ['0', '0']}
ONE = {'q_eff_ds': ['1'], 'theta_dep_ds': ['50'], 'theta_ret_ds': ['40'], 'Q_sys_ch_ds': ['12000']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'four-flats-direct': flats(),
    'four-flats-indirect': flats(id_fonction='indirect'),
    'one-network-direct': flats(**ONE),
    'one-network-indirect': flats(id_fonction='indirect', **ONE),
    'one-house': flats(q_eff_ds=['0.3'], theta_dep_ds=['45'], theta_ret_ds=['38'], Q_sys_ch_ds=['2500'], Nb_mod='1'),
    'one-group-is-not-heated': flats(q_eff_ds=['0.4', '0'], theta_dep_ds=['50', '19'], theta_ret_ds=['40', '19'], Q_sys_ch_ds=['4700', '0']),
    'the-same-with-exchangers': flats(id_fonction='indirect', q_eff_ds=['0.4', '0'], theta_dep_ds=['50', '19'], theta_ret_ds=['40', '19'], Q_sys_ch_ds=['4700', '0']),
    'nobody-heats-direct': flats(**REST),
    'nobody-heats-indirect': flats(id_fonction='indirect', **REST),
    'nobody-heats-with-the-default-exchanger': flats(id_fonction='indirect', **REST, **DEFAULT),
    'nobody-heats-and-the-exchanger-has-no-coefficient': flats(id_fonction='indirect', **REST, c_CH='0'),
    'refused-network-at-rest-as-warm-as-the-shared-pipes': flats(q_eff_ds=['0.4', '0'], theta_dep_ds=['50', '70'], theta_ret_ds=['40', '70'], Q_sys_ch_ds=['4700', '0']),
    'radiators-as-warm-as-the-shared-pipes': flats(theta_dep_ds=['70', '35'], theta_ret_ds=['55', '30']),
    'default-exchanger-at-high-power': flats(id_fonction='indirect', q_eff_ds=['3', '3'], theta_dep_ds=['50', '45'], theta_ret_ds=['35', '30'], Q_sys_ch_ds=['30000', '25000'], **DEFAULT, theta_in_prim_nom='85'),
    'equal-differences-at-both-ends': flats(id_fonction='indirect', q_eff_ds=['1'], theta_dep_ds=['50'], theta_ret_ds=['40'], Q_sys_ch_ds=['11600'], c_CH='145', Nb_mod='4'),
    'curve-with-all-three-coefficients': flats(id_fonction='indirect', a_CH='-0.000002', b_CH='0.04', c_CH='120'),
    'refused-default-exchanger-of-an-ordinary-flat': flats(id_fonction='indirect', **DEFAULT),
    'refused-exchanger-too-small': flats(id_fonction='indirect', c_CH='50'),
    'refused-exchanger-without-a-difference': flats(id_fonction='indirect', theta_dep_ds=['70', '70'], theta_ret_ds=['55', '55']),
    'refused-departure-warmer-than-the-shared-pipes': flats(theta_dep_ds=['71', '35']),
    'refused-room-warmer-than-the-shared-pipes': flats(q_eff_ds=['0.4', '0'], theta_dep_ds=['50', '71'], theta_ret_ds=['40', '71'], Q_sys_ch_ds=['4700', '0']),
    'refused-cold-shared-pipes': flats(theta_in_prim_nom='50', theta_dep_ds=['45', '35']),
    'refused-flow-without-heat': flats(theta_dep_ds=['40', '35']),
    'refused-heat-without-a-flow': flats(q_eff_ds=['0.4', '0']),
    'refused-negative-flow': flats(q_eff_ds=['0.4', '-0.1'], Q_sys_ch_ds=['4700', '0']),
    'refused-negative-demand': flats(Q_sys_ch_ds=['4700', '-1']),
    'refused-no-network': flats(q_eff_ds=[], theta_dep_ds=[], theta_ret_ds=[], Q_sys_ch_ds=[]),
    'refused-no-module': flats(Nb_mod='0'),
    'refused-half-a-module': flats(Nb_mod='4.5'),
}

AT_THE_LIMIT = {
    'domain: theta_ret_ds < theta_in_prim_nom -> theta_ret_ds <= theta_in_prim_nom': 'Refused either way: the flow of Eq. 2642 divides by the difference',
    'ecart_log(): x <= 0 -> x < 0': 'x is 0 only without a difference at the warm end, which the domain refuses',
    'dT_s solvable: DTLM < DTLM_max -> DTLM <= DTLM_max': 'the limit is a logarithm, which no given number equals',
    'domain: UA_HX_CH_mod > 0 -> UA_HX_CH_mod >= 0': 'at 0 the mean difference divides by it, so the hour is refused in both forms',
    'domain: dT_e > 0 -> dT_e >= 0': 'at 0 the exchanger has no solution, so the hour is refused in both forms',
}
