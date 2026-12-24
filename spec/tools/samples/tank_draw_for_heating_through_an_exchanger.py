from samples import pick


def draw(rng):
    back, water, pump, eps = float(pick(rng, 20, 40)), rng.uniform(0.1, 1.5), rng.uniform(0.1, 1.5), rng.uniform(0.3, 0.98)
    needed = back + water / (eps * min(water, pump)) * rng.uniform(3, 12)
    carried = 1160 * eps * min(water, pump) * (needed - back)
    number = rng.choice([1, 1, 1, 2, 3])
    asked = 0 if rng.random() < 0.06 else round(number * carried * rng.choice([1, 1, rng.uniform(0.05, 1), rng.uniform(0.05, 1), rng.uniform(1, 2.5)]))
    left = 0 if rng.random() < 0.08 else round(asked / number * rng.uniform(0.05, 1) - 0.5)
    zones = [pick(rng, back - 4, needed + 15) for _ in range(4)]
    if rng.random() < 0.5:
        zones.sort(key=float)
    if rng.random() < 0.05:
        water = 0
    return {'passage': rng.choice(['first', 'later']), 'appoint': rng.choice(['separate', 'other']), 'Q_req_CH': str(asked), 'Nb_assembl': str(number), 'qv_unit': f'{water:.3f}', 'theta_entrant': f'{back:.1f}',
            'qv_prim': f'{pump:.3f}', 'eps_eff': f'{eps:.3f}' if water else '0', 'theta_entree_ech': f'{needed:.1f}', 'Pw_circ_prim': rng.choice(['0', '45', '80']), 'z_p_ch': rng.choice('44321'),
            'V_z': rng.choice(['50', '125', '250', pick(rng, 25, 500, 0)]), 'Q_report_before': str(max(0, left)), 'puisage_before': 'stopped' if rng.random() < 0.15 else 'goes-on',
            'W_circ_prim_before': rng.choice(['0', '45']), **{f'theta_b{n + 1}_before': t for n, t in enumerate(zones)}}


ROOM = {'passage': 'first', 'appoint': 'other', 'Q_req_CH': '3000', 'Nb_assembl': '1', 'qv_unit': '0.4', 'theta_entrant': '30', 'qv_prim': '0.5', 'eps_eff': '0.8', 'theta_entree_ech': '42.5', 'Pw_circ_prim': '45',
        'z_p_ch': '4', 'V_z': '200', 'Q_report_before': '0', 'puisage_before': 'goes-on', 'W_circ_prim_before': '0', 'theta_b1_before': '38', 'theta_b2_before': '41', 'theta_b3_before': '48', 'theta_b4_before': '55'}
LATER = {**ROOM, 'passage': 'later', 'Q_report_before': '900', 'W_circ_prim_before': '45'}
COOL = {**ROOM, 'theta_b4_before': '40', 'theta_b3_before': '40'}
HELPED = {**COOL, 'appoint': 'separate'}

NAMED = {
    'warm-tank': ROOM,
    'warm-tank-with-a-small-zone': {**ROOM, 'V_z': '50'},
    'warm-tank-with-a-heater-behind-it': {**ROOM, 'appoint': 'separate'},
    'more-asked-than-the-networks-carry': {**ROOM, 'Q_req_CH': '9000'},
    'exactly-what-the-networks-carry': {**ROOM, 'Q_req_CH': '4642.696'},
    'later-pass-that-reaches-what-the-networks-carry': {**LATER, 'Q_req_CH': '9000', 'Q_report_before': '5000'},
    'later-pass-after-the-networks-are-full': {**LATER, 'Q_req_CH': '9000', 'Q_report_before': '4000'},
    'exactly-warm-enough': {**ROOM, 'theta_b4_before': '42.5', 'V_z': '600'},
    'tank-that-is-too-cool': COOL,
    'too-cool-in-a-later-pass': {**LATER, 'theta_b4_before': '40'},
    'too-cool-with-three-tanks': {**COOL, 'Nb_assembl': '3'},
    'lukewarm-tank': HELPED,
    'lukewarm-tank-with-a-small-zone': {**HELPED, 'V_z': '50'},
    'lukewarm-tank-and-a-small-demand': {**HELPED, 'Q_req_CH': '400'},
    'lukewarm-tank-and-more-asked-than-the-networks-carry': {**HELPED, 'Q_req_CH': '9000', 'V_z': '600'},
    'lukewarm-in-a-later-pass': {**LATER, 'appoint': 'separate', 'theta_b4_before': '40'},
    'exactly-as-cool-as-the-networks': {**HELPED, 'theta_b4_before': '30'},
    'cooler-than-the-networks': {**HELPED, 'theta_b4_before': '28'},
    'nothing-asked': {**ROOM, 'Q_req_CH': '0'},
    'later-pass': LATER,
    'later-pass-with-nothing-left': {**LATER, 'Q_report_before': '0'},
    'later-pass-after-the-draw-was-stopped': {**LATER, 'puisage_before': 'stopped'},
    'first-pass-forgets-the-hour-before': {**ROOM, 'puisage_before': 'stopped', 'W_circ_prim_before': '45', 'Q_report_before': '700'},
    'first-pass-forgets-the-pump-of-the-hour-before': {**COOL, 'W_circ_prim_before': '45'},
    'water-from-zone-3': {**ROOM, 'z_p_ch': '3'},
    'water-from-zone-2': {**HELPED, 'z_p_ch': '2'},
    'water-from-zone-1': {**HELPED, 'z_p_ch': '1'},
    'two-tanks': {**ROOM, 'Nb_assembl': '2'},
    'more-flow-in-the-networks': {**ROOM, 'qv_unit': '1', 'theta_entree_ech': '55', 'theta_b4_before': '60'},
    'networks-that-have-never-flowed': {**ROOM, 'qv_unit': '0', 'eps_eff': '0', 'theta_entree_ech': '30'},
    'networks-that-ask-for-no-warmer-water': {**ROOM, 'theta_entree_ech': '30'},
    'perfect-exchanger': {**ROOM, 'eps_eff': '1', 'theta_entree_ech': '40'},
    'rest-just-above-the-demand-by-rounding': {**LATER, 'Q_report_before': '3000.000000001'},
    'refused-negative-demand': {**ROOM, 'Q_req_CH': '-1'},
    'refused-negative-rest': {**LATER, 'Q_report_before': '-1'},
    'refused-more-left-than-asked': {**LATER, 'Q_report_before': '3001'},
    'refused-no-tank': {**ROOM, 'Nb_assembl': '0'},
    'refused-half-a-tank': {**ROOM, 'Nb_assembl': '1.5'},
    'refused-zone-5': {**ROOM, 'z_p_ch': '5'},
    'refused-zone-0': {**ROOM, 'z_p_ch': '0'},
    'refused-negative-flow': {**ROOM, 'qv_unit': '-0.1'},
    'refused-no-flow-from-the-tank': {**ROOM, 'qv_prim': '0'},
    'refused-empty-zone': {**ROOM, 'V_z': '0'},
    'refused-more-than-a-perfect-exchanger': {**ROOM, 'eps_eff': '1.01'},
    'refused-negative-effectiveness': {**ROOM, 'eps_eff': '-0.1'},
    'refused-exchanger-that-is-cooler-than-the-networks': {**ROOM, 'theta_entree_ech': '29'},
    'refused-heat-without-flow': {**ROOM, 'qv_unit': '0'},
    'refused-negative-pump': {**ROOM, 'Pw_circ_prim': '-1'},
    'refused-negative-pump-before': {**LATER, 'W_circ_prim_before': '-1'},
}
