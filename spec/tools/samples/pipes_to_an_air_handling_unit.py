from samples import pick

KINDS = ('balanced', 'constant', 'variable-temperature', 'variable-flow')


def draw(rng):
    n = rng.choice((1, 2, 3))
    cools = rng.random() < 0.35
    flags = {'id_prechaud': '0', 'id_antigel': '0', 'id_chaudHR': '0', 'id_prefroid': '1' if cools else '0'}
    if not cools:
        flags[rng.choice(('id_prechaud', 'id_antigel', 'id_chaudHR'))] = '1'
        for name in ('id_prechaud', 'id_antigel', 'id_chaudHR'):
            if rng.random() < 0.4:
                flags[name] = '1'
    if rng.random() < 0.02:
        flags['id_prefroid'] = '1' if not cools else '0'
    asked = rng.random() < 0.8
    still = rng.random() < 0.03

    def heat(top):
        return pick(rng, 10, top, 0) if asked and rng.random() < 0.8 else '0'

    most = [pick(rng, 50, 3000, 0) for _ in range(n)]
    if n > 1 and rng.random() < 0.1:
        most[0] = '0'
    design = rng.choice(('5', '10', '20'))
    return {
        'type_ventilation': rng.choice(KINDS), 'id_type': rng.choice(('water', 'water', 'none')), **flags,
        'i_relance_gr': [rng.choice(('0', '0', '1')) for _ in range(n)],
        'Q_prechaud': heat(9000), 'Q_antigel': heat(3000), 'Q_chaudHR': heat(4000), 'Q_chaud_rec': heat(20000),
        'Q_prefroid': '-' + pick(rng, 10, 9000, 0) if asked else '0', 'Q_froid_rec': '-' + pick(rng, 10, 20000, 0) if asked else '0',
        'theta_souf_mel': pick(rng, 5, 30), 'theta_AN': [pick(rng, -10, 35) for _ in range(rng.choice((1, 1, 2)))],
        'q_souffle_max': most, 'q_spec_souffle': ['0' if still else str(round(float(x) * rng.choice((1, 0.6, 0.3)), 1)) for x in most],
        'A_gr': [pick(rng, 20, 1500, 0) for _ in range(n)],
        'id_gest': rng.choice(('constant-departure', 'constant-return') if cools else ('constant-departure', 'constant-return', 'outdoor-temperature')),
        'theta_dep_dim': '7' if cools else pick(rng, 35, 80, 0), 'theta_ret_dim': '12' if cools else pick(rng, 25, 60, 0),
        'dtheta_em_dim': '-5' if cools else design,
    }


HEATS = {
    'type_ventilation': 'balanced', 'id_type': 'water', 'id_prechaud': '1', 'id_antigel': '1', 'id_chaudHR': '1', 'id_prefroid': '0',
    'i_relance_gr': ['0', '1'], 'Q_prechaud': '3000', 'Q_antigel': '500', 'Q_chaudHR': '700', 'Q_chaud_rec': '0', 'Q_prefroid': '0', 'Q_froid_rec': '0',
    'theta_souf_mel': '14', 'theta_AN': ['-3', '2'], 'q_souffle_max': ['900', '300'], 'q_spec_souffle': ['400', '300'], 'A_gr': ['200', '80'],
    'id_gest': 'constant-departure', 'theta_dep_dim': '60', 'theta_ret_dim': '40', 'dtheta_em_dim': '15',
}
COOLS = {
    **HEATS, 'id_prechaud': '0', 'id_antigel': '0', 'id_chaudHR': '0', 'id_prefroid': '1', 'Q_prefroid': '-2500', 'theta_souf_mel': '29',
    'theta_AN': ['32'], 'theta_dep_dim': '7', 'theta_ret_dim': '13', 'dtheta_em_dim': '-5',
}
REST = {'Q_prechaud': '0', 'Q_antigel': '0', 'Q_chaudHR': '0', 'Q_chaud_rec': '0', 'Q_prefroid': '0', 'Q_froid_rec': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'one-network-for-all-heat': HEATS,
    'constant-unit-with-everything': {**HEATS, 'type_ventilation': 'constant'},
    'only-the-coil-against-frost': {**HEATS, 'id_prechaud': '0', 'id_chaudHR': '0'},
    'only-moistening': {**HEATS, 'id_prechaud': '0', 'id_antigel': '0'},
    'only-warming-the-supply-air': {**HEATS, 'id_antigel': '0', 'id_chaudHR': '0'},
    'variable-temperature': {**HEATS, 'type_ventilation': 'variable-temperature', 'Q_chaud_rec': '8000'},
    'variable-flow-that-cools': {**COOLS, 'type_ventilation': 'variable-flow', 'Q_froid_rec': '-9000'},
    'variable-unit-with-moistening-alone': {**HEATS, 'type_ventilation': 'variable-flow', 'id_prechaud': '0', 'id_antigel': '0'},
    'cooling': COOLS,
    'refused-cooling-that-follows-the-weather': {**COOLS, 'id_gest': 'outdoor-temperature'},
    'cooling-with-a-constant-return': {**COOLS, 'id_gest': 'constant-return'},
    'heating-with-a-constant-return': {**HEATS, 'id_gest': 'constant-return'},
    'departure-that-follows-the-weather': {**HEATS, 'id_gest': 'outdoor-temperature'},
    'electric-coil': {**HEATS, 'id_type': 'none', 'id_antigel': '0', 'id_chaudHR': '0'},
    'coil-that-cools-the-air-directly': {**COOLS, 'id_type': 'none'},
    'no-demand': {**HEATS, **REST},
    'no-demand-for-cold': {**COOLS, **REST},
    'no-air-and-no-demand': {**HEATS, **REST, 'q_spec_souffle': ['0', '0']},
    'one-group': {**HEATS, 'i_relance_gr': ['0'], 'q_souffle_max': ['900'], 'q_spec_souffle': ['400'], 'A_gr': ['200']},
    'demand-without-air-in-the-rooms': {**HEATS, 'q_spec_souffle': ['0', '0']},
    'refused-both-functions': {**HEATS, 'id_prefroid': '1'},
    'refused-no-function': {**COOLS, 'id_prefroid': '0'},
    'refused-no-highest-flow': {**HEATS, 'q_souffle_max': ['0', '0']},
    'refused-negative-heat': {**HEATS, 'Q_antigel': '-1'},
    'refused-positive-cold': {**COOLS, 'Q_prefroid': '1'},
}
