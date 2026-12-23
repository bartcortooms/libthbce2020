from samples import pick


def draw(rng):
    windows = rng.random() > 0.1
    return {
        'dt': '1', 'H_gei': '0' if rng.random() < 0.1 else pick(rng, 1, 120), 'H_ges': pick(rng, 2, 60) if windows else '0',
        'H_gemq': pick(rng, -15, 90), 'H_gis': pick(rng, 500, 4000), 'H_gmqs': pick(rng, 900, 6000),
        'C_mq': pick(rng, 0, 60000, 0), 'A_baies': pick(rng, 3, 40) if windows else '0',
        'theta_ei_eq': pick(rng, -15, 40), 'theta_es': pick(rng, -20, 45), 'theta_em': pick(rng, -20, 60),
        'phi_i': pick(rng, -300, 1500), 'phi_l': pick(rng, 0, 300) if windows else '0', 'phi_la': pick(rng, 0, 800),
        'phi_mq': pick(rng, 0, 3000),
        'phi_sys_conv': pick(rng, -3000, 3000), 'phi_sys_rad_s': pick(rng, -500, 500), 'phi_sys_rad_mq': pick(rng, -1500, 1500),
        'phi_mq_seq': rng.choice(['0', pick(rng, -400, 400)]), 'phi_mq_ann': rng.choice(['0', pick(rng, -400, 400)]),
        'theta_mq_previous': pick(rng, 5, 35),
    }


ORDINARY = {
    'dt': '1', 'H_gei': '45', 'H_ges': '28', 'H_gemq': '52', 'H_gis': '1551', 'H_gmqs': '2275', 'C_mq': '16500', 'A_baies': '20',
    'theta_ei_eq': '6', 'theta_es': '5', 'theta_em': '5.5', 'phi_i': '350', 'phi_l': '15', 'phi_la': '120', 'phi_mq': '600',
    'phi_sys_conv': '900', 'phi_sys_rad_s': '150', 'phi_sys_rad_mq': '200', 'phi_mq_seq': '0', 'phi_mq_ann': '0',
    'theta_mq_previous': '19',
}
SAME = {**{k: '0' for k in ORDINARY if k.startswith('phi')}, 'theta_ei_eq': '12', 'theta_es': '12', 'theta_em': '12', 'theta_mq_previous': '12'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-hour-with-heating': ORDINARY,
    'summer-hour-with-cooling': {**ORDINARY, 'theta_ei_eq': '31', 'theta_es': '34', 'theta_em': '38', 'phi_sys_conv': '-1800',
                                 'phi_sys_rad_s': '0', 'phi_sys_rad_mq': '0', 'theta_mq_previous': '25'},
    'equal-temperatures-stay-equal': {**ORDINARY, **SAME},
    'no-entering-air': {**ORDINARY, 'H_gei': '0'},
    'no-windows': {**ORDINARY, 'A_baies': '0', 'H_ges': '0', 'phi_l': '0'},
    'no-air-and-no-windows': {**ORDINARY, 'H_gei': '0', 'A_baies': '0', 'H_ges': '0', 'phi_l': '0'},
    'no-heat-capacity': {**ORDINARY, 'C_mq': '0'},
    'negative-wall-conductance': {**ORDINARY, 'H_gemq': '-8'},
    'more-loss-than-gain-on-the-windows': {**ORDINARY, 'A_baies': '3', 'H_ges': '40', 'phi_l': '200'},
    'refused-negative-capacity': {**ORDINARY, 'C_mq': '-1'},
    'refused-loss-through-absent-windows': {**ORDINARY, 'A_baies': '0'},
    'refused-no-single-solution': {**ORDINARY, 'C_mq': '100', 'H_gemq': '-3000'},
    'long-storage': {**ORDINARY, 'phi_mq_seq': '180', 'phi_mq_ann': '-95'},
    'refused-air-without-contact-to-the-surfaces': {**ORDINARY, 'H_gis': '0'},
    'refused-mass-without-contact-to-the-surfaces': {**ORDINARY, 'H_gmqs': '0'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: dt > 0 -> dt >= 0': 'Refused either way: the heat capacity is divided by it.',
    'domain: U2 + H_gmqs > 0 -> U2 + H_gmqs >= 0': 'Refused either way: the surface balance divides by it.',
    'domain: capacity_rate + 0.5 * (U3 + H_gemq) > 0 -> capacity_rate + 0.5 * (U3 + H_gemq) >= 0': 'Refused either way: the mass balance divides by it.',
}
