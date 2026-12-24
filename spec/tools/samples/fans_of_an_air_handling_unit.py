from samples import pick

GROUP = {'q_m_rep_cond_g': '-0.9', 'q_repCH_cond': '-4050', 'q_repZN_cond': '-1350', 'q_m_sou_cond_g': '0.85', 'q_souCH_cond': '4000', 'q_souZN_cond': '1300', 'rho_i_fin': '1.18', 'rho_air_souffle_1': '1.22'}
POWERS = {'Pvent_rep_CH': '1500', 'Pvent_rep_ZN_occ': '300', 'Pvent_rep_ZN_inocc': '80', 'P_vent_rafnoc_rep': '2200', 'Pvent_sou_CH': '1900', 'Pvent_sou_ZN_occ': '400', 'Pvent_sou_ZN_inocc': '90', 'P_vent_rafnoc_souf': '2600'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    given = {'type_centrale': '4', 'in_use': '1', 'regle': '1', 'i_rafnoc_active': '0', **POWERS, **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    kind = rng.choice(['2', '3', '4', '4', '4', '4'])
    groups = []
    part = rng.choice([0, 1, rng.random(), rng.random(), rng.random()])
    for _ in range(rng.choice([1, 2, 2, 3])):
        group = {'rho_i_fin': pick(rng, 1.12, 1.24, 3), 'rho_air_souffle_1': pick(rng, 1.12, 1.28, 3)}
        for side, sign, density in (('rep', -1, 'rho_i_fin'), ('sou', 1, 'rho_air_souffle_1')):
            active = 0 if rng.random() < 0.15 else rng.randint(100, 9000)
            neutral = rng.randint(0, active)
            flow = (neutral + part * (active - neutral)) * float(group[density]) / 3600
            group.update({f'q_{side}CH_cond': str(sign * active), f'q_{side}ZN_cond': str(sign * neutral), f'q_m_{side}_cond_g': f'{sign * flow:.12f}' if flow else '0'})
        groups.append(group)
    use = rng.choice(['0', '1', '1', '1'])
    extra = rng.choice(['0'] * 9 + ['1'])
    return unit(*groups, type_centrale=kind, in_use=use, regle=rng.choice(['0', '1', '1']) if kind == '4' and use == '1' and extra == '0' else '0', i_rafnoc_active=extra, **{name: rng.choice(['0', pick(rng, 0, 5000)]) for name in POWERS})


OTHER = {'q_m_rep_cond_g': '-0.2', 'q_repCH_cond': '-1000', 'q_repZN_cond': '-300', 'q_m_sou_cond_g': '0.3', 'q_souCH_cond': '1100', 'q_souZN_cond': '280', 'rho_i_fin': '1.16', 'rho_air_souffle_1': '1.2'}
CLOSED = {'q_m_rep_cond_g': '0', 'q_repCH_cond': '0', 'q_repZN_cond': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'steered': unit({}, OTHER),
    'steered-at-the-active-flow': unit({'q_m_rep_cond_g': '-1.3275', 'q_m_sou_cond_g': '1.35555555555555'}),
    'steered-at-the-neutral-flow': unit({'q_m_rep_cond_g': '-0.4425', 'q_souZN_cond': '1220', 'q_m_sou_cond_g': '0.413444444444444'}),
    'one-group-above-its-active-flow': unit({}, {**OTHER, 'q_m_rep_cond_g': '-0.35', 'q_m_sou_cond_g': '0.4'}),
    'variable-flow-that-is-not-steered': unit({}, OTHER, regle='0'),
    'variable-flow-at-rest': unit({}, regle='0', in_use='0'),
    'constant-flow-in-use': unit({}, regle='0', type_centrale='2'),
    'constant-flow-at-rest': unit({}, regle='0', type_centrale='2', in_use='0'),
    'constant-flow-that-follows-the-need-in-use': unit({}, regle='0', type_centrale='3'),
    'constant-flow-that-follows-the-need-at-rest': unit({}, regle='0', type_centrale='3', in_use='0'),
    'stronger-ventilation': unit({}, regle='0', i_rafnoc_active='1'),
    'stronger-ventilation-at-rest': unit({}, regle='0', i_rafnoc_active='1', in_use='0', type_centrale='2'),
    'no-outlets': unit(CLOSED, {**OTHER, **CLOSED}),
    'one-group-without-outlets': unit({}, {**OTHER, **CLOSED}),
    'two-equal-flows': unit({'q_souZN_cond': '4000', 'q_repZN_cond': '-4050', 'q_m_rep_cond_g': '-1.3275', 'q_m_sou_cond_g': '1.35555555555555'}),
    'refused-more-supply-than-the-active-flow': unit({'q_m_sou_cond_g': '1.36'}),
    'refused-less-supply-than-the-neutral-flow': unit({'q_m_sou_cond_g': '0.44'}),
    'refused-more-extraction-than-the-active-flow': unit({'q_m_rep_cond_g': '-1.33'}),
    'refused-less-extraction-than-the-neutral-flow': unit({'q_m_rep_cond_g': '-0.44'}),
    'other-flow-that-is-not-steered': unit({'q_m_rep_cond_g': '-0.2', 'q_m_sou_cond_g': '2'}, regle='0'),
    'refused-no-group': unit(),
    'refused-in-use-by-half': unit({}, in_use='0.5', regle='0'),
    'refused-stronger-ventilation-by-half': unit({}, i_rafnoc_active='0.5'),
    'refused-steered-with-a-constant-flow': unit({}, type_centrale='3'),
    'refused-steered-at-rest': unit({}, in_use='0'),
    'refused-steered-by-half': unit({}, regle='0.5'),
    **{f'refused-negative-{name}': unit({}, **{name: '-1'}) for name in POWERS},
    'refused-supply-with-the-wrong-sign': unit({'q_m_sou_cond_g': '-0.1'}),
    'refused-extraction-with-the-wrong-sign': unit({'q_m_rep_cond_g': '0.1'}),
    'refused-negative-neutral-supply': unit({'q_souZN_cond': '-10'}),
    'refused-neutral-extraction-with-the-wrong-sign': unit({'q_repZN_cond': '10'}),
    'refused-more-supply-at-rest': unit({'q_souZN_cond': '5000'}),
    'refused-more-extraction-at-rest': unit({'q_repZN_cond': '-5000'}),
    'constant-flow-with-more-air-at-rest': unit({'q_souZN_cond': '5000', 'q_repZN_cond': '-5000'}, regle='0', type_centrale='2'),
    'refused-air-of-the-rooms-without-weight': unit({'rho_i_fin': '0'}),
    'refused-supplied-air-without-weight': unit({'rho_air_souffle_1': '0'}),
}

AT_THE_LIMIT = {
    'domain: rho_i_fin > 0 -> rho_i_fin >= 0': 'Refused either way: the volume divides by 0.',
    'domain: rho_air_souffle_1 > 0 -> rho_air_souffle_1 >= 0': 'Refused either way: the volume divides by 0.',
}
