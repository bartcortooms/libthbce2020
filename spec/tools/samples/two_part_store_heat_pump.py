from samples import pick


def draw(rng):
    tank = rng.choice(['strategic-tank', 'stock-tank'])
    stock = tank == 'stock-tank'
    absorbed = rng.randint(2000, 9000)
    full = round(absorbed * round(rng.uniform(1.5, 5), 1), 1)
    machines = rng.choice([1, 1, 2, 3])
    return {
        'ballon': tank, 'Q_req_sto': '0' if rng.random() < 0.1 else pick(rng, 0, full * machines * 1.3, 0), 'R_dim': str(machines),
        'theta_amont': pick(rng, -9, 30), 'theta_min_am': rng.choice(['-10', '-8', '-5']), 'theta_max_am': rng.choice(['75', '40', '25']),
        'Pabs_pc': str(absorbed), 'Pfou_pc_brut': str(full), 'W_aux_0': pick(rng, 0, 200, 0), 'D_eq': '0.5', 'D_fou0': '26', 'P_circu_second': pick(rng, 0, 200, 0),
        'C_boucle': str(1083.68 * (machines + 1)), 'R_puis_dispo': rng.choice(['1', '0', pick(rng, 0, 1, 2), pick(rng, 0, 1, 2)]) if stock else '1',
        'phi_sout_strat': pick(rng, 0, 9000, 0) if stock else '0',
    }


# Invented numbers: a machine that gives 16 kW with 4 kW and uses 80 W at rest.
FIRST = {
    'ballon': 'strategic-tank', 'Q_req_sto': '4000', 'R_dim': '1', 'theta_amont': '5', 'theta_min_am': '-10', 'theta_max_am': '75', 'Pabs_pc': '4000', 'Pfou_pc_brut': '16000',
    'W_aux_0': '80', 'D_eq': '0.5', 'D_fou0': '26', 'P_circu_second': '100', 'C_boucle': '2167.36', 'R_puis_dispo': '1', 'phi_sout_strat': '0',
}
STOCK = {**FIRST, 'ballon': 'stock-tank', 'Q_req_sto': '8000', 'R_puis_dispo': '0.75', 'phi_sout_strat': '2900'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'starts-that-cost-nothing': {**FIRST, 'D_eq': '0'},
    'one-temperature-at-which-it-may-work': {**FIRST, 'theta_min_am': '5', 'theta_max_am': '5'},
    'strategic-tank': FIRST,
    'strategic-tank-for-the-whole-hour': {**FIRST, 'Q_req_sto': '30000'},
    'strategic-tank-that-asks-nothing': {**FIRST, 'Q_req_sto': '0'},
    'strategic-tank-with-two-machines': {**FIRST, 'R_dim': '2', 'C_boucle': '3251.04', 'Q_req_sto': '20000'},
    'stock-tank': STOCK,
    'stock-tank-for-all-the-time-that-is-left': {**STOCK, 'Q_req_sto': '20000'},
    'stock-tank-for-the-whole-hour': {**STOCK, 'Q_req_sto': '20000', 'R_puis_dispo': '1', 'phi_sout_strat': '0'},
    'stock-tank-without-time-left': {**STOCK, 'R_puis_dispo': '0', 'phi_sout_strat': '12000'},
    'stock-tank-that-asks-nothing': {**STOCK, 'Q_req_sto': '0'},
    'source-exactly-at-the-lower-limit': {**FIRST, 'theta_amont': '-10'},
    'source-below-the-lower-limit': {**FIRST, 'theta_amont': '-10.1'},
    'source-exactly-at-the-upper-limit': {**STOCK, 'theta_amont': '75'},
    'source-above-the-upper-limit': {**STOCK, 'theta_amont': '75.1'},
    'machine-that-gives-less-heat-than-it-uses': {**FIRST, 'Pfou_pc_brut': '3500'},
    'refused-negative-demand': {**FIRST, 'Q_req_sto': '-1'},
    'refused-half-a-machine': {**FIRST, 'R_dim': '1.5'},
    'refused-more-than-the-hour-left': {**STOCK, 'R_puis_dispo': '1.1'},
    'refused-no-heat-at-full-load': {**FIRST, 'Pfou_pc_brut': '0'},
    'refused-power-at-rest-as-large-as-full-power': {**FIRST, 'W_aux_0': '4000'},
    'refused-start-without-time': {**FIRST, 'D_fou0': '0'},
    'refused-negative-pump': {**FIRST, 'P_circu_second': '-1'},
    'refused-loop-without-flow': {**FIRST, 'C_boucle': '0'},
    'refused-heat-taken-before-the-first-tank': {**FIRST, 'phi_sout_strat': '100'},
    'refused-negative-heat-from-the-loop': {**STOCK, 'phi_sout_strat': '-1'},
}
# Limits at which no case can tell the two forms apart, and why.
AT_THE_LIMIT = {
    'domain: Pfou_pc_brut > 0 -> Pfou_pc_brut >= 0': 'A formula then divides by zero, which is refused too.',
    'domain: D_fou0 > 0 -> D_fou0 >= 0': 'A formula then divides by zero, which is refused too.',
    'domain: C_boucle > 0 -> C_boucle >= 0': 'A formula then divides by zero, which is refused too.',
}
