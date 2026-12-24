from samples import pick


def draw(rng):
    cold, deliver = pick(rng, 5, 18), rng.choice(['53', '55', '48'])
    hot, warm, eps = rng.uniform(0.2, 0.9), rng.uniform(0.2, 1.5), rng.uniform(0.5, 0.98)
    needed = float(cold) + hot / (eps * min(hot, warm)) * (float(deliver) - float(cold)) + 0.01
    whole = '0' if rng.random() < 0.08 else pick(rng, 50, 8000, 0)
    top = pick(rng, needed, needed + 12) if rng.random() < 0.35 else (pick(rng, float(cold), needed) if rng.random() < 0.92 else pick(rng, 3, float(cold)))
    return {'passage': 'later' if rng.random() < 0.45 else 'first', 'Q_req_ECS': whole, 'Q_rechauf_boucle': rng.choice(['0', '0', str(round(float(whole) * rng.random()))]), 'Nb_assembl': rng.choice(['1', '1', '1', '3']),
            'qv_aval': f'{hot:.3f}', 'theta_retour_aval': cold, 'theta_depart_aval': deliver, 'Type_Circulateur': rng.choice(['constant', 'variable']), 'qv_prim': f'{warm:.3f}', 'eps_eff': f'{eps:.3f}', 'theta_entree_ech': f'{needed:.1f}',
            'V_z': rng.choice(['50', '75', '125', pick(rng, 20, 300, 0)]), 'Q_report_before': '0' if rng.random() < 0.15 else pick(rng, 50, 5000, 0), 'puisage_before': 'stopped' if rng.random() < 0.2 else 'goes-on', 'theta_b4_before': top}


COOL = {'passage': 'first', 'Q_req_ECS': '2000', 'Q_rechauf_boucle': '0', 'Nb_assembl': '1', 'qv_aval': '0.45', 'theta_retour_aval': '10', 'theta_depart_aval': '55', 'Type_Circulateur': 'constant', 'qv_prim': '0.45', 'eps_eff': '0.8', 'theta_entree_ech': '66.25',
        'V_z': '100', 'Q_report_before': '0', 'puisage_before': 'goes-on', 'theta_b4_before': '40'}
WARM = {**COOL, 'theta_b4_before': '70'}
LATER = {**COOL, 'passage': 'later', 'Q_report_before': '900'}

NAMED = {
    'lukewarm-tank': COOL,
    'lukewarm-tank-with-a-pump-that-follows-the-draw': {**COOL, 'Type_Circulateur': 'variable'},
    'lukewarm-tank-and-twice-the-flow': {**COOL, 'qv_prim': '0.9'},
    'lukewarm-tank-and-half-the-flow': {**COOL, 'qv_prim': '0.225', 'theta_entree_ech': '122.5'},
    'lukewarm-water-runs-out': {**COOL, 'Q_req_ECS': '9000'},
    'warm-tank': WARM,
    'warm-tank-with-a-pump-that-follows-the-draw': {**WARM, 'Type_Circulateur': 'variable'},
    'warm-water-runs-out': {**WARM, 'Q_req_ECS': '9000'},
    'exactly-warm-enough': {**COOL, 'theta_b4_before': '66.25'},
    'exactly-as-cold-as-the-mains': {**COOL, 'theta_b4_before': '10'},
    'colder-than-the-mains': {**COOL, 'theta_b4_before': '8'},
    'nothing-asked': {**COOL, 'Q_req_ECS': '0'},
    'later-pass-of-lukewarm-water': LATER,
    'later-pass-of-warm-water': {**LATER, 'theta_b4_before': '70'},
    'later-pass-after-the-draw-was-stopped': {**LATER, 'puisage_before': 'stopped'},
    'later-pass-with-nothing-left': {**LATER, 'Q_report_before': '0'},
    'first-pass-forgets-the-hour-before': {**COOL, 'Q_report_before': '900', 'puisage_before': 'stopped'},
    'a-loop-takes-a-part': {**COOL, 'Q_rechauf_boucle': '600'},
    'three-tanks-with-a-loop': {**COOL, 'Q_rechauf_boucle': '600', 'Nb_assembl': '3'},
    'refused-loop-that-asks-more-than-all': {**COOL, 'Q_rechauf_boucle': '2001'},
    'refused-loop-that-gives-heat': {**COOL, 'Q_rechauf_boucle': '-1'},
    'refused-negative-rest': {**LATER, 'Q_report_before': '-1'},
    'refused-no-tank': {**COOL, 'Nb_assembl': '0'},
    'refused-half-a-tank': {**COOL, 'Nb_assembl': '1.5'},
    'refused-no-hot-water': {**COOL, 'qv_aval': '0'},
    'refused-no-flow-from-the-tank': {**COOL, 'qv_prim': '0'},
    'refused-empty-zone': {**COOL, 'V_z': '0'},
    'refused-exchanger-that-passes-nothing': {**COOL, 'eps_eff': '0'},
    'perfect-exchanger': {**COOL, 'eps_eff': '1', 'theta_entree_ech': '55'},
    'refused-more-than-a-perfect-exchanger': {**COOL, 'eps_eff': '1.01'},
    'refused-water-that-is-not-heated': {**COOL, 'theta_retour_aval': '55'},
    'refused-exchanger-that-is-cooler-than-the-hot-water': {**COOL, 'theta_entree_ech': '54'},
}

AT_THE_LIMIT = {
    'domain: qv_aval > 0 -> qv_aval >= 0': 'Refused either way: an equation divides by it.',
    'domain: qv_prim > 0 -> qv_prim >= 0': 'Refused either way: an equation divides by it.',
    'domain: theta_retour_aval < theta_depart_aval -> theta_retour_aval <= theta_depart_aval': 'Refused either way: an equation divides by the difference.',
}
