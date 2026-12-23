from samples import pick


def network(rng, asks):
    return {
        'i_relance': rng.choice(('0', '0', '0', '0', '1')), 'Q_sys_fr': pick(rng, -5000, -50, 0) if asks else '0', 'A_dess_fr': pick(rng, 10, 160),
        'theta_min_fr': pick(rng, 8, 19), 'delta_fonct': '1' if asks else '0', 'theta_moy': pick(rng, 7, 22) if asks else '26', 'theta_i_aval_eq': pick(rng, 22, 29),
    }


def house(networks, **rest):
    return {**{name: [one[name] for one in networks] for name in networks[0]}, **rest}


def draw(rng):
    quiet = rng.random() < 0.4
    networks = [network(rng, not quiet and (index == 0 or rng.random() < 0.7)) for index in range(rng.choice((1, 1, 2, 3)))]
    given = [rng.randint(0, 3000) for _ in range(rng.choice((1, 1, 2)))]
    return house(
        networks, id_type=rng.choice(('water', 'water', 'water', 'air')), id_gestion_fr=rng.choice(('constant', 'as-the-networks', 'as-the-networks', 'as-the-networks')),
        theta_wm_fr=pick(rng, 2, 8), Aut_fr=rng.choice(('1', '1', '1', '0')), theta_aval_fr_1=pick(rng, 7, 26), Q_req_fr_1=pick(rng, 0, 3000, 0),
        Q_fou_fr_1=[str(cold) for cold in given], Q_req_tot_ar_fr_1=str(sum(given) + rng.choice((0, rng.randint(1, 2000)))),
    )


ONE = {'i_relance': '0', 'Q_sys_fr': '-3000', 'A_dess_fr': '100', 'theta_min_fr': '9.5', 'delta_fonct': '1', 'theta_moy': '10.2', 'theta_i_aval_eq': '26.5'}
OTHER = {'i_relance': '0', 'Q_sys_fr': '-1000', 'A_dess_fr': '20', 'theta_min_fr': '17.5', 'delta_fonct': '1', 'theta_moy': '18.4', 'theta_i_aval_eq': '27.5'}
QUIET = {'Q_sys_fr': '0', 'delta_fonct': '0', 'theta_moy': '26'}
MET = {'Q_req_tot_ar_fr_1': '2400', 'Q_fou_fr_1': ['2400'], 'Q_req_fr_1': '2300'}
MISSED = {'Q_req_tot_ar_fr_1': '2400', 'Q_fou_fr_1': ['1900'], 'Q_req_fr_1': '2300'}
WATER = {'id_type': 'water', 'id_gestion_fr': 'as-the-networks', 'theta_wm_fr': '7', 'Aut_fr': '1', 'theta_aval_fr_1': '12.3', **MET}
AIR = {'id_type': 'air'}
CONSTANT = {'id_gestion_fr': 'constant'}


def case(networks, *changes, **more):
    result = {**WATER}
    for change in (*changes, more):
        result.update(change)
    return house(networks, **result)


# Cases chosen for a reason. The name says which.
NAMED = {
    'air-conditioner-in-one-group': case([ONE], AIR),
    'air-conditioner-that-was-too-weak': case([ONE], AIR, MISSED),
    'air-by-demand': case([ONE, OTHER], AIR),
    'air-one-group-without-demand': case([ONE, {**OTHER, **QUIET}], AIR),
    'air-by-area': case([{**ONE, **QUIET}, {**OTHER, **QUIET}], AIR),
    'air-with-cold-left-over': case([{**ONE, **QUIET}, {**OTHER, **QUIET}], AIR, MISSED),
    'air-in-a-restart': case([{**ONE, 'i_relance': '1'}, OTHER], AIR),
    'air-ignores-the-constant': case([ONE], AIR, CONSTANT, theta_wm_fr='40'),
    'air-with-the-conventional-values': case([{**ONE, 'theta_min_fr': '100', 'delta_fonct': '0', 'theta_moy': '0'}], AIR),
    'water-follows-the-pipes': case([ONE]),
    'warmest-of-two-networks': case([ONE, OTHER]),
    'one-network-at-rest': case([ONE, {**OTHER, **QUIET}]),
    'one-of-three-networks-at-rest': case([ONE, {**OTHER, **QUIET}, OTHER]),
    'all-networks-at-rest': case([{**ONE, **QUIET}, {**OTHER, **QUIET}]),
    'constant': case([ONE, OTHER], CONSTANT),
    'constant-comes-before-the-restart': case([{**ONE, 'i_relance': '1'}], CONSTANT),
    'constant-comes-before-the-rest': case([{**ONE, **QUIET}], CONSTANT, MISSED),
    'constant-just-enough': case([OTHER, ONE], CONSTANT, theta_wm_fr='9.5'),
    'constant-of-0-degrees': case([ONE], CONSTANT, theta_wm_fr='0'),
    'restart': case([{**ONE, 'i_relance': '1'}]),
    'restart-in-the-warmer-network': case([ONE, {**OTHER, 'i_relance': '1'}]),
    'restart-above-the-pipes': case([{**ONE, 'i_relance': '1', 'theta_moy': '7.5'}]),
    'restart-comes-before-the-rest': case([{**ONE, **QUIET, 'i_relance': '1'}], MISSED),
    'only-cold-left-over': case([{**ONE, **QUIET}], MISSED),
    'cold-left-over-and-new-demand': case([ONE], MISSED),
    'no-demand-at-all': case([{**ONE, **QUIET}]),
    'left-over-by-two-machines': case([ONE], Q_req_tot_ar_fr_1='4000', Q_fou_fr_1=['2500', '700.5']),
    'machine-that-was-not-switched-on': case([ONE], Q_req_tot_ar_fr_1='4000', Q_fou_fr_1=['2500', '0']),
    'left-over-outside-the-season': case([{**ONE, **QUIET}], MISSED, Aut_fr='0', Q_fou_fr_1=['0']),
    'remainder-of-rounding': case([{**ONE, **QUIET}], Q_req_tot_ar_fr_1='2000', Q_fou_fr_1=['2000.000001']),
    'first-hour': case([ONE], Q_req_tot_ar_fr_1='0', Q_fou_fr_1=['0'], Q_req_fr_1='0', theta_aval_fr_1='26'),
    'network-without-area': case([ONE, {**OTHER, 'A_dess_fr': '0'}]),
    'highest-value-of-the-table': case([ONE], theta_wm_fr='100'),
    'refused-constant-too-warm': case([ONE, OTHER], CONSTANT, theta_wm_fr='9.6'),
    'refused-demand-for-heat': case([{**ONE, 'Q_sys_fr': '10'}]),
    'refused-half-a-restart': case([{**ONE, 'i_relance': '0.5'}]),
    'refused-half-a-flow': case([{**ONE, 'delta_fonct': '0.5'}]),
    'refused-half-a-season': case([ONE], Aut_fr='0.5'),
    'refused-negative-area': case([ONE, {**OTHER, 'A_dess_fr': '-1'}]),
    'refused-no-area': case([{**ONE, 'A_dess_fr': '0'}]),
    'refused-constant-above-100': case([ONE], theta_wm_fr='101'),
    'refused-constant-below-0': case([ONE], theta_wm_fr='-1'),
    'refused-more-given-than-asked': case([ONE], Q_req_tot_ar_fr_1='2000', Q_fou_fr_1=['1500', '501']),
    'refused-negative-cold': case([ONE], Q_req_tot_ar_fr_1='2000', Q_fou_fr_1=['1500', '-1']),
    'refused-negative-demand-before': case([ONE], Q_req_fr_1='-1'),
    'refused-negative-demand-with-the-rest': case([ONE], Q_req_tot_ar_fr_1='-1', Q_fou_fr_1=['0']),
}

AT_THE_LIMIT = {'domain: A_dess_tot > 0 -> A_dess_tot >= 0': 'Refused either way: the shares divide by it.'}
