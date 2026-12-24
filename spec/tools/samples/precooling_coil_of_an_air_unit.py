from samples import pick

UNIT = {'theta_souf2': '27.6', 'omega_souf2': '0.0135', 'q_m_sou_cond': '0.9', 'theta_ext': '29', 'Aut_fr': '1', 'i_rafnoc_active': '0', 'T_ex_prefroid': '22', 'T_cons_prefroid': '18', 'theta_dim_fr': '9', 'Is_prechaud': '0', 'T_ex_prechaud': '0'}


def unit(**changed):
    return {**UNIT, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    fluid = float(pick(rng, 4, 14))
    coil = rng.choice(['0', '1'])
    above = float(pick(rng, 14, 24))
    return unit(theta_souf2=rng.choice([pick(rng, 18, 36), pick(rng, 18, 36), pick(rng, 5, 20)]), omega_souf2=rng.choice([pick(rng, 0.004, 0.018, 4), pick(rng, 0.006, 0.02, 4)]), q_m_sou_cond=rng.choice(['0', pick(rng, 0.02, 6, 2), pick(rng, 0.02, 6, 2), pick(rng, 0.02, 6, 2)]),
                theta_ext=pick(rng, 14, 36), Aut_fr=rng.choice(['0', '1', '1', '1', '1']), i_rafnoc_active=rng.choice(['0', '0', '0', '0', '0', '1']), T_ex_prefroid=above, T_cons_prefroid=round(fluid + 2 + rng.choice([0, rng.uniform(0, 8), rng.uniform(0, 8)]), 1),
                theta_dim_fr=fluid, Is_prechaud=coil, T_ex_prechaud=round(above - rng.uniform(0.1, 9), 1))


# Cases chosen for a reason. The name says which.
NAMED = {
    'cold-and-dry': unit(),
    'coil-that-stays-dry': unit(omega_souf2='0.0065'),
    'coil-as-warm-as-the-air-that-leaves': unit(T_cons_prefroid='11'),
    'not-hot-enough-outdoors': unit(theta_ext='21'),
    'outdoors-at-the-limit': unit(theta_ext='22'),
    'air-already-cold-enough': unit(theta_souf2='17'),
    'air-as-cold-as-the-coil': unit(theta_souf2='11'),
    'air-colder-than-the-coil': unit(theta_souf2='10', omega_souf2='0.0095'),
    'not-the-cooling-season': unit(Aut_fr='0'),
    'stronger-ventilation': unit(i_rafnoc_active='1'),
    'no-air': unit(q_m_sou_cond='0'),
    'with-a-preheating-coil': unit(Is_prechaud='1', T_ex_prechaud='14'),
    'refused-both-coils-at-once': unit(Is_prechaud='1', T_ex_prechaud='22'),
    'refused-coil-warmer-than-the-air-should-be': unit(T_cons_prefroid='10.9'),
    'refused-negative-flow': unit(q_m_sou_cond='-0.1'),
    'refused-half-a-season': unit(Aut_fr='0.5'),
    'refused-half-a-status': unit(i_rafnoc_active='0.5'),
    'refused-ice': unit(theta_dim_fr='-1'),
    'air-with-less-than-no-water': unit(omega_souf2='-0.0005'),
    'fluid-at-zero': unit(theta_dim_fr='0'),
}

AT_THE_LIMIT = {}
