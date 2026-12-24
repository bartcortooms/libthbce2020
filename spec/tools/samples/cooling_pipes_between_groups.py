from samples import pick


def network(rng):
    """One cooling network of a group: the values that belong to it alone."""
    runs = rng.random() < 0.75
    drop, room = rng.choice(('-3', '-5', '-6')), pick(rng, 16, 30)
    leaves = round(rng.uniform(5, 20), 1)
    design = round(rng.uniform(5, 18), 1)
    slip = rng.choice((0, 0, 0, round(rng.uniform(-3, 3), 1)))
    return {
        'i_relance_ds': rng.choice(('0', '0', '0', '1')), 'Q_sys_fr_ds': pick(rng, -4000, -50, 0) if runs else '0',
        'A_gr': pick(rng, 10, 150), 'Rat_eff_fr_ds': rng.choice(('1', '1', '0.9', pick(rng, 0.1, 0.9, 2))), 'theta_i_mean': room,
        'delta_fonct_ds': '1' if runs else '0', 'q_eff_ds': pick(rng, 0.05, 1.2, 2) if runs else '0',
        'theta_dep_ds': str(leaves) if runs else room, 'theta_ret_ds': str(round(leaves + rng.uniform(0.5, 8), 1)) if runs else room,
        'q_resid_ds': rng.choice(('0', '0', pick(rng, 0.05, 0.5, 2))),
        'theta_dep_dim_fr': str(design), 'theta_ret_dim_fr': str(round(design - float(drop) + slip, 1)), 'dtheta_em_dim_fr': drop,
    }


def building(kind, *networks):
    return {'id_type': kind, **{name: [one[name] for one in networks] for name in networks[0]}}


def draw(rng):
    return building(rng.choice(('water', 'water', 'water', 'air')), *(network(rng) for _ in range(rng.choice((1, 2, 2, 3)))))


COILS = {
    'i_relance_ds': '0', 'Q_sys_fr_ds': '-2900', 'A_gr': '60', 'Rat_eff_fr_ds': '1', 'theta_i_mean': '26', 'delta_fonct_ds': '1', 'q_eff_ds': '0.5',
    'theta_dep_ds': '7', 'theta_ret_ds': '12', 'q_resid_ds': '0', 'theta_dep_dim_fr': '7', 'theta_ret_dim_fr': '12', 'dtheta_em_dim_fr': '-5',
}
FLOOR = {
    **COILS, 'Q_sys_fr_ds': '-1040', 'A_gr': '40', 'theta_i_mean': '25', 'q_eff_ds': '0.3', 'theta_dep_ds': '18', 'theta_ret_ds': '21',
    'theta_dep_dim_fr': '18', 'theta_ret_dim_fr': '21', 'dtheta_em_dim_fr': '-3',
}


def rest(one):
    return {**one, 'Q_sys_fr_ds': '0', 'delta_fonct_ds': '0', 'q_eff_ds': '0', 'theta_dep_ds': one['theta_i_mean'], 'theta_ret_ds': one['theta_i_mean']}


# Cases chosen for a reason. The name says which.
NAMED = {
    'fan-coils-alone': building('water', COILS),
    'fan-coils-and-cooled-floor': building('water', COILS, FLOOR),
    'one-network-at-rest': building('water', FLOOR, rest(COILS)),
    'all-at-rest': building('water', rest(COILS), rest(FLOOR)),
    'room-at-rest-colder-than-the-water': building('water', FLOOR, rest({**COILS, 'theta_i_mean': '16'})),
    'lowest-flow-larger-than-the-flow': building('water', {**FLOOR, 'q_resid_ds': '0.2'}, rest({**COILS, 'q_resid_ds': '0.3'})),
    'lowest-flow-equal-to-the-flow': building('water', {**FLOOR, 'q_resid_ds': '0.2'}, rest({**COILS, 'q_resid_ds': '0.1'})),
    'lowest-flow-of-one-network': building('water', {**COILS, 'q_resid_ds': '0.8'}),
    'one-group-restarts': building('water', COILS, {**FLOOR, 'i_relance_ds': '1'}),
    'design-return-that-decides': building('water', {**COILS, 'theta_ret_dim_fr': '10'}),
    'design-departure-that-decides': building('water', {**COILS, 'theta_ret_dim_fr': '15'}),
    'water-that-does-not-warm': building('water', {**COILS, 'theta_ret_ds': '7'}),
    'two-networks-in-one-group': building('water', {**COILS, 'A_gr': '100', 'Rat_eff_fr_ds': '0.7'}, {**FLOOR, 'A_gr': '100', 'Rat_eff_fr_ds': '0.3', 'theta_i_mean': '26'}),
    'cooled-air-one-group': building('air', COILS),
    'cooled-air-two-groups': building('air', COILS, FLOOR),
    'cooled-air-without-demand': building('air', rest(COILS), rest(FLOOR)),
    'network-that-serves-nothing': building('air', COILS, {**FLOOR, 'Rat_eff_fr_ds': '0'}),
    'air-ignores-what-water-would-refuse': building('air', {**COILS, 'q_eff_ds': '-1', 'theta_ret_ds': '0', 'q_resid_ds': '-1', 'dtheta_em_dim_fr': '0', 'delta_fonct_ds': '0.5'}),
    'refused-positive-demand': building('water', {**COILS, 'Q_sys_fr_ds': '5'}),
    'refused-half-a-restart': building('water', {**COILS, 'i_relance_ds': '0.5'}),
    'refused-group-without-area': building('water', {**COILS, 'A_gr': '0'}, FLOOR),
    'refused-negative-share': building('water', {**COILS, 'Rat_eff_fr_ds': '-0.1'}, FLOOR),
    'refused-nothing-served': building('water', {**COILS, 'Rat_eff_fr_ds': '0'}),
    'refused-flow-at-rest': building('water', {**COILS, 'delta_fonct_ds': '0'}, FLOOR),
    'refused-running-without-flow': building('water', {**COILS, 'q_eff_ds': '0'}, FLOOR),
    'refused-half-running': building('water', {**COILS, 'delta_fonct_ds': '0.5'}, FLOOR),
    'refused-return-colder-than-departure': building('water', {**COILS, 'theta_ret_ds': '6'}),
    'refused-negative-lowest-flow': building('water', {**COILS, 'q_resid_ds': '-0.1'}),
    'refused-no-design-difference': building('water', {**COILS, 'dtheta_em_dim_fr': '0'}),
    'refused-positive-design-difference': building('water', {**COILS, 'dtheta_em_dim_fr': '5'}),
}

AT_THE_LIMIT = {
    'domain: A_dess_fr > 0 -> A_dess_fr >= 0': 'Refused either way: the shares divide by it.',
    'q_tot_req: delta_fonct > 0 -> delta_fonct >= 0': 'At rest every network has a flow of 0, and with air nothing uses the sum.',
}
