from samples import pick

GROUP = {'theta_lnc': '8', 'q_m_sou_cond_g': '0.0457', 'q_m_sou_spec_g': '0.0403', 'q_spec_souffle': '120', 'q_souffle_max': '150', 'A_cond_souffle': '6', 'Ratfuitevc_souffle': '0.4', 'R_sou': '1.2'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    given = {'theta_souf3': '19.1', 'omega_souf3': '0.005', 'Pvent_rep': '19', 'Pvent_sou': '23', 'W_ech': '12', 'W_aux_adiab': '0', 'W_aux_chaudHR': '0', 'W_elec_PH_S': '0', **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    groups = []
    still = rng.random() < 0.07
    for _ in range(rng.choice([1, 1, 2, 3])):
        spec = 0 if still or rng.random() < 0.2 else rng.randint(5, 300)
        leak = 0 if spec == 0 or rng.random() < 0.15 else rng.randint(1, 30)
        groups.append({'theta_lnc': pick(rng, -15, 38), 'q_m_sou_cond_g': (spec + leak) / 1000, 'q_m_sou_spec_g': spec / 1000, 'q_spec_souffle': spec * 3, 'q_souffle_max': rng.randint(1, 900) if spec or still else 0, 'A_cond_souffle': rng.choice(['0', pick(rng, 0, 40), pick(rng, 0, 40)]),
                       'Ratfuitevc_souffle': rng.choice(['0', '0.25', '1', pick(rng, 0, 1, 2)]), 'R_sou': rng.choice(['0', pick(rng, 0, 2, 2)])})
    return unit(*groups, theta_souf3=pick(rng, -10, 40), omega_souf3=pick(rng, 0, 0.016, 4), **{name: rng.choice(['0', pick(rng, 0, 300)]) for name in ('Pvent_rep', 'Pvent_sou', 'W_ech', 'W_aux_adiab', 'W_aux_chaudHR', 'W_elec_PH_S')})


NOTHING = {'q_m_sou_cond_g': '0', 'q_m_sou_spec_g': '0', 'q_spec_souffle': '0'}
OTHER = {'theta_lnc': '10', 'q_m_sou_cond_g': '0.02', 'q_m_sou_spec_g': '0.02', 'q_spec_souffle': '60', 'q_souffle_max': '90', 'R_sou': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-day': unit({}),
    'two-groups': unit({}, OTHER),
    'one-group-without-inlets': unit({}, NOTHING),
    'all-kinds-of-electricity': unit({}, OTHER, W_aux_adiab='70', W_aux_chaudHR='30', W_elec_PH_S='200'),
    'unit-that-stands-still': unit(NOTHING, NOTHING, Pvent_rep='0', Pvent_sou='0', W_ech='0'),
    'unit-that-stands-still-and-uses-power': unit(NOTHING, {**NOTHING, 'q_souffle_max': '450'}, {**NOTHING, 'q_souffle_max': '0'}),
    'refused-unit-without-any-inlets': unit({**NOTHING, 'q_souffle_max': '0'}),
    'ducts-in-the-rooms': unit({'Ratfuitevc_souffle': '1'}),
    'bare-ducts-outdoors': unit({'Ratfuitevc_souffle': '0', 'R_sou': '0', 'theta_lnc': '-5'}),
    'no-ducts': unit({'A_cond_souffle': '0'}),
    'ducts-in-a-hot-attic': unit({'theta_lnc': '38'}, theta_souf3='24', omega_souf3='0.012'),
    'humidity-just-below-0': unit({}, omega_souf3='-0.0001'),
    'refused-no-group': unit(),
    'refused-fan-blows-less-than-the-rooms-get': unit({'q_m_sou_cond_g': '0.04'}),
    'refused-supply-with-the-wrong-sign': unit({'q_m_sou_spec_g': '-0.01'}),
    **{f'refused-negative-{name}': unit({name: '-0.01'}) for name in ('q_spec_souffle', 'q_souffle_max', 'A_cond_souffle', 'R_sou', 'Ratfuitevc_souffle')},
    'refused-share-above-1': unit({'Ratfuitevc_souffle': '1.1'}),
    'refused-air-at-absolute-zero': unit({}, theta_souf3='-273'),
    'refused-surroundings-at-absolute-zero': unit({'theta_lnc': '-273'}),
    'refused-impossible-humidity': unit({}, omega_souf3='-0.7'),
    **{f'refused-negative-{name}': unit({}, **{name: '-1'}) for name in ('Pvent_rep', 'Pvent_sou', 'W_ech', 'W_aux_adiab', 'W_aux_chaudHR', 'W_elec_PH_S')},
}

AT_THE_LIMIT = {
    'domain: count(group) > 0 -> count(group) >= 0': 'Refused either way: a list without groups has no highest flow either.',
    'domain: sum_over(group, q_m_sou_cond_g) > 0 -> sum_over(group, q_m_sou_cond_g) >= 0': 'Refused either way: the share of a group divides by 0.',
    'domain: sum_over(group, q_souffle_max) > 0 -> sum_over(group, q_souffle_max) >= 0': 'Refused either way: the share of a group divides by 0.',
    'domain: omega_souf3 > -(M_w / M_a) -> omega_souf3 >= -(M_w / M_a)': 'Refused either way: the density divides by 0.',
}
