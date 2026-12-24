from samples import pick


def draw(rng):
    n = rng.choice([1, 1, 2, 3])
    leaves = pick(rng, 51, 90)
    return {
        'A_gr_em': [pick(rng, 20, 900) for _ in range(n)],
        'theta_ext': rng.choice(['20', pick(rng, -10, 45), pick(rng, -10, 45), pick(rng, -10, 45)]),
        'b_therm': rng.choice(['1', '1', '0', pick(rng, 0.1, 0.95, 2)]),
        'Mod_pertes': rng.choice(['1', '1', pick(rng, 0, 1, 2)]), 'Mod_circ': rng.choice(['0', '1', pick(rng, 0.05, 1.3, 2)]),
        'theta_dep': rng.choice([leaves, leaves, leaves, pick(rng, 15, 30)]), 'theta_ret': rng.choice([pick(rng, 20, 60), pick(rng, 5, 25)]),
        'Q_sys_ds_req': rng.choice(['0', pick(rng, 100, 40000, 0)]), 'q_moyen': rng.choice(['0', pick(rng, 0.01, 4, 2), pick(rng, 0.01, 4, 2)]),
        'L_vc': pick(rng, 0, 150), 'L_hvc': rng.choice(['0', pick(rng, 1, 90)]),
        'L_vc_gaines_MTA': pick(rng, 0, 80), 'L_hvc_gaines_MTA': rng.choice(['0', pick(rng, 1, 40)]),
        'U_moy_vc': pick(rng, 0.1, 0.5, 2), 'U_moy_hvc': pick(rng, 0.1, 0.5, 2),
        'U_moy_vc_gaines_MTA': pick(rng, 0.1, 0.5, 2), 'U_moy_hvc_gaines_MTA': pick(rng, 0.1, 0.5, 2), 'P_aux': pick(rng, 0, 200, 0),
    }


def flats(**changed):
    """Ten flats in two groups. The list holds a value for each group."""
    return {
        'A_gr_em': ['450', '250'], 'theta_ext': '5', 'b_therm': '0.8', 'Mod_pertes': '1', 'Mod_circ': '0.4', 'theta_dep': '75', 'theta_ret': '48',
        'Q_sys_ds_req': '9500', 'q_moyen': '0.3', 'L_vc': '60', 'L_hvc': '25', 'L_vc_gaines_MTA': '40', 'L_hvc_gaines_MTA': '10',
        'U_moy_vc': '0.2', 'U_moy_hvc': '0.18', 'U_moy_vc_gaines_MTA': '0.25', 'U_moy_hvc_gaines_MTA': '0.22', 'P_aux': '80', **changed,
    }


# Cases chosen for a reason. The name says which.
NAMED = {
    'ten-flats': flats(),
    'one-house': flats(A_gr_em=['110'], Q_sys_ds_req='900', L_hvc='0', L_hvc_gaines_MTA='0'),
    'hour-without-any-flow': flats(Q_sys_ds_req='0', q_moyen='0', theta_ret='70', Mod_circ='0'),
    'pipes-outdoors': flats(b_therm='1', theta_ext='-3'),
    'pipes-in-a-space-as-warm-as-the-rooms': flats(b_therm='0'),
    'pipes-inside-only': flats(L_hvc='0', L_hvc_gaines_MTA='0'),
    'pump-at-full-power': flats(Mod_circ='1'),
    'pump-above-its-power': flats(Mod_circ='1.2'),
    'no-pump': flats(Mod_circ='0', P_aux='0'),
    'half-an-hour-of-warm-pipes': flats(Mod_pertes='0.5'),
    'pipes-that-are-never-warm': flats(Mod_pertes='0'),
    'attic-warmer-than-the-water': flats(b_therm='1', theta_ext='45', theta_dep='51', theta_ret='25'),
    'water-colder-than-the-rooms': flats(theta_dep='22', theta_ret='12'),
    'network-of-a-group-without-area': flats(A_gr_em=['450', '0']),
    'no-lengths-and-no-insulation-values': flats(**{k: '0' for k in flats() if k.startswith(('L_', 'U_'))}),
    'refused-no-network': flats(A_gr_em=[]),
    'refused-no-area': flats(A_gr_em=['0', '0']),
    'refused-negative-area': flats(A_gr_em=['450', '-1']),
    'refused-more-than-the-hour': flats(Mod_pertes='1.1'),
    'refused-less-than-no-time': flats(Mod_pertes='-0.1'),
    'refused-negative-part-of-the-power': flats(Mod_circ='-0.1'),
    'refused-negative-flow': flats(q_moyen='-0.1'),
    'refused-negative-power': flats(P_aux='-1'),
    **{f'refused-negative-{k.lower().replace("_", "-")}': flats(**{k: '-0.1'}) for k in flats() if k.startswith(('L_', 'U_'))},
}

AT_THE_LIMIT = {
    'domain: A_dess_e > 0 -> A_dess_e >= 0': 'An area of 0 has no shares: they divide by it, so such a case is refused either way.',
}
