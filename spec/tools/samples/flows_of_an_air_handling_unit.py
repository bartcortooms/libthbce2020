from samples import pick

SIZES = {'q_souCH_cond': 4000, 'q_spec_souCH': 3900, 'q_souZN_cond': 1300, 'q_spec_souZN': 1200, 'q_sou_rafnoc_cond': 6000, 'q_spec_sou_rafnoc': 5900,
         'q_repCH_cond': -4050, 'q_spec_repCH': -3900, 'q_repZN_cond': -1350, 'q_spec_repZN': -1200, 'q_rep_rafnoc_cond': -6050, 'q_spec_rep_rafnoc': -5900}
GROUP = {**{name: str(size) for name, size in SIZES.items()}, 'theta_i_fin': '24', 'omega_i_fin': '0.009', 'rho_air_souffle_1': '1.22', 'q_m_sou_cond_1': '0.8', 'q_m_rep_cond_1': '-0.9'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    given = {'type_centrale': '2', 'in_use': '1', 'theta_s': '24', 'theta_s_1': '23.5', 'type_ete': 'none', 'Aut_adiab': '0', 'theta_i_base': '23', 'delta_i1': '2', 'delta_i2': '1', 'i_rafnoc_active': '0',
             **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def flows(rng, still):
    """The volumes of one group on both sides."""
    group = {}
    for side, sign in (('sou', 1), ('rep', -1)):
        active = 0 if rng.random() < 0.12 else rng.randint(200, 9000)
        neutral = 0 if still or active == 0 else rng.randint(0, active)
        leak, inside = rng.randint(0, 200), rng.randint(0, 100)
        for mode, flow in (('CH', active), ('ZN', neutral), ('_rafnoc', rng.randint(0, 9000))):
            some = 1 if flow else 0
            group[f'q_{side}{mode}_cond'] = str(sign * (flow + some * (leak + inside)))
            group[f'q_spec_{side}{mode}'] = str(sign * (flow + some * inside))
    return group


def draw(rng):
    groups = []
    still = rng.random() < 0.15
    for _ in range(rng.choice([1, 2, 2, 3])):
        groups.append({**flows(rng, still), 'theta_i_fin': pick(rng, 14, 32), 'omega_i_fin': rng.choice(['0', pick(rng, 0, 0.02, 4)]), 'rho_air_souffle_1': pick(rng, 1.12, 1.28, 3),
                       'q_m_sou_cond_1': rng.choice(['0', pick(rng, 0, 3, 3)]), 'q_m_rep_cond_1': rng.choice(['0', f'-{pick(rng, 0.01, 3, 3)}'])})
    way = rng.choice(['none', 'direct', 'indirect', 'direct', 'indirect'])
    warm = pick(rng, 21, 30)
    return unit(*groups, type_centrale=rng.choice(['2', '3', '4', '4', '4', '4']), in_use=rng.choice(['0', '1', '1', '1']), theta_s=warm, theta_s_1=rng.choice([warm, pick(rng, 21, 30), pick(rng, 21, 30)]), type_ete=way,
                Aut_adiab=rng.choice(['0', '1', '1', '1']), theta_i_base=rng.choice([20, 22, 23, 24]), delta_i1=rng.choice(['0', pick(rng, 0, 4), pick(rng, 0, 4)]),
                delta_i2=rng.choice(['0', pick(rng, 0, 4), pick(rng, 0, 4)]), i_rafnoc_active=rng.choice(['0'] * 9 + ['1']))


SMALL = {**{name: str(size / 4) for name, size in SIZES.items()}, 'theta_i_fin': '26', 'q_m_sou_cond_1': '0.2', 'q_m_rep_cond_1': '-0.22'}
CLOSED = {'q_souZN_cond': '0', 'q_spec_souZN': '0', 'q_repZN_cond': '0', 'q_spec_repZN': '0'}


def steered(theta, before, *groups, **changed):
    """A unit of type 4 that cools with water. The limits are 23, 24, 25 and 26 °C."""
    return unit(*(groups or ({}, SMALL)), **{'type_centrale': '4', 'type_ete': 'direct', 'Aut_adiab': '1', 'theta_s': theta, 'theta_s_1': before, **changed})


# Cases chosen for a reason. The name says which.
NAMED = {
    'constant-flow-in-use': unit({}, SMALL),
    'constant-flow-at-rest': unit({}, SMALL, in_use='0'),
    'constant-flow-that-follows-the-need-in-use': unit({}, SMALL, type_centrale='3'),
    'constant-flow-that-follows-the-need-at-rest': unit({}, type_centrale='3', in_use='0'),
    'constant-flow-with-evaporative-cooling': unit({}, SMALL, type_ete='direct', Aut_adiab='1', theta_s='25.5'),
    'variable-flow': unit({}, SMALL, type_centrale='4'),
    'variable-flow-with-the-water-off': unit({}, type_centrale='4', type_ete='indirect', theta_s='30'),
    'unit-switched-off-at-night': unit(CLOSED, in_use='0'),
    'stronger-ventilation': unit({}, SMALL, i_rafnoc_active='1'),
    'stronger-ventilation-before-the-water': steered('30', '29', i_rafnoc_active='1'),
    'warming-below-the-first-limit': steered('24.5', '24'),
    'warming-between-the-limits': steered('25.5', '25'),
    'warming-with-a-large-flow-before': steered('25.2', '25', {'q_m_sou_cond_1': '1.3', 'q_m_rep_cond_1': '-1.3'}),
    'as-warm-as-before': steered('25.5', '25.5'),
    'above-the-upper-limit': steered('27', '28'),
    'cooling-above-the-third-limit': steered('24.5', '25'),
    'cooling-between-the-limits': steered('23.4', '24', {'q_m_sou_cond_1': '1.2', 'q_m_rep_cond_1': '-1.2'}),
    'cooling-with-a-small-flow-before': steered('23.8', '24', {'q_m_sou_cond_1': '0.5', 'q_m_rep_cond_1': '-0.5'}),
    'at-the-base': steered('23', '22'),
    'exactly-at-the-first-limit': steered('25', '24'),
    'exactly-at-the-second-limit': steered('26', '25'),
    'exactly-at-the-third-limit': steered('24', '25'),
    'morning-after-a-night-without-air': steered('24.5', '24.6', {'q_m_sou_cond_1': '0', 'q_m_rep_cond_1': '0'}),
    'after-stronger-ventilation': steered('24.5', '25', {'q_m_sou_cond_1': '2.1', 'q_m_rep_cond_1': '-2.1'}),
    'steered-but-nobody-there': steered('25.5', '25', in_use='0'),
    'base-below-22': steered('24.5', '24', theta_i_base='19'),
    'no-widths': steered('23.5', '23', delta_i1='0', delta_i2='0'),
    'no-widths-cooling': steered('23.5', '24', delta_i1='0', delta_i2='0'),
    'indirect-way': steered('25.5', '25', type_ete='indirect'),
    'group-without-outlets': steered('25.5', '25', {}, {**SMALL, **{name: '0' for name in SIZES if 'rep' in name}}),
    'refused-no-group': unit(),
    'refused-in-use-by-half': unit({}, in_use='0.5'),
    'refused-water-by-half': unit({}, type_ete='direct', Aut_adiab='0.5'),
    'refused-stronger-ventilation-by-half': unit({}, i_rafnoc_active='0.5'),
    'evaporation-allowed-in-a-unit-without-water': unit({}, type_centrale='4', Aut_adiab='1', theta_s='27'),
    'refused-negative-first-width': unit({}, delta_i1='-1'),
    'refused-negative-second-width': unit({}, delta_i2='-1'),
    **{f'refused-wrong-sign-{name}': unit({name: str(-size / 1000)}) for name, size in SIZES.items() if 'spec' in name},
    **{f'refused-fan-moves-less-{name}': unit({name: str(size / 1.5)}) for name, size in SIZES.items() if 'cond' in name},
    'refused-variable-flow-with-more-supply-at-rest': unit({'q_souZN_cond': '5000', 'q_spec_souZN': '4900'}, type_centrale='4'),
    'refused-variable-flow-with-more-extraction-at-rest': unit({'q_repZN_cond': '-5000', 'q_spec_repZN': '-4900'}, type_centrale='4'),
    'constant-flow-with-more-air-at-rest': unit({'q_souZN_cond': '5000', 'q_spec_souZN': '4900', 'q_repZN_cond': '-5000', 'q_spec_repZN': '-4900'}, in_use='0'),
    'refused-supply-before-with-the-wrong-sign': unit({'q_m_sou_cond_1': '-0.1'}),
    'refused-extraction-before-with-the-wrong-sign': unit({'q_m_rep_cond_1': '0.1'}),
    'refused-rooms-at-absolute-zero': unit({'theta_i_fin': '-273'}),
    'refused-no-air-but-water': unit({'omega_i_fin': '-1'}),
    'refused-air-without-weight': unit({'rho_air_souffle_1': '0'}),
}

AT_THE_LIMIT = {
    'q_m_sou_regle_g: theta_s <= theta_hum_1 -> theta_s < theta_hum_1': 'No difference: at this temperature the straight line begins at the neutral flow, and the flow that is kept is not smaller.',
    'q_m_sou_regle_g: theta_s >= theta_hum_3 -> theta_s > theta_hum_3': 'No difference: at this temperature the straight line ends at the active flow, and the flow that is kept is not larger.',
    'q_m_rep_regle_g: theta_s <= theta_hum_1 -> theta_s < theta_hum_1': 'No difference: at this temperature the straight line begins at the neutral flow, and the flow that is kept is not smaller.',
    'q_m_rep_regle_g: theta_s >= theta_hum_3 -> theta_s > theta_hum_3': 'No difference: at this temperature the straight line ends at the active flow, and the flow that is kept is not larger.',
    'domain: theta_i_fin > -T_0 -> theta_i_fin >= -T_0': 'Refused either way: the density divides by 0.',
    'domain: omega_i_fin > -(M_w / M_a) -> omega_i_fin >= -(M_w / M_a)': 'Refused either way: the density divides by 0.',
    'domain: rho_air_souffle_1 > 0 -> rho_air_souffle_1 >= 0': 'Refused either way: the volume divides by 0.',
}
