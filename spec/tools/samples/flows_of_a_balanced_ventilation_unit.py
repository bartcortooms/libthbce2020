from samples import pick

GROUP = {'q_spec_repris': '-125', 'q_repris_cond': '-140', 'q_spec_souffle': '120', 'q_souffle_cond': '136', 'theta_i_fin': '20.5', 'omega_i_fin': '0.007', 'rho_air_souffle_1': '1.21'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    given = {'usage': 'home', 'Dugd': ['14'], 'Pvent_base_rep': '18', 'Pvent_pointe_rep': '35', 'Pvent_base_sou': '21', 'Pvent_pointe_sou': '42', 'Pvent_occ_rep': '0', 'Pvent_inocc_rep': '0', 'Pvent_occ_sou': '0', 'Pvent_inocc_sou': '0',
             'I_vent': '1', 'i_rafnoc_active': '0', 'P_vent_rafnoc_rep': '0', 'P_vent_rafnoc_souf': '0',
             **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: value if isinstance(value, list) else str(value) for name, value in changed.items()}}


def office(*groups, **changed):
    return unit(*groups, **{'usage': 'other', 'Dugd': [], 'Pvent_base_rep': '0', 'Pvent_pointe_rep': '0', 'Pvent_base_sou': '0', 'Pvent_pointe_sou': '0',
                            'Pvent_occ_rep': '110', 'Pvent_inocc_rep': '12', 'Pvent_occ_sou': '130', 'Pvent_inocc_sou': '15', **changed})


def draw(rng):
    groups = []
    still = rng.random() < 0.07
    for _ in range(rng.choice([1, 1, 2, 3])):
        out, supply = (0 if still or rng.random() < 0.15 else rng.randint(20, 900) for _ in range(2))
        out_leak, supply_leak = (0 if flow == 0 or rng.random() < 0.15 else rng.randint(1, 90) for flow in (out, supply))
        groups.append({'q_spec_repris': -out, 'q_repris_cond': -out - out_leak, 'q_spec_souffle': supply, 'q_souffle_cond': supply + supply_leak,
                       'theta_i_fin': pick(rng, 12, 32), 'omega_i_fin': rng.choice(['0', pick(rng, 0, 0.02, 4)]), 'rho_air_souffle_1': pick(rng, 1.1, 1.3, 2)})
    powers = {name: rng.choice(['0', pick(rng, 0, 300), pick(rng, 0, 300)]) for name in ('Pvent_base_rep', 'Pvent_pointe_rep', 'Pvent_base_sou', 'Pvent_pointe_sou', 'Pvent_occ_rep', 'Pvent_inocc_rep', 'Pvent_occ_sou', 'Pvent_inocc_sou', 'P_vent_rafnoc_rep', 'P_vent_rafnoc_souf')}
    return unit(*groups, usage=rng.choice(['home', 'other']), Dugd=[rng.choice(['0', '7', '14', '168', pick(rng, 0, 168)]) for _ in range(rng.choice([1, 2, 3]))],
                I_vent=rng.choice(['0', '1', '1', pick(rng, 0, 1, 1)]), i_rafnoc_active=rng.choice(['0', '0', '0', '1']), **powers)


KITCHEN = {'q_spec_souffle': '0', 'q_souffle_cond': '0', 'theta_i_fin': '22', 'omega_i_fin': '0.011'}
BEDROOMS = {'q_spec_repris': '0', 'q_repris_cond': '0', 'theta_i_fin': '18', 'omega_i_fin': '0.008'}
STILL = {**KITCHEN, **BEDROOMS}
FASTER = {'i_rafnoc_active': '1', 'P_vent_rafnoc_rep': '95', 'P_vent_rafnoc_souf': '110'}
POWERS = ('Pvent_base_rep', 'Pvent_pointe_rep', 'Pvent_base_sou', 'Pvent_pointe_sou', 'Pvent_occ_rep', 'Pvent_inocc_rep', 'Pvent_occ_sou', 'Pvent_inocc_sou', 'P_vent_rafnoc_rep', 'P_vent_rafnoc_souf')

# Cases chosen for a reason. The name says which.
NAMED = {
    'home': unit({}),
    'home-in-an-empty-hour': unit({}, I_vent='0'),
    'home-with-two-groups': unit(KITCHEN, BEDROOMS),
    'outlets-with-different-hours': unit({}, Dugd=['7', '28', '14']),
    'fans-at-the-high-flow-all-week': unit({}, Dugd=['14', '168']),
    'constant-flow': unit({}, Dugd=['0']),
    'home-with-stronger-ventilation': unit({'q_spec_repris': '-300', 'q_repris_cond': '-315', 'q_spec_souffle': '280', 'q_souffle_cond': '296'}, **FASTER),
    'office-with-people': office({}),
    'office-without-people': office({'q_spec_repris': '-20', 'q_repris_cond': '-24', 'q_spec_souffle': '18', 'q_souffle_cond': '23'}, I_vent='0'),
    'office-that-stands-still': office(STILL, STILL, I_vent='0', Pvent_inocc_rep='0', Pvent_inocc_sou='0'),
    'office-that-stands-still-and-uses-power': office(STILL, I_vent='0'),
    'shop-with-a-share-of-people': office({}, I_vent='0.5'),
    'shop-with-few-people': office({}, I_vent='0.1'),
    'office-with-stronger-ventilation-at-night': office({}, I_vent='0', **FASTER),
    'extraction-only': office(KITCHEN),
    'supply-only': office(BEDROOMS),
    'no-leaks': unit({'q_repris_cond': '-125', 'q_souffle_cond': '120'}),
    'dry-rooms-at-20-degrees': unit({'theta_i_fin': '20', 'omega_i_fin': '0'}),
    'very-humid-rooms': unit({'theta_i_fin': '29', 'omega_i_fin': '0.02'}),
    'refused-no-group': unit(),
    'refused-home-without-terminals': unit({}, Dugd=[]),
    'refused-negative-hours': unit({}, Dugd=['14', '-1']),
    'refused-more-than-a-week': unit({}, Dugd=['169']),
    'refused-extraction-with-the-wrong-sign': unit({'q_spec_repris': '5'}),
    'refused-fan-draws-less-than-the-rooms-give': unit({'q_repris_cond': '-100'}),
    'refused-supply-with-the-wrong-sign': unit({'q_spec_souffle': '-5'}),
    'refused-fan-blows-less-than-the-rooms-get': unit({'q_souffle_cond': '100'}),
    **{f'refused-negative-{name}': unit({}, **{name: '-1'}) for name in POWERS},
    'refused-negative-share-of-people': office({}, I_vent='-0.1'),
    'refused-share-of-people-above-1': office({}, I_vent='1.1'),
    'refused-half-a-status': unit({}, i_rafnoc_active='0.5'),
    'refused-rooms-below-absolute-zero': unit({'theta_i_fin': '-274'}),
    'refused-impossible-humidity': unit({'omega_i_fin': '-0.7'}),
    'refused-air-without-density': unit({'rho_air_souffle_1': '0'}),
}

AT_THE_LIMIT = {
    'domain: count(terminal) > 0 -> count(terminal) >= 0': 'Refused either way: there is no largest of nothing.',
    'domain: theta_i_fin > -T_0 -> theta_i_fin >= -T_0': 'Refused either way: the density divides by the temperature in kelvins.',
    'domain: omega_i_fin > -(M_w / M_a) -> omega_i_fin >= -(M_w / M_a)': 'Refused either way: the density divides by 0.',
}
