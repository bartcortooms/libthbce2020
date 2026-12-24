from samples import pick


def asked(rng, most):
    whole = '0' if rng.random() < 0.1 else pick(rng, 50, most, 0)
    return {'Q_req_ECS': whole, 'Q_rechauf_boucle': rng.choice(['0', '0', whole, str(round(float(whole) * rng.random()))])}


def draw(rng):
    water = sorted((pick(rng, 15, 65) for _ in range(4)), key=float) if rng.random() < 0.5 else sorted((pick(rng, 52, 66) for _ in range(4)), key=float)
    return {'passage': 'later' if rng.random() < 0.4 else 'first', **asked(rng, 5000), 'Nb_assembl': rng.choice(['1', '1', '1', '2']), 'qv_aval': pick(rng, 0.2, 0.9, 3),
            'theta_retour_aval': pick(rng, 5, 20), 'theta_depart_aval': rng.choice(['53', '53', '48', '55']), 'UA_ech_z': rng.choice([pick(rng, 100, 700, 0), pick(rng, 700, 3000, 0)]), 'V_z': rng.choice(['50', '75', '125', pick(rng, 20, 200, 0)]),
            'Q_report_before': '0' if rng.random() < 0.2 else pick(rng, 50, 4000, 0), 'Q_non_assuree_before': '0' if rng.random() < 0.5 else pick(rng, 5, 900, 0), **{f'theta_b{i + 1}_before': t for i, t in enumerate(water)}}


# 200 L hold 464.27 Wh for 2 degrees.
HOT = {'passage': 'first', 'Q_req_ECS': '1500', 'Q_rechauf_boucle': '0', 'Nb_assembl': '1', 'qv_aval': '0.24', 'theta_retour_aval': '12', 'theta_depart_aval': '53', 'UA_ech_z': '371', 'V_z': '50', 'Q_report_before': '0', 'Q_non_assuree_before': '0',
       'theta_b1_before': '55', 'theta_b2_before': '55', 'theta_b3_before': '55', 'theta_b4_before': '55'}
USED = {**HOT, 'passage': 'later', 'Q_report_before': '900', 'theta_b1_before': '50', 'theta_b2_before': '54', 'theta_b3_before': '55', 'theta_b4_before': '55'}
LARGE = {**HOT, 'UA_ech_z': '1500'}

NAMED = {
    'first-pass-from-a-hot-tank': HOT,
    'second-pass': USED,
    'last-bit': {**USED, 'Q_report_before': '120'},
    'nothing-asked': {**HOT, 'Q_req_ECS': '0'},
    'a-loop-takes-a-part': {**HOT, 'Q_rechauf_boucle': '600'},
    'only-the-loop-asks': {**HOT, 'Q_rechauf_boucle': '1500'},
    'two-tanks-with-a-loop': {**HOT, 'Q_rechauf_boucle': '600', 'Nb_assembl': '2'},
    'a-loop-has-no-effect-in-a-later-pass': {**USED, 'Q_rechauf_boucle': '600'},
    'refused-loop-that-asks-more-than-all': {**HOT, 'Q_rechauf_boucle': '1501'},
    'refused-loop-that-gives-heat': {**HOT, 'Q_rechauf_boucle': '-1'},
    'third-pass-after-lukewarm-ones': {**USED, 'Q_non_assuree_before': '340', 'theta_b1_before': '20', 'theta_b2_before': '30', 'theta_b3_before': '45', 'theta_b4_before': '52'},
    'first-pass-forgets-the-hour-before': {**HOT, 'Q_report_before': '900', 'Q_non_assuree_before': '340'},
    'small-need-from-a-lukewarm-tank': {**HOT, 'Q_req_ECS': '300', 'theta_b1_before': '20', 'theta_b2_before': '30', 'theta_b3_before': '45', 'theta_b4_before': '52'},
    'as-cold-as-the-mains': {**HOT, 'theta_b1_before': '12', 'theta_b2_before': '12', 'theta_b3_before': '12', 'theta_b4_before': '12'},
    'a-zone-runs-out-under-lukewarm-water': {**LARGE, 'theta_depart_aval': '18', 'theta_b1_before': '12', 'theta_b2_before': '12', 'theta_b3_before': '12', 'theta_b4_before': '14'},
    'a-zone-runs-out-under-warm-water': {**LARGE, 'theta_depart_aval': '13', 'theta_b1_before': '12', 'theta_b2_before': '12', 'theta_b3_before': '12', 'theta_b4_before': '13.5'},
    'refused-heat-taken-from-the-heater': {**USED, 'Q_non_assuree_before': '-1'},
    'nothing-left': {**USED, 'Q_report_before': '0'},
    'tank-that-is-lukewarm': {**HOT, 'theta_b1_before': '20', 'theta_b2_before': '30', 'theta_b3_before': '45', 'theta_b4_before': '52'},
    'two-tanks': {**HOT, 'Nb_assembl': '2'},
    'large-coil': LARGE,
    'large-coil-in-a-tank-of-50-degrees': {**LARGE, 'theta_b1_before': '50', 'theta_b2_before': '50', 'theta_b3_before': '50', 'theta_b4_before': '50'},
    'large-coil-and-a-cooler-zone-above': {**LARGE, 'theta_b1_before': '60', 'theta_b2_before': '58', 'theta_b3_before': '58', 'theta_b4_before': '60'},
    'bottom-colder-than-the-water': {**HOT, 'theta_b1_before': '10', 'theta_b4_before': '60', 'theta_b3_before': '60', 'theta_b2_before': '40', 'UA_ech_z': '900'},
    'bottom-nearly-at-the-cold-water': {**HOT, 'theta_b1_before': '12.5', 'theta_b2_before': '13', 'theta_b3_before': '60', 'theta_b4_before': '65', 'UA_ech_z': '1200', 'V_z': '200'},
    'water-exactly-warm-enough': {**LARGE, 'theta_b1_before': '53', 'theta_b2_before': '53', 'theta_b3_before': '53', 'theta_b4_before': '53'},
    'refused-negative-demand': {**HOT, 'Q_req_ECS': '-1'},
    'refused-negative-rest': {**USED, 'Q_report_before': '-1'},
    'refused-no-tank': {**HOT, 'Nb_assembl': '0'},
    'refused-half-a-tank': {**HOT, 'Nb_assembl': '1.5'},
    'refused-no-flow': {**HOT, 'qv_aval': '0'},
    'refused-no-coil': {**HOT, 'UA_ech_z': '0'},
    'refused-no-volume': {**HOT, 'V_z': '0'},
    'refused-water-that-is-not-heated': {**HOT, 'theta_retour_aval': '53'},
}

AT_THE_LIMIT = {
    'domain: UA_ech_z > 0 -> UA_ech_z >= 0': 'Refused either way: a coil that passes nothing divides 0 by 0.',
    'domain: theta_retour_aval < theta_depart_aval -> theta_retour_aval <= theta_depart_aval': 'Refused either way: an equation divides by the difference.',
    'domain: qv_aval > 0 -> qv_aval >= 0': 'Refused either way: an equation divides by it.',
}
