from samples import pick


def network(rng, asks):
    return {
        'i_relance': rng.choice(('0', '0', '0', '0', '1')), 'Q_sys_ch': pick(rng, 50, 5000, 0) if asks else '0', 'A_dess_ch': pick(rng, 10, 160),
        'theta_max_ch': pick(rng, 28, 55), 'theta_moy': pick(rng, 22, 55) if asks else '20', 'theta_i_aval_eq': pick(rng, 16, 24),
    }


def house(networks, **rest):
    return {**{name: [one[name] for one in networks] for name in networks[0]}, **rest}


def draw(rng):
    quiet = rng.random() < 0.4
    networks = [network(rng, not quiet and (index == 0 or rng.random() < 0.7)) for index in range(rng.choice((1, 1, 2, 3)))]
    demand = sum(float(one['Q_sys_ch']) for one in networks)
    return house(
        networks, id_type=rng.choice(('water', 'water', 'water', 'air')), id_gestion_ch=rng.choice(('constant', 'as-the-networks', 'as-the-networks', 'as-the-networks')),
        theta_wm_ch=pick(rng, 55, 75), theta_wm_ecs=pick(rng, 45, 65), Q_req_tot_ar_ch=f'{demand + rng.choice((0, rng.randint(1, 3000))):g}', theta_aval_ch_1=pick(rng, 18, 55),
    )


ONE = {'i_relance': '0', 'Q_sys_ch': '3000', 'A_dess_ch': '100', 'theta_max_ch': '35', 'theta_moy': '31', 'theta_i_aval_eq': '19.5'}
OTHER = {'i_relance': '0', 'Q_sys_ch': '1000', 'A_dess_ch': '20', 'theta_max_ch': '45', 'theta_moy': '40', 'theta_i_aval_eq': '21.5'}
QUIET = {'Q_sys_ch': '0', 'theta_moy': '20'}
REST = {'id_type': 'water', 'id_gestion_ch': 'as-the-networks', 'theta_wm_ch': '50', 'theta_wm_ecs': '55', 'theta_aval_ch_1': '33'}


def case(networks, **changes):
    demand = sum(float(one['Q_sys_ch']) for one in networks)
    return house(networks, **{**REST, 'Q_req_tot_ar_ch': f'{demand:g}', **changes})


# Cases chosen for a reason. The name says which.
NAMED = {
    'follows-the-pipes': case([ONE]),
    'warmest-of-two-networks': case([ONE, OTHER]),
    'constant': case([ONE, OTHER], id_gestion_ch='constant'),
    'constant-comes-before-the-restart': case([{**ONE, 'i_relance': '1'}], id_gestion_ch='constant'),
    'constant-comes-before-the-rest': case([{**ONE, **QUIET}], id_gestion_ch='constant', Q_req_tot_ar_ch='500'),
    'constant-just-enough': case([ONE, OTHER], id_gestion_ch='constant', theta_wm_ch='45'),
    'restart': case([{**ONE, 'i_relance': '1'}]),
    'restart-in-the-cooler-network': case([{**ONE, 'i_relance': '1'}, OTHER]),
    'restart-below-the-pipes': case([{**ONE, 'i_relance': '1', 'theta_moy': '39'}]),
    'restart-comes-before-the-rest': case([{**ONE, **QUIET, 'i_relance': '1'}], Q_req_tot_ar_ch='500'),
    'only-heat-left-over': case([{**ONE, **QUIET}], Q_req_tot_ar_ch='500'),
    'heat-left-over-and-new-demand': case([ONE], Q_req_tot_ar_ch='3500'),
    'no-demand-at-all': case([{**ONE, **QUIET}]),
    'remainder-of-rounding-below-zero': case([{**ONE, **QUIET}], Q_req_tot_ar_ch='-0.0000001'),
    'one-network-without-demand': case([ONE, {**OTHER, **QUIET}]),
    'air-one-network': case([ONE], id_type='air'),
    'air-by-demand': case([ONE, OTHER], id_type='air'),
    'air-one-group-without-demand': case([ONE, {**OTHER, **QUIET}], id_type='air'),
    'air-by-area': case([{**ONE, **QUIET}, {**OTHER, **QUIET}], id_type='air'),
    'air-with-heat-left-over': case([{**ONE, **QUIET}, {**OTHER, **QUIET}], id_type='air', Q_req_tot_ar_ch='500'),
    'air-in-a-restart': case([{**ONE, 'i_relance': '1'}, OTHER], id_type='air'),
    'air-ignores-the-constant': case([ONE], id_type='air', id_gestion_ch='constant', theta_wm_ch='10'),
    'network-without-area': case([ONE, {**OTHER, 'A_dess_ch': '0'}]),
    'hot-water-at-another-temperature': case([ONE], theta_wm_ecs='62'),
    'lowest-values-of-the-table': case([ONE], theta_wm_ch='0', theta_wm_ecs='0'),
    'highest-values-of-the-table': case([ONE], id_gestion_ch='constant', theta_wm_ch='100', theta_wm_ecs='100'),
    'refused-water-with-the-design-temperature-of-air': case([{**ONE, 'theta_max_ch': '0'}]),
    'one-network-with-a-design-temperature': case([ONE, {**OTHER, **QUIET, 'theta_max_ch': '0'}]),
    'air-with-a-design-temperature-of-0': case([{**ONE, 'theta_max_ch': '0'}], id_type='air'),
    'refused-constant-too-cold': case([ONE, OTHER], id_gestion_ch='constant', theta_wm_ch='44.9'),
    'refused-negative-demand': case([{**ONE, 'Q_sys_ch': '-10'}]),
    'refused-half-a-restart': case([{**ONE, 'i_relance': '0.5'}]),
    'refused-negative-area': case([ONE, {**OTHER, 'A_dess_ch': '-1'}]),
    'refused-no-area': case([{**ONE, 'A_dess_ch': '0'}]),
    'refused-constant-above-100': case([ONE], theta_wm_ch='101'),
    'refused-constant-below-0': case([ONE], theta_wm_ch='-1'),
    'refused-hot-water-above-100': case([ONE], theta_wm_ecs='101'),
    'refused-hot-water-below-0': case([ONE], theta_wm_ecs='-1'),
}

AT_THE_LIMIT = {'domain: A_dess_tot > 0 -> A_dess_tot >= 0': 'Refused either way: the shares divide by it.'}
