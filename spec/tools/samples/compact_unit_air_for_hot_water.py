from samples import pick


def draw(rng):
    return {
        'Aut_ch': rng.choice(['0', '1']), 'Aut_fr': rng.choice(['0', '0', '1']),
        'T_air_extrait': rng.choice(['20', pick(rng, 0, 28), pick(rng, 0, 28)]), 'q_m_air_extrait': pick(rng, 0.01, 0.12, 3),
        'theta_ext': pick(rng, -12, 35), 'we': rng.choice(['0', pick(rng, 0.001, 0.014, 4)]), 'Qv_air_evap_tot': str(rng.randint(100, 500)),
    }


# Invented numbers, not those of a product.
SPRING = {'Aut_ch': '0', 'Aut_fr': '0', 'T_air_extrait': '15', 'q_m_air_extrait': '0.04', 'theta_ext': '10', 'we': '0.005', 'Qv_air_evap_tot': '300'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'spring': SPRING,
    'heating-season': {**SPRING, 'Aut_ch': '1', 'T_air_extrait': '6', 'theta_ext': '-3', 'we': '0.0025'},
    'cooling-season': {**SPRING, 'Aut_fr': '1', 'T_air_extrait': '26', 'theta_ext': '31', 'we': '0.011'},
    'both-seasons': {**SPRING, 'Aut_ch': '1', 'Aut_fr': '1'},
    'more-stale-air-than-the-evaporator-needs': {**SPRING, 'Aut_ch': '1', 'q_m_air_extrait': '0.12'},
    'no-stale-air': {**SPRING, 'q_m_air_extrait': '0'},
    'dry-air-at-the-reference': {**SPRING, 'T_air_extrait': '20', 'theta_ext': '20', 'we': '0'},
    'refused-no-air-at-the-evaporator': {**SPRING, 'Qv_air_evap_tot': '0'},
    'refused-negative-flow': {**SPRING, 'q_m_air_extrait': '-0.04'},
    'refused-half-a-season': {**SPRING, 'Aut_ch': '0.5'},
    'refused-half-a-cooling-season': {**SPRING, 'Aut_fr': '0.5'},
}

AT_THE_LIMIT = {
    'domain: T_0 + T_air_extrait > 0 -> T_0 + T_air_extrait >= 0': 'Refused either way: the density divides by it.',
    'domain: T_0 + theta_ext > 0 -> T_0 + theta_ext >= 0': 'Refused either way: the density divides by it.',
    'domain: we > -(M_w / M_a) -> we >= -(M_w / M_a)': 'Refused either way: Eq. 131 divides by 1 + ω × Ma/Mw.',
}
