from samples import pick


def draw(rng):
    service = rng.choice(['hot-water', 'heating'])
    absorbed = rng.randint(2000, 9000)
    full = round(absorbed * round(rng.uniform(1.5, 5), 1), 1)
    machines = rng.choice([1, 1, 2, 3])
    called = 0 if service == 'heating' and rng.random() < 0.1 else 1
    source = pick(rng, -9, 30)
    return {
        'service': service, 'Fonct_systeme': rng.choice(['one-use', 'both']), 'Q_req': '0' if not called or rng.random() < 0.1 else pick(rng, 0, full * machines * 1.3, 0),
        'en_service': str(called), 'i_ecs_seule': rng.choice(['0', '1']), 'R_puis_dispo': '1' if service == 'hot-water' else rng.choice(['1', '0', pick(rng, 0, 1, 2), pick(rng, 0, 1, 2)]),
        'R_dim': str(machines), 'IMOIS': str(rng.randint(1, 12)), 'Tcons_ete': rng.choice(['55', '45', '50']), 'Tcons_hiver': rng.choice(['55', '40', '35']),
        'theta_amont': source, 'theta_aval': pick(rng, 12, 56), 'theta_min_am': rng.choice(['-10', '-8', '-5']), 'theta_max_am': rng.choice(['75', '40', '25']),
        'Pabs_pc': str(absorbed), 'Pfou_pc_brut': str(full), 'W_aux_0': rng.choice(['0', pick(rng, 0, 200, 0), pick(rng, 0, 200, 0)]), 'D_eq': '0.5', 'D_fou0': '26' if service == 'hot-water' else rng.choice(['32', '19', '6', '2']),
        'P_circu_prim': pick(rng, 0, 400, 0), 'P_circu_second': pick(rng, 0, 200, 0), 'C_boucle': str(1083.68 * (machines + 1)), 'theta_avant': source,
    }


# Invented numbers: a machine that gives 16 kW with 4 kW and uses 80 W at rest.
WATER = {
    'service': 'hot-water', 'Fonct_systeme': 'both', 'Q_req': '8000', 'en_service': '1', 'i_ecs_seule': '0', 'R_puis_dispo': '1', 'R_dim': '1', 'IMOIS': '1',
    'Tcons_ete': '55', 'Tcons_hiver': '45', 'theta_amont': '5', 'theta_aval': '30', 'theta_min_am': '-10', 'theta_max_am': '75', 'Pabs_pc': '4000', 'Pfou_pc_brut': '16000',
    'W_aux_0': '80', 'D_eq': '0.5', 'D_fou0': '26', 'P_circu_prim': '200', 'P_circu_second': '100', 'C_boucle': '2167.36', 'theta_avant': '5',
}
ROOMS = {**WATER, 'service': 'heating', 'R_puis_dispo': '0.7', 'Q_req': '6000', 'theta_aval': '32', 'D_fou0': '19', 'theta_avant': '3.4'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'nothing-lost-at-rest-or-in-a-start': {**WATER, 'W_aux_0': '0', 'D_eq': '0', 'P_circu_prim': '0', 'P_circu_second': '0'},
    'one-temperature-at-which-it-may-work': {**WATER, 'theta_min_am': '5', 'theta_max_am': '5'},
    'hot-water-in-the-heating-season': WATER,
    'hot-water-outside-the-season': {**WATER, 'i_ecs_seule': '1'},
    'hot-water-of-a-machine-for-that-alone': {**WATER, 'Fonct_systeme': 'one-use'},
    'hot-water-in-april': {**WATER, 'IMOIS': '4'},
    'hot-water-in-may': {**WATER, 'IMOIS': '5'},
    'hot-water-in-september': {**WATER, 'IMOIS': '9'},
    'hot-water-in-october': {**WATER, 'IMOIS': '10'},
    'more-hot-water-than-the-machine-can-make': {**WATER, 'Q_req': '60000'},
    'tank-exactly-at-the-setpoint': {**WATER, 'theta_aval': '45'},
    'tank-above-55-degrees': {**WATER, 'theta_aval': '56'},
    'tank-at-55-degrees-with-a-setpoint-of-55': {**WATER, 'Tcons_hiver': '55', 'theta_aval': '55'},
    'no-hot-water-in-the-heating-season': {**WATER, 'Q_req': '0'},
    'no-hot-water-outside-the-season': {**WATER, 'Q_req': '0', 'i_ecs_seule': '1'},
    'no-hot-water-of-a-machine-for-that-alone': {**WATER, 'Q_req': '0', 'Fonct_systeme': 'one-use'},
    'source-exactly-at-the-lower-limit': {**WATER, 'theta_amont': '-10', 'theta_avant': '-10'},
    'source-below-the-lower-limit': {**WATER, 'theta_amont': '-10.1', 'theta_avant': '-10.1'},
    'source-above-the-upper-limit': {**WATER, 'theta_amont': '75.1', 'theta_avant': '75.1'},
    'hot-water-of-three-machines': {**WATER, 'R_dim': '3', 'C_boucle': '4334.72', 'Q_req': '40000'},
    'heating-after-hot-water': ROOMS,
    'heating-for-all-the-time-that-is-left': {**ROOMS, 'Q_req': '20000'},
    'heating-without-time-left': {**ROOMS, 'R_puis_dispo': '0'},
    'heating-without-demand': {**ROOMS, 'Q_req': '0'},
    'heating-of-a-machine-for-that-alone': {**ROOMS, 'Fonct_systeme': 'one-use', 'R_puis_dispo': '1', 'theta_avant': '5'},
    'heating-outside-the-season': {**ROOMS, 'Q_req': '0', 'en_service': '0', 'i_ecs_seule': '1'},
    'heating-with-a-source-that-is-too-cold': {**ROOMS, 'theta_amont': '-12', 'theta_avant': '-12'},
    'machine-that-gives-less-heat-than-it-uses': {**WATER, 'Pfou_pc_brut': '3500'},
    'refused-negative-demand': {**WATER, 'Q_req': '-1'},
    'refused-demand-out-of-service': {**ROOMS, 'en_service': '0'},
    'refused-setpoint-above-55-degrees': {**WATER, 'Tcons_ete': '56'},
    'refused-winter-setpoint-above-55-degrees': {**WATER, 'Tcons_hiver': '55.5'},
    'refused-month-13': {**WATER, 'IMOIS': '13'},
    'refused-more-than-the-hour-left': {**ROOMS, 'R_puis_dispo': '1.1'},
    'refused-power-at-rest-as-large-as-full-power': {**WATER, 'W_aux_0': '4000'},
    'refused-half-a-machine': {**WATER, 'R_dim': '1.5'},
    'refused-no-heat-at-full-load': {**WATER, 'Pfou_pc_brut': '0'},
    'refused-start-without-time': {**WATER, 'D_fou0': '0'},
    'refused-loop-without-flow': {**WATER, 'C_boucle': '0'},
    'refused-negative-pump': {**WATER, 'P_circu_prim': '-1'},
    'refused-indicator-that-is-a-half': {**WATER, 'i_ecs_seule': '0.5'},
    'refused-service-that-is-a-half': {**WATER, 'en_service': '0.5'},
}
# Limits at which no case can tell the two forms apart, and why.
AT_THE_LIMIT = {
    'domain: Pfou_pc_brut > 0 -> Pfou_pc_brut >= 0': 'A formula then divides by zero, which is refused too.',
    'domain: D_fou0 > 0 -> D_fou0 >= 0': 'A formula then divides by zero, which is refused too.',
    'domain: C_boucle > 0 -> C_boucle >= 0': 'A formula then divides by zero, which is refused too.',
}
