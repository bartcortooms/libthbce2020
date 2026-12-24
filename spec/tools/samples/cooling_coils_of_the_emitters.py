from samples import pick

NAMES = ['batterie', 'id_type', 'id_gest_fr', 'theta_dep_dim_fr', 'theta_ret_dim_fr', 'dtheta_em_dim_fr', 'Q_sys_fr_em', 'Q_m_recirc']


def hour(*emitters, theta_i_mean='26'):
    """An hour of a group with these emitters."""
    return {'theta_i_mean': theta_i_mean, **{name: [emitter[name] for emitter in emitters] for name in NAMES}}


def draw(rng):
    emitters = []
    for _ in range(rng.choice([1, 1, 2, 3])):
        emitters.append({
            'batterie': rng.choice(['none', 'modulated', 'modulated', 'constant', 'constant']), 'id_type': rng.choice(['fictitious', 'hydraulic', 'hydraulic']),
            'id_gest_fr': rng.choice(['constant-departure', 'constant-return']), 'theta_dep_dim_fr': pick(rng, 5, 18), 'theta_ret_dim_fr': pick(rng, 10, 22),
            'dtheta_em_dim_fr': pick(rng, -7, 7), 'Q_sys_fr_em': rng.choice(['0', *[pick(rng, -3000, -20, 0)] * 4]),
            'Q_m_recirc': rng.choice(['0', *[pick(rng, 0.05, 0.5, 3)] * 5])})
    return hour(*emitters, theta_i_mean=pick(rng, 14, 32) if rng.random() < 0.3 else pick(rng, 23, 29))


FAN_COIL = {'batterie': 'modulated', 'id_type': 'hydraulic', 'id_gest_fr': 'constant-departure', 'theta_dep_dim_fr': '7', 'theta_ret_dim_fr': '12',
            'dtheta_em_dim_fr': '-5', 'Q_sys_fr_em': '-1500', 'Q_m_recirc': '0.2'}
CONSTANT = {**FAN_COIL, 'batterie': 'constant'}
# An air conditioner without declared fans, or whose fans move no air in this hour. Its coil dries the air all the same: see the reading emitters-that-dry-the-air.
SPLIT = {**CONSTANT, 'id_type': 'fictitious', 'Q_m_recirc': '0'}
CEILING = {**FAN_COIL, 'batterie': 'none', 'theta_dep_dim_fr': '16', 'dtheta_em_dim_fr': '-2', 'Q_m_recirc': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'fan-coil-with-modulated-water': hour(FAN_COIL),
    'coil-at-its-design-temperature': hour({**FAN_COIL, 'Q_sys_fr_em': '-3000', 'Q_m_recirc': '0.15'}),
    'fan-coil-with-a-constant-return': hour({**FAN_COIL, 'id_gest_fr': 'constant-return', 'Q_sys_fr_em': '-4000'}),
    'difference-given-as-positive': hour({**CONSTANT, 'dtheta_em_dim_fr': '5'}),
    'difference-given-as-positive-with-a-constant-return': hour({**CONSTANT, 'id_gest_fr': 'constant-return', 'dtheta_em_dim_fr': '5'}),
    'constant-coil-with-water': hour(CONSTANT),
    'constant-coil-with-a-constant-return': hour({**CONSTANT, 'id_gest_fr': 'constant-return'}),
    'air-conditioner': hour(SPLIT),
    'air-conditioner-that-modulates': hour({**FAN_COIL, 'id_type': 'fictitious'}),
    'cooled-ceiling-beside-a-fan-coil': hour(CEILING, FAN_COIL, theta_i_mean='25.5'),
    'no-need': hour({**FAN_COIL, 'Q_sys_fr_em': '0'}, {**CONSTANT, 'Q_sys_fr_em': '0'}),
    'fan-off': hour({**FAN_COIL, 'Q_m_recirc': '0'}),
    'fan-off-without-need': hour({**FAN_COIL, 'Q_m_recirc': '0', 'Q_sys_fr_em': '0'}),
    'room-as-cold-as-the-coil': hour({**CONSTANT, 'theta_dep_dim_fr': '20', 'dtheta_em_dim_fr': '-2'}, theta_i_mean='21'),
    'room-colder-than-the-coil': hour({**CONSTANT, 'theta_dep_dim_fr': '20', 'dtheta_em_dim_fr': '-2'}, {**FAN_COIL, 'theta_dep_dim_fr': '20'}, theta_i_mean='19'),
    'more-air-than-the-fan-moves': hour({**CONSTANT, 'Q_sys_fr_em': '-4000', 'Q_m_recirc': '0.1'}),
    'design-temperature-of-exactly-0': hour({**CONSTANT, 'theta_dep_dim_fr': '-2', 'dtheta_em_dim_fr': '-4'}),
    'design-temperature-of-exactly-25': hour({**FAN_COIL, 'theta_dep_dim_fr': '24', 'dtheta_em_dim_fr': '-2'}),
    'refused-need-for-heat': hour({**FAN_COIL, 'Q_sys_fr_em': '100'}),
    'refused-negative-flow': hour({**FAN_COIL, 'Q_m_recirc': '-0.1'}),
    'refused-coil-below-0': hour({**FAN_COIL, 'theta_dep_dim_fr': '-6'}),
    'refused-coil-above-25': hour({**FAN_COIL, 'theta_dep_dim_fr': '30'}),
}
