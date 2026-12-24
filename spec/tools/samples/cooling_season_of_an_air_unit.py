from samples import pick

GROUP = {'Is_climatise': '1', 'Aut_fr_pro': '1', 'theta_i_fin': '25.5', 'omega_i_fin': '0.010'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    given = {'Aut_fr_eff': '1', 'theta_i_moy': '25.4', 'theta_i_base': '23', 'i_rafnoc_active': '0', 'type_ete': 'direct', 'Is_prefroid': '0', **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    groups = [{'Is_climatise': rng.choice(['0', '0', '1']), 'Aut_fr_pro': rng.choice(['0', '1']), 'theta_i_fin': pick(rng, 18, 32), 'omega_i_fin': pick(rng, 0.004, 0.02, 4)} for _ in range(rng.choice([1, 1, 2, 3]))]
    if rng.random() < 0.4:
        for group in groups:
            group['Is_climatise'] = '0'
    cooled = any(group['Is_climatise'] == '1' for group in groups)
    kind = rng.choice(['none', 'direct', 'direct', 'indirect', 'indirect'])
    return unit(*groups, Aut_fr_eff=rng.choice(['0', '1', '1']), theta_i_moy=pick(rng, 19, 31), theta_i_base=rng.choice(['22', '20', pick(rng, 18, 27)]), i_rafnoc_active=rng.choice(['0', '0', '0', '1']), type_ete=kind,
                Is_prefroid=rng.choice(['0', '1']) if kind == 'none' and cooled else '0')


PLAIN = {'Is_climatise': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'water-in-the-supply-air': unit({}),
    'water-in-the-stale-air': unit({}, type_ete='indirect'),
    'no-water': unit({}, type_ete='none'),
    'precooling-coil': unit({}, type_ete='none', Is_prefroid='1'),
    'no-group-is-cooled': unit(PLAIN, Aut_fr_eff='0'),
    'no-group-is-cooled-nor-in-its-season': unit({**PLAIN, 'Aut_fr_pro': '0'}),
    'one-of-two-groups-is-cooled': unit({}, {**PLAIN, 'Aut_fr_pro': '1'}, Aut_fr_eff='0'),
    'one-of-two-groups-in-its-season': unit(PLAIN, {**PLAIN, 'Aut_fr_pro': '0'}, Aut_fr_eff='0'),
    'stronger-ventilation': unit({}, i_rafnoc_active='1'),
    'stronger-ventilation-and-stale-air': unit({}, i_rafnoc_active='1', type_ete='indirect'),
    'rooms-too-cool': unit({}, theta_i_moy='22.9'),
    'rooms-at-the-base': unit({}, theta_i_moy='23'),
    'base-below-22': unit({}, theta_i_base='18', theta_i_moy='21.5'),
    'one-humid-group': unit({}, {'omega_i_fin': '0.017'}),
    'one-humid-group-and-water-in-the-stale-air': unit({}, {'omega_i_fin': '0.017'}, type_ete='indirect'),
    'one-cool-group': unit({}, {'theta_i_fin': '20', 'omega_i_fin': '0.007'}),
    'refused-no-group': unit(),
    'refused-coil-and-water': unit({}, Is_prefroid='1'),
    'refused-coil-without-a-cooled-group': unit(PLAIN, type_ete='none', Is_prefroid='1'),
    'refused-half-a-season': unit({}, Aut_fr_eff='0.5'),
    'refused-half-a-season-of-a-group': unit({'Aut_fr_pro': '0.5'}),
    'refused-half-a-status': unit({}, i_rafnoc_active='0.5'),
    'refused-far-below-zero': unit({'theta_i_fin': '-236'}),
}

AT_THE_LIMIT = {
    'domain: count(group) > 0 -> count(group) >= 0': 'Refused either way: there is no largest of nothing.',
    'domain: theta_i_fin > -C -> theta_i_fin >= -C': 'Refused either way: the formula divides by 0.',
    'dry: omega_i_fin < dry_enough * omega_sat(theta_i_fin) -> omega_i_fin <= dry_enough * omega_sat(theta_i_fin)': 'A step. The limit holds an exponential, so rounding decides there, and a test would not be fair.',
}
