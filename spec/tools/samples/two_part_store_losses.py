from samples import pick

TANKS = ['strat', 'stock']


def draw(rng):
    given = {'V_tot_strat': pick(rng, 200, 3000, 0), 'V_tot_stock': pick(rng, 200, 6000, 0), 'Statut_UA_strat': rng.choice(['certified', 'justified']),
             'Statut_UA_stock': rng.choice(['certified', 'justified']), 'UA_strat': pick(rng, 1, 15), 'UA_stock': pick(rng, 1, 25), 'theta_amb': pick(rng, 8, 30)}
    for tank in TANKS:
        given |= {f'theta_{tank}_{z + 1}_prev': str(round(t, 1)) for z, t in enumerate(sorted(rng.uniform(8, 58) for _ in range(4)))}
    return given


FIRST = {'V_tot_strat': '1000', 'V_tot_stock': '2000', 'Statut_UA_strat': 'certified', 'Statut_UA_stock': 'justified', 'UA_strat': '4', 'UA_stock': '6', 'theta_amb': '18',
         **{f'theta_{t}_{z}_prev': '50' for t in TANKS for z in range(1, 5)}}
# Cases chosen for a reason. The name says which.
NAMED = {
    'first-hour': FIRST,
    'later-hour': {**FIRST, 'theta_strat_1_prev': '41', 'theta_strat_2_prev': '47', 'theta_strat_3_prev': '52', 'theta_strat_4_prev': '55', 'theta_stock_1_prev': '12',
                   'theta_stock_2_prev': '23', 'theta_stock_3_prev': '37', 'theta_stock_4_prev': '44'},
    'small-stock-has-the-smallest-zone': {**FIRST, 'V_tot_stock': '400'},
    'number-of-draws-that-comes-out-whole': {**FIRST, 'V_tot_strat': '400', 'V_tot_stock': '260'},
    'other-proofs': {**FIRST, 'Statut_UA_strat': 'justified', 'Statut_UA_stock': 'certified'},
    'room-warmer-than-the-bottom': {**FIRST, 'theta_amb': '28', 'theta_stock_1_prev': '11'},
    'tanks-without-loss': {**FIRST, 'UA_strat': '0', 'UA_stock': '0'},
    'refused-no-stock': {**FIRST, 'V_tot_stock': '0'},
    'refused-no-strategic-tank': {**FIRST, 'V_tot_strat': '0'},
    'refused-negative-loss': {**FIRST, 'UA_strat': '-1'},
    'refused-negative-loss-of-the-stock': {**FIRST, 'UA_stock': '-1'},
}
# Limits at which no case can tell the two forms apart, and why.
AT_THE_LIMIT = {
    'domain: V_tot_strat > 0 -> V_tot_strat >= 0': 'A formula then divides by zero, which is refused too.',
    'domain: V_tot_stock > 0 -> V_tot_stock >= 0': 'A formula then divides by zero, which is refused too.',
}
