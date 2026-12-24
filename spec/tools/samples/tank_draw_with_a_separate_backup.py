from samples import pick

SMALLEST = {'installation': 'one-tank', 'passage': 'first', 'Q_req_ECS': '1500.27', 'Nb_assembl': '1', 'theta_entrant': '10', 'theta_depart_aval_ECS': '53', 'V_z': '50',
            'service': 'hot-water', 'Q_req_CH': '0', 'theta_depart_aval_ch': '0', 'z_p_ch': '4', 'theta_b1_before': '20', 'theta_b2_before': '30', 'theta_b3_before': '40',
            'Q_report_before': '0', 'V_p_before': '0', 'boucle_before': 'goes-on', 'theta_b4_before': '60'}
ROOMS = {**SMALLEST, 'service': 'heating', 'Q_req_ECS': '0', 'Q_req_CH': '581.5', 'theta_depart_aval_ECS': '0', 'theta_depart_aval_ch': '40', 'theta_entrant': '30', 'z_p_ch': '3', 'theta_b1_before': '32', 'theta_b2_before': '36', 'theta_b3_before': '42', 'theta_b4_before': '44'}
LATER = {**SMALLEST, 'passage': 'later', 'Q_req_ECS': '4000', 'Q_report_before': '1092.5', 'V_p_before': '50'}


def draw(rng):
    later, heating = rng.random() < 0.45, rng.random() < 0.4
    back = pick(rng, 20, 45)
    zones = sorted((pick(rng, 18, 65) for _ in range(3)), key=float)
    return {
        'installation': 'one-tank' if heating else rng.choice(['one-tank', 'shared-loop']),
        'service': 'heating' if heating else 'hot-water',
        'Q_req_CH': '0' if rng.random() < 0.08 else pick(rng, 50, 6000, 0),
        'theta_depart_aval_ch': back if rng.random() < 0.1 else str(round(float(back) + rng.uniform(1, 12), 1)),
        'z_p_ch': rng.choice('12344'),
        **dict(zip(('theta_b1_before', 'theta_b2_before', 'theta_b3_before'), zones)),
        'passage': 'later' if later else 'first',
        'Q_req_ECS': '0' if rng.random() < 0.08 else pick(rng, 50, 6000, 0),
        'Nb_assembl': rng.choice(['1', '1', '1', '2', '12']),
        'theta_entrant': back if heating else pick(rng, 4, 20),
        'theta_depart_aval_ECS': rng.choice(['53', '53', '48', pick(rng, 40, 60, 0)]),
        'V_z': rng.choice(['50', '75', pick(rng, 5, 100, 0)]),
        'Q_report_before': '0' if rng.random() < 0.15 else pick(rng, 50, 4000, 0),
        'V_p_before': pick(rng, 0, 150) if later else rng.choice(['0', '40']),
        'boucle_before': 'left' if rng.random() < 0.25 else 'goes-on',
        'theta_b4_before': pick(rng, 53, 85) if rng.random() < 0.4 else pick(rng, 3, 60),
    }


# 30 L from 10 to 53 °C take 30 * 1.163 * 43 = 1500.27 Wh. A zone of 50 L at 60 °C holds 2907.5 Wh above 10 °C.
NAMED = {
    'warm-tank': SMALLEST,
    'lukewarm-tank': {**SMALLEST, 'theta_b4_before': '40'},
    'lukewarm-tank-with-too-small-a-zone': {**SMALLEST, 'Q_req_ECS': '4000.72', 'theta_b4_before': '40'},
    'warm-tank-that-needs-a-second-pass': {**SMALLEST, 'Q_req_ECS': '4000'},
    'second-pass-with-warm-water': {**LATER, 'theta_b4_before': '58'},
    'second-pass-with-lukewarm-water': {**LATER, 'theta_b4_before': '35'},
    'second-pass-after-the-loop-was-left': {**LATER, 'boucle_before': 'left', 'theta_b4_before': '35'},
    'warm-water-after-the-loop-was-left': {**LATER, 'boucle_before': 'left', 'theta_b4_before': '58'},
    'later-pass-with-nothing-left': {**LATER, 'Q_report_before': '0', 'theta_b4_before': '58'},
    'first-pass-forgets-the-hour-before': {**SMALLEST, 'Q_report_before': '900', 'V_p_before': '70', 'boucle_before': 'left'},
    'hour-without-demand': {**SMALLEST, 'Q_req_ECS': '0'},
    'first-hour-of-the-year': {**SMALLEST, 'theta_b4_before': '50'},
    'top-exactly-at-the-temperature-to-deliver': {**SMALLEST, 'Q_req_ECS': '4000', 'theta_b4_before': '53'},
    'top-exactly-as-cold-as-the-mains': {**SMALLEST, 'theta_b4_before': '10'},
    'later-pass-exactly-at-the-temperature-to-deliver': {**LATER, 'theta_b4_before': '53'},
    'later-pass-exactly-as-cold-as-the-mains': {**LATER, 'theta_b4_before': '10'},
    'later-pass-of-a-shared-loop-exactly-as-cold-as-the-mains': {**LATER, 'installation': 'shared-loop', 'theta_b4_before': '10'},
    'shared-loop-with-a-warm-tank': {**SMALLEST, 'installation': 'shared-loop'},
    'shared-loop-with-a-lukewarm-tank': {**SMALLEST, 'installation': 'shared-loop', 'theta_b4_before': '40'},
    'shared-loop-exactly-at-the-temperature-to-deliver': {**SMALLEST, 'installation': 'shared-loop', 'Q_req_ECS': '4000', 'theta_b4_before': '53'},
    'shared-loop-exactly-as-cold-as-the-mains': {**SMALLEST, 'installation': 'shared-loop', 'theta_b4_before': '10'},
    'top-colder-than-the-mains': {**SMALLEST, 'theta_entrant': '18', 'theta_b4_before': '16'},
    'later-pass-with-a-top-colder-than-the-mains': {**LATER, 'theta_entrant': '18', 'theta_b4_before': '16'},
    'draw-of-exactly-one-warm-zone': {**SMALLEST, 'Q_req_ECS': '2907.5'},
    'draw-of-exactly-one-lukewarm-zone': {**SMALLEST, 'Q_req_ECS': '2500.45', 'theta_b4_before': '40'},
    'twenty-tanks': {**SMALLEST, 'installation': 'shared-loop', 'Q_req_ECS': '30005.4', 'Nb_assembl': '20', 'theta_b4_before': '40'},
    'heating-from-a-warm-zone': ROOMS,
    'heating-from-a-lukewarm-zone': {**ROOMS, 'z_p_ch': '2'},
    'heating-from-the-lowest-zone': {**ROOMS, 'z_p_ch': '1'},
    'heating-from-the-top': {**ROOMS, 'z_p_ch': '4', 'Q_req_CH': '5000'},
    'heating-from-a-zone-colder-than-the-return': {**ROOMS, 'z_p_ch': '1', 'theta_b1_before': '28'},
    'heating-at-exactly-the-temperature-to-deliver': {**ROOMS, 'theta_b3_before': '40'},
    'heating-networks-at-rest-as-warm-as-the-zone': {**ROOMS, 'Q_req_CH': '0', 'theta_depart_aval_ch': '30', 'theta_b3_before': '30'},
    'heating-networks-at-rest-under-a-warm-zone': {**ROOMS, 'theta_depart_aval_ch': '30'},
    'later-pass-for-the-heating': {**ROOMS, 'passage': 'later', 'Q_report_before': '700', 'V_p_before': '50'},
    'later-pass-for-the-heating-after-the-loop-was-left': {**ROOMS, 'passage': 'later', 'Q_report_before': '700', 'V_p_before': '50', 'boucle_before': 'left'},
    'refused-heating-on-shared-collectors': {**ROOMS, 'installation': 'shared-loop'},
    'refused-heating-water-that-comes-back-too-warm': {**ROOMS, 'theta_entrant': '41'},
    'refused-heating-from-zone-5': {**ROOMS, 'z_p_ch': '5'},
    'refused-negative-demand-for-the-rooms': {**ROOMS, 'Q_req_CH': '-1'},
    'refused-empty-zone': {**SMALLEST, 'V_z': '0'},
    'refused-negative-demand': {**SMALLEST, 'Q_req_ECS': '-1'},
    'refused-no-tank': {**SMALLEST, 'Nb_assembl': '0'},
    'refused-one-tank-and-a-half': {**SMALLEST, 'Nb_assembl': '1.5'},
    'refused-entering-water-as-warm-as-the-water-to-deliver': {**SMALLEST, 'theta_entrant': '53'},
    'refused-negative-rest-of-a-pass': {**LATER, 'Q_report_before': '-1'},
    'refused-negative-water': {**LATER, 'V_p_before': '-1'},
}

AT_THE_LIMIT = {}
