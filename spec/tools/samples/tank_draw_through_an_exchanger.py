from samples import pick


def asked(rng, most):
    whole = '0' if rng.random() < 0.1 else pick(rng, 50, most, 0)
    return {'Q_req_ECS': whole, 'Q_rechauf_boucle': rng.choice(['0', '0', whole, str(round(float(whole) * rng.random()))])}


def draw(rng):
    needed = pick(rng, 54, 60)
    return {'passage': 'later' if rng.random() < 0.4 else 'first', **asked(rng, 6000), 'Nb_assembl': rng.choice(['1', '1', '1', '2']), 'qv_aval': pick(rng, 0.2, 0.9, 3), 'theta_retour_aval': pick(rng, 5, 20),
            'theta_depart_aval': rng.choice(['53', '53', '48']), 'Type_Circulateur': rng.choice(['constant', 'variable']), 'qv_prim': pick(rng, 0.2, 2, 3), 'eps_eff': pick(rng, 0.4, 0.99, 3), 'theta_entree_ech': needed,
            'V_z': rng.choice(['50', '75', '125', pick(rng, 20, 200, 0)]), 'Q_report_before': '0' if rng.random() < 0.2 else pick(rng, 50, 4000, 0), 'theta_b4_before': pick(rng, 30, float(needed)) if rng.random() < 0.3 else pick(rng, float(needed), 70)}


HOT = {'passage': 'first', 'Q_req_ECS': '1500', 'Q_rechauf_boucle': '0', 'Nb_assembl': '1', 'qv_aval': '0.24', 'theta_retour_aval': '12', 'theta_depart_aval': '53', 'Type_Circulateur': 'constant', 'qv_prim': '1.2', 'eps_eff': '0.98', 'theta_entree_ech': '53.9', 'V_z': '50', 'Q_report_before': '0', 'theta_b4_before': '60'}
USED = {**HOT, 'passage': 'later', 'Q_report_before': '300'}
FOLLOWS = {**HOT, 'Type_Circulateur': 'variable', 'qv_prim': '0.384'}

NAMED = {
    'first-pass-from-a-hot-tank': HOT,
    'second-pass': USED,
    'pump-that-follows-the-draw': FOLLOWS,
    'less-flow-on-the-side-of-the-tank': {**HOT, 'qv_prim': '0.2'},
    'nothing-asked': {**HOT, 'Q_req_ECS': '0'},
    'a-loop-takes-a-part': {**HOT, 'Q_rechauf_boucle': '600'},
    'only-the-loop-asks': {**HOT, 'Q_rechauf_boucle': '1500'},
    'two-tanks-with-a-loop': {**HOT, 'Q_rechauf_boucle': '600', 'Nb_assembl': '2'},
    'a-loop-has-no-effect-in-a-later-pass': {**USED, 'Q_rechauf_boucle': '600'},
    'refused-loop-that-asks-more-than-all': {**HOT, 'Q_rechauf_boucle': '1501'},
    'refused-loop-that-gives-heat': {**HOT, 'Q_rechauf_boucle': '-1'},
    'nothing-left': {**USED, 'Q_report_before': '0'},
    'tank-too-cool': {**HOT, 'theta_b4_before': '53'},
    'too-cool-in-a-later-pass': {**USED, 'theta_b4_before': '53'},
    'exactly-warm-enough': {**HOT, 'theta_b4_before': '53.9'},
    'two-tanks': {**HOT, 'Nb_assembl': '2'},
    'a-zone-is-not-enough': {**HOT, 'V_z': '20', 'Q_req_ECS': '4000'},
    'refused-negative-demand': {**HOT, 'Q_req_ECS': '-1'},
    'refused-negative-rest': {**USED, 'Q_report_before': '-1'},
    'refused-no-tank': {**HOT, 'Nb_assembl': '0'},
    'refused-half-a-tank': {**HOT, 'Nb_assembl': '1.5'},
    'refused-no-hot-water': {**HOT, 'qv_aval': '0'},
    'refused-no-flow-from-the-tank': {**HOT, 'qv_prim': '0'},
    'refused-no-volume': {**HOT, 'V_z': '0'},
    'refused-exchanger-that-passes-nothing': {**HOT, 'eps_eff': '0'},
    'perfect-exchanger': {**HOT, 'eps_eff': '1', 'theta_entree_ech': '53'},
    'refused-more-than-a-perfect-exchanger': {**HOT, 'eps_eff': '1.01'},
    'refused-water-that-is-not-heated': {**HOT, 'theta_retour_aval': '53'},
    'refused-exchanger-that-is-cooler-than-the-hot-water': {**HOT, 'theta_entree_ech': '52'},
}

AT_THE_LIMIT = {
    'domain: qv_prim > 0 -> qv_prim >= 0': 'Refused either way: an equation divides by it.',
}
