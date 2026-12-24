from samples import pick

GROUP = {'q_spec_souffle': '120', 'q_souffle_cond': '150', 'q_spec_souffle_systems': '120', 'A_cond_souffle': '5', 'Ratfuitevc': '0.25', 'R_souf': '0.6', 'b': '0.9', 'theta_i_fin': '19.5', 'rho_air_souffle_1': '1.25'}


def system(*groups, **changed):
    """One hour of one system, with a list of what differs from GROUP for each group."""
    given = {'Pventbase': '15', 'Pventpointe': '30', 'Cvent_pc': '0', 'i_rafnoc_active': '0', 'P_vent_rafnoc_souf': '0', 'Dugd': ['14'], 'theta_ext': '4', 'theta_an': changed.get('theta_ext', '4'), 'we': '0.005',
             **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **changed}


def draw(rng):
    groups = []
    for index in range(rng.choice([1, 1, 2, 3])):
        # The first group always has air, so that the system has some.
        flow = 0 if index and rng.random() < 0.3 else rng.randint(10, 250)
        leak = 0 if flow == 0 or rng.random() < 0.2 else rng.randint(1, 60)
        groups.append({'q_spec_souffle': flow, 'q_souffle_cond': flow + leak, 'q_spec_souffle_systems': rng.choice([0, flow, flow + rng.randint(1, 90)]),
                       'A_cond_souffle': pick(rng, 0, 15), 'Ratfuitevc': rng.choice(['0', '0.25', '0.5', '1', pick(rng, 0, 1, 2)]),
                       'R_souf': rng.choice(['0', pick(rng, 0, 2, 2)]), 'b': rng.choice(['0', '1', pick(rng, 0, 1, 2)]), 'theta_i_fin': pick(rng, 5, 36), 'rho_air_souffle_1': pick(rng, 1.1, 1.35, 3)})
    outdoors = pick(rng, -15, 38)
    return system(*groups, Pventbase=pick(rng, 0, 60), Pventpointe=pick(rng, 0, 90), Cvent_pc=rng.choice(['0', '0', pick(rng, 0, 40)]), i_rafnoc_active=rng.choice(['0', '1']), P_vent_rafnoc_souf=pick(rng, 0, 200), theta_ext=outdoors, theta_an=rng.choice([outdoors, outdoors, '19', pick(rng, 0, 28)]),
                  we=rng.choice(['0', pick(rng, 0, 0.02, 4)]), Dugd=[rng.choice(['0', '7', '14', '28', '168', pick(rng, 0, 168)]) for _ in range(rng.choice([1, 2, 3]))])


NIGHT = {'q_spec_souffle': '45', 'q_souffle_cond': '48', 'q_spec_souffle_systems': '45', 'A_cond_souffle': '2.5', 'Ratfuitevc': '0.5', 'R_souf': '1.2', 'b': '0.6', 'theta_i_fin': '17', 'rho_air_souffle_1': '1.22'}
NO_AIR = {'q_spec_souffle': '0', 'q_souffle_cond': '0', 'theta_i_fin': '25'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-hour-of-a-house': system({}),
    'summer-hour-outdoors-warmer': system({'theta_i_fin': '26', 'rho_air_souffle_1': '1.14'}, theta_ext='34', we='0.012'),
    'air-from-a-ground-duct': system({}, theta_ext='-5', theta_an='6.5'),
    'ground-duct-with-its-own-fan': system({}, theta_ext='-5', theta_an='6.5', Cvent_pc='12'),
    'ground-duct-with-its-own-fan-for-two-groups': system({}, NIGHT, theta_ext='-5', theta_an='6.5', Cvent_pc='12'),
    'fresh-air-at-19-degrees': system({}, theta_an='19'),
    'three-inlets': system({}, Dugd=['14', '28', '7']),
    'no-high-flow': system({}, Dugd=['0', '0']),
    'high-flow-all-week': system({}, Dugd=['168']),
    'one-power': system({}, Pventpointe='15'),
    'fan-without-power': system({}, Pventbase='0', Pventpointe='0'),
    'extra-flow': system({'q_spec_souffle': '300', 'q_souffle_cond': '318'}, i_rafnoc_active='1', P_vent_rafnoc_souf='95'),
    'extra-flow-at-rest': system({}, P_vent_rafnoc_souf='95'),
    'extra-flow-in-two-groups': system({'q_spec_souffle': '300', 'q_souffle_cond': '318'}, NIGHT, i_rafnoc_active='1', P_vent_rafnoc_souf='95', Dugd=['14', '28']),
    'extra-flow-without-power': system({'q_spec_souffle': '300', 'q_souffle_cond': '318'}, i_rafnoc_active='1'),
    'refused-half-a-status': system({}, i_rafnoc_active='0.5'),
    'refused-negative-power-at-the-extra-flow': system({}, P_vent_rafnoc_souf='-1'),
    'less-power-at-the-high-flow': system({}, Pventpointe='10'),
    'two-groups': system({}, NIGHT, Dugd=['14', '7']),
    'two-groups-and-another-system': system({'q_spec_souffle_systems': '180'}, NIGHT, Dugd=['14', '7']),
    'three-groups': system({}, NIGHT, {'b': '0', 'theta_i_fin': '22', 'q_spec_souffle': '30', 'q_souffle_cond': '32'}),
    'two-groups-with-other-densities': system({'rho_air_souffle_1': '1.31'}, {**NIGHT, 'rho_air_souffle_1': '1.17'}),
    'group-without-air': system({}, NO_AIR),
    'only-leaks-in-one-group': system({}, {'q_spec_souffle': '0', 'q_souffle_cond': '30'}),
    'ducts-in-the-heated-volume': system({'Ratfuitevc': '1', 'q_souffle_cond': '120'}),
    'ducts-all-outside': system({'Ratfuitevc': '0'}),
    'no-ducts': system({'A_cond_souffle': '0', 'q_souffle_cond': '120'}),
    'leaks-only': system({'A_cond_souffle': '0'}),
    'no-leaks': system({'q_souffle_cond': '120'}),
    'ducts-without-insulation': system({'R_souf': '0'}),
    'ducts-outdoors': system({'b': '1'}),
    'surroundings-as-warm-as-the-group': system({'b': '0'}),
    'small-flow-in-long-ducts': system({'q_spec_souffle': '5', 'q_souffle_cond': '12', 'A_cond_souffle': '15', 'R_souf': '0.1'}),
    'dry-air': system({}, we='0'),
    'humidity-just-below-0': system({}, theta_ext='-14', we='-0.0001'),
    'refused-negative-normal-power': system({}, Pventbase='-1'),
    'refused-negative-high-power': system({}, Pventpointe='-1'),
    'refused-negative-power-of-the-ground-duct': system({}, Cvent_pc='-1'),
    'refused-no-inlets': system({}, Dugd=[]),
    'refused-negative-hours': system({}, Dugd=['14', '-1']),
    'refused-more-than-a-week': system({}, Dugd=['169']),
    'refused-air-drawn-out': system({}, {**NIGHT, 'q_spec_souffle': '-5'}),
    'refused-fan-moves-less-than-reaches-the-group': system({'q_souffle_cond': '119'}),
    'refused-no-air-at-all': system(NO_AIR),
    'refused-only-leaks': system({'q_spec_souffle': '0', 'q_souffle_cond': '30'}),
    'refused-no-groups': system(),
    'refused-negative-duct-area': system({'A_cond_souffle': '-1'}),
    'refused-negative-resistance': system({'R_souf': '-0.01'}),
    'refused-share-below-0': system({'Ratfuitevc': '-0.1'}),
    'refused-share-above-1': system({'Ratfuitevc': '1.1'}),
    'refused-b-below-0': system({'b': '-0.1'}),
    'refused-b-above-1': system({'b': '1.1'}),
    'refused-group-at-absolute-zero': system({'theta_i_fin': '-273'}),
    'refused-outdoors-at-absolute-zero': system({}, theta_ext='-273', theta_an='4'),
    'refused-fresh-air-at-absolute-zero': system({}, theta_an='-273'),
    'refused-no-density': system({'rho_air_souffle_1': '0'}),
    'refused-group-without-air-and-density': system({}, {**NO_AIR, 'rho_air_souffle_1': '0'}),
    'refused-impossible-humidity': system({}, we='-0.7'),
}

AT_THE_LIMIT = {
    'domain: count(terminal) > 0 -> count(terminal) >= 0': 'Refused either way: a list without elements has no largest one.',
    'domain: sum_over(group, q_spec_souffle) > 0 -> sum_over(group, q_spec_souffle) >= 0': 'Refused either way: Eq. 644 divides by the sum.',
    'domain: theta_an > -T_0 -> theta_an >= -T_0': 'Refused either way: the density of Eq. 662 divides by the temperature in kelvins.',
    'domain: theta_i_fin > -T_0 -> theta_i_fin >= -T_0': 'Refused either way: the density of Eq. 656 divides by the temperature in kelvins.',
    'domain: we > -(M_w / M_a) -> we >= -(M_w / M_a)': 'Refused either way: the density of Eq. 133 divides by 0.',
}
