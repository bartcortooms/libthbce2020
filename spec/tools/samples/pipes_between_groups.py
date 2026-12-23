from samples import pick


def network(rng):
    """One heating network of a group: the values that belong to it alone."""
    runs = rng.random() < 0.75
    drop, room = rng.choice(('5', '7', '10', '15')), pick(rng, 17, 24)
    back = round(rng.uniform(24, 50), 1)
    design_back = round(rng.uniform(25, 50), 1)
    slip = rng.choice((0, 0, 0, round(rng.uniform(-5, 5), 1)))
    flow = pick(rng, 0.05, 1.2, 2)
    return {
        'i_relance_ds': rng.choice(('0', '0', '0', '1')), 'Q_sys_ch_ds': pick(rng, 50, 4000, 0) if runs else '0',
        'A_gr': pick(rng, 10, 150), 'Rat_eff_ch_ds': rng.choice(('1', '1', '0.9', pick(rng, 0.1, 0.9, 2))), 'theta_i_mean': room,
        'delta_fonct_ds': '1' if runs else '0', 'q_eff_ds': flow if runs else '0',
        'theta_dep_ds': str(round(back + rng.uniform(0.5, 12), 1)) if runs else room, 'theta_ret_ds': str(back) if runs else room,
        'q_resid_ds': rng.choice(('0', '0', pick(rng, 0.05, 0.5, 2))),
        'theta_dep_dim_ch': str(round(design_back + float(drop) + slip, 1)), 'theta_ret_dim_ch': str(design_back), 'dtheta_em_dim_ch': drop,
    }


def house(kind, *networks):
    return {'id_type': kind, **{name: [one[name] for one in networks] for name in networks[0]}}


def draw(rng):
    return house(rng.choice(('water', 'water', 'water', 'air')), *(network(rng) for _ in range(rng.choice((1, 2, 2, 3)))))


FLOOR = {
    'i_relance_ds': '0', 'Q_sys_ch_ds': '1800', 'A_gr': '60', 'Rat_eff_ch_ds': '1', 'theta_i_mean': '19', 'delta_fonct_ds': '1', 'q_eff_ds': '0.4',
    'theta_dep_ds': '33', 'theta_ret_ds': '29', 'q_resid_ds': '0', 'theta_dep_dim_ch': '35', 'theta_ret_dim_ch': '30', 'dtheta_em_dim_ch': '5',
}
RADIATORS = {
    **FLOOR, 'Q_sys_ch_ds': '1200', 'A_gr': '40', 'theta_i_mean': '20', 'q_eff_ds': '0.1', 'theta_dep_ds': '45', 'theta_ret_ds': '35',
    'theta_dep_dim_ch': '50', 'theta_ret_dim_ch': '40', 'dtheta_em_dim_ch': '10',
}


def rest(one):
    return {**one, 'Q_sys_ch_ds': '0', 'delta_fonct_ds': '0', 'q_eff_ds': '0', 'theta_dep_ds': one['theta_i_mean'], 'theta_ret_ds': one['theta_i_mean']}


# Cases chosen for a reason. The name says which.
NAMED = {
    'heated-floor-alone': house('water', FLOOR),
    'heated-floor-and-radiators': house('water', FLOOR, RADIATORS),
    'one-network-at-rest': house('water', FLOOR, rest(RADIATORS)),
    'all-at-rest': house('water', rest(FLOOR), rest(RADIATORS)),
    'room-at-rest-warmer-than-the-water': house('water', {**FLOOR, 'theta_dep_ds': '22', 'theta_ret_ds': '20'}, rest({**RADIATORS, 'theta_i_mean': '24'})),
    'lowest-flow-larger-than-the-flow': house('water', {**FLOOR, 'q_resid_ds': '0.3'}, rest({**RADIATORS, 'q_resid_ds': '0.3'})),
    'lowest-flow-equal-to-the-flow': house('water', {**FLOOR, 'q_resid_ds': '0.3'}, rest({**RADIATORS, 'q_resid_ds': '0.1'})),
    'lowest-flow-of-one-network': house('water', {**FLOOR, 'q_resid_ds': '0.5'}),
    'one-group-restarts': house('water', FLOOR, {**RADIATORS, 'i_relance_ds': '1'}),
    'constant-return-design': house('water', {**FLOOR, 'theta_dep_dim_ch': '30', 'theta_ret_dim_ch': '32'}),
    'departure-above-the-design-drop': house('water', {**FLOOR, 'theta_dep_dim_ch': '45', 'theta_ret_dim_ch': '30'}),
    'water-that-does-not-cool': house('water', {**FLOOR, 'theta_ret_ds': '33'}),
    'two-networks-in-one-group': house('water', {**FLOOR, 'A_gr': '100', 'Rat_eff_ch_ds': '0.7'}, {**RADIATORS, 'A_gr': '100', 'Rat_eff_ch_ds': '0.3', 'theta_i_mean': '19'}),
    'air-to-air-one-group': house('air', FLOOR),
    'air-to-air-two-groups': house('air', FLOOR, RADIATORS),
    'air-to-air-without-demand': house('air', rest(FLOOR), rest(RADIATORS)),
    'network-that-serves-nothing': house('air', FLOOR, {**RADIATORS, 'Rat_eff_ch_ds': '0'}),
    'air-ignores-what-water-would-refuse': house('air', {**FLOOR, 'q_eff_ds': '-1', 'theta_ret_ds': '60', 'q_resid_ds': '-1', 'dtheta_em_dim_ch': '0', 'delta_fonct_ds': '0.5'}),
    'refused-negative-demand': house('water', {**FLOOR, 'Q_sys_ch_ds': '-5'}),
    'refused-half-a-restart': house('water', {**FLOOR, 'i_relance_ds': '0.5'}),
    'refused-group-without-area': house('water', {**FLOOR, 'A_gr': '0'}, RADIATORS),
    'refused-negative-share': house('water', {**FLOOR, 'Rat_eff_ch_ds': '-0.1'}, RADIATORS),
    'refused-nothing-served': house('water', {**FLOOR, 'Rat_eff_ch_ds': '0'}),
    'refused-flow-at-rest': house('water', {**FLOOR, 'delta_fonct_ds': '0'}, RADIATORS),
    'refused-running-without-flow': house('water', {**FLOOR, 'q_eff_ds': '0'}, RADIATORS),
    'refused-half-running': house('water', {**FLOOR, 'delta_fonct_ds': '0.5'}, RADIATORS),
    'refused-return-warmer-than-departure': house('water', {**FLOOR, 'theta_ret_ds': '34'}),
    'refused-negative-lowest-flow': house('water', {**FLOOR, 'q_resid_ds': '-0.1'}),
    'refused-no-design-drop': house('water', {**FLOOR, 'dtheta_em_dim_ch': '0'}),
}

AT_THE_LIMIT = {
    'domain: A_dess_ch > 0 -> A_dess_ch >= 0': 'Refused either way: the shares divide by it.',
    'q_tot_req: delta_fonct > 0 -> delta_fonct >= 0': 'At rest every network has a flow of 0, and with air nothing uses the sum.',
}
