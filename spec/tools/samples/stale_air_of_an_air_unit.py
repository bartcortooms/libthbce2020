from decimal import Decimal as D

from samples import pick

GROUP = {'q_m_rep_spec_g': '-0.042', 'q_m_rep_cond_g': '-0.047', 'A_cond_rep': '5', 'Ratfuitevc_rep': '0.25', 'R_rep': '0.6', 'theta_i_fin': '20.5', 'omega_i_fin': '0.007', 'theta_i_moy': '20.9', 'omega_i_end': '0.0074'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    total = sum(D(str({**GROUP, **group}['q_m_rep_cond_g'])) for group in groups)
    given = {'calcul': 'first', 'q_m_rep_cond': str(total), 'Pvent_rep': '19', 'b_et': '0.9', 'theta_ext': '7', **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    groups = []
    still = rng.random() < 0.07
    for _ in range(rng.choice([1, 1, 2, 3])):
        out = 0 if still or rng.random() < 0.2 else rng.randint(5, 300)
        leak = 0 if out == 0 or rng.random() < 0.15 else rng.randint(1, 30)
        groups.append({'q_m_rep_spec_g': str(-out / 1000), 'q_m_rep_cond_g': str(-(out + leak) / 1000), 'A_cond_rep': rng.choice(['0', pick(rng, 0, 40), pick(rng, 0, 40)]), 'Ratfuitevc_rep': rng.choice(['0', '0.25', '1', pick(rng, 0, 1, 2)]),
                       'R_rep': rng.choice(['0', pick(rng, 0, 2, 2)]), 'theta_i_fin': pick(rng, 12, 32), 'omega_i_fin': rng.choice(['0', pick(rng, 0, 0.02, 4)]), 'theta_i_moy': pick(rng, 12, 32), 'omega_i_end': pick(rng, 0, 0.02, 4)})
    given = unit(*groups, calcul=rng.choice(['first', 'second']), Pvent_rep=rng.choice(['0', pick(rng, 0, 300)]), b_et=rng.choice(['0', '1', pick(rng, 0, 1, 2), pick(rng, -1, 2, 2)]), theta_ext=pick(rng, -15, 38))
    if rng.random() < 0.3:   # a unit that recirculates more than its groups give
        given['q_m_rep_cond'] = str(D(given['q_m_rep_cond']) - D(rng.randint(1, 500)) / 1000)
    return given


NOTHING = {'q_m_rep_spec_g': '0', 'q_m_rep_cond_g': '0'}
OTHER = {'q_m_rep_spec_g': '-0.015', 'q_m_rep_cond_g': '-0.02', 'A_cond_rep': '9', 'Ratfuitevc_rep': '0.5', 'theta_i_fin': '25', 'omega_i_fin': '0.009'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-day': unit({}),
    'summer-day': unit({'theta_i_fin': '26', 'omega_i_fin': '0.011'}, theta_ext='34'),
    'two-groups': unit({}, OTHER),
    'second-calculation': unit({}, {**OTHER, 'theta_i_moy': '24.2', 'omega_i_end': '0.0082'}, calcul='second'),
    'refused-mean-below-absolute-zero': unit({'theta_i_moy': '-273'}),
    'refused-less-than-no-air-at-the-end': unit({'omega_i_end': '-1'}),
    'more-air-recirculated-than-the-groups-give': unit({}, OTHER, q_m_rep_cond='-0.09'),
    'no-outlets-but-recirculated-air': unit(NOTHING, q_m_rep_cond='-0.05'),
    'refused-less-air-in-the-fan-than-in-the-ducts': unit({}, q_m_rep_cond='-0.046'),
    'one-group-without-outlets': unit({}, {**NOTHING, 'theta_i_fin': '17', 'omega_i_fin': '0.004'}),
    'unit-that-stands-still': unit(NOTHING, {**NOTHING, 'theta_i_fin': '16', 'omega_i_fin': '0.004'}, Pvent_rep='0'),
    'unit-that-stands-still-and-uses-power': unit(NOTHING, {**NOTHING, 'theta_i_fin': '16', 'omega_i_fin': '0.004'}),
    'ducts-in-the-rooms': unit({'Ratfuitevc_rep': '1', 'q_m_rep_cond_g': '-0.042'}),
    'bare-ducts-outdoors': unit({'Ratfuitevc_rep': '0', 'R_rep': '0'}, b_et='1'),
    'ducts-as-warm-as-the-rooms': unit({}, b_et='0'),
    'no-ducts': unit({'A_cond_rep': '0'}),
    'refused-no-group': unit(),
    'refused-extraction-with-the-wrong-sign': unit({'q_m_rep_spec_g': '0.01'}),
    'refused-fan-draws-less-than-the-rooms-give': unit({'q_m_rep_cond_g': '-0.04'}),
    'refused-negative-power': unit({}, Pvent_rep='-1'),
    **{f'refused-negative-{name}': unit({name: '-0.01'}) for name in ('A_cond_rep', 'R_rep', 'Ratfuitevc_rep')},
    'refused-share-above-1': unit({'Ratfuitevc_rep': '1.1'}),
    'buffer-space-cooled-below-outdoors': unit({}, b_et='1.4'),
    'buffer-space-warmed-by-the-sun': unit({}, b_et='-0.3'),
    'fan-at-its-lowest-flow': unit({'q_m_rep_spec_g': '-0.000001', 'q_m_rep_cond_g': '-0.000001'}, Pvent_rep='1'),
    'fan-below-its-lowest-flow': unit({'q_m_rep_spec_g': '-0.0000009', 'q_m_rep_cond_g': '-0.0000009'}, Pvent_rep='1'),
    'refused-no-air-but-water': unit({'omega_i_fin': '-1'}),
    'refused-outdoors-at-absolute-zero': unit({}, theta_ext='-273'),
    'refused-rooms-at-absolute-zero': unit({'theta_i_fin': '-273'}),
}

AT_THE_LIMIT = {
    'domain: count(group) > 0 -> count(group) >= 0': 'Refused either way: the mean of no group divides by 0.',
    'domain: theta_lnc > -T_0 -> theta_lnc >= -T_0': 'The temperature is a sum of two products, so rounding decides at the limit itself, and a test there would not be fair.',
}
