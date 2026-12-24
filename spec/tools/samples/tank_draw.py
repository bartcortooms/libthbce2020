from samples import pick

SMALLEST = {'passage': 'first', 'Nb_assembl': '1', 'theta_entrant': '10', 'theta_depart_aval_ECS': '53', 'V_z': '50',
            'Q_report_before': '0', 'V_p_before': '0', 'theta_b4_before': '55', 'Q_report_hour_1': '0',
            'service': 'hot-water', 'Q_req_CH': '0', 'theta_depart_aval_ch': '0', 'z_p_ch': '4', 'theta_b1_before': '15', 'theta_b2_before': '30', 'theta_b3_before': '45', 'theta_c_base': '55'}


def draw(rng):
    later, heating = rng.random() < 0.4, rng.random() < 0.5
    back = pick(rng, 20, 45)
    water = sorted((pick(rng, 20, 65) for _ in range(3)), key=float)
    return {
        'service': 'heating' if heating else 'hot-water',
        'Q_req_CH': '0' if rng.random() < 0.1 else pick(rng, 50, 9000, 0),
        'theta_depart_aval_ch': pick(rng, float(back), float(back) + 15),
        'z_p_ch': rng.choice('1233444'),
        'theta_b1_before': water[0], 'theta_b2_before': water[1], 'theta_b3_before': water[2],
        'theta_c_base': rng.choice(['55', '60', '65']),
        'passage': 'later' if later else 'first',
        'Q_req_ECS': '0' if rng.random() < 0.1 else pick(rng, 50, 6000, 0),
        'Nb_assembl': rng.choice(['1', '1', '1', '2', '4']),
        'theta_entrant': back if heating else pick(rng, 4, 20),
        'theta_depart_aval_ECS': rng.choice(['53', '53', '48', pick(rng, 40, 55, 0)]),
        'V_z': rng.choice(['50', '75', pick(rng, 5, 100, 0)]),
        'Q_report_before': '0' if rng.random() < 0.2 else pick(rng, 50, 4000, 0),
        'V_p_before': pick(rng, 0, 150) if later else rng.choice(['0', '40']),
        'theta_b4_before': pick(rng, 53.1, 70) if rng.random() < 0.7 else pick(rng, 15, 55),
        'Q_report_hour_1': '0' if rng.random() < 0.6 else pick(rng, 50, 2000, 0),
    }


# 50 L from 30 to 45 °C take 50 * 1.163 * 15 = 872.25 Wh.
ROOMS = {**SMALLEST, 'service': 'heating', 'Q_req_ECS': '0', 'theta_depart_aval_ECS': '0', 'Q_req_CH': '500', 'theta_entrant': '30', 'theta_depart_aval_ch': '35',
         'theta_b1_before': '32', 'theta_b2_before': '38', 'theta_b3_before': '42', 'theta_b4_before': '45', 'theta_c_base': '45'}

# 20 L from 10 to 55 °C take 20 * 1.163 * 45 = 1046.7 Wh, and a zone of 50 L holds 2616.75 Wh.
NAMED = {
    'draw-of-20-litres': {**SMALLEST, 'Q_req_ECS': '1046.7'},
    'hour-without-demand': {**SMALLEST, 'Q_req_ECS': '0'},
    'draw-of-exactly-one-zone': {**SMALLEST, 'Q_req_ECS': '2616.75'},
    'more-than-one-zone': {**SMALLEST, 'Q_req_ECS': '3000'},
    'second-pass': {**SMALLEST, 'passage': 'later', 'Q_req_ECS': '3000', 'Q_report_before': '383.25', 'V_p_before': '50', 'theta_b4_before': '54'},
    'later-pass-with-nothing-left': {**SMALLEST, 'passage': 'later', 'Q_req_ECS': '1046.7', 'V_p_before': '20', 'theta_b4_before': '54'},
    'later-pass-with-a-top-that-is-too-cool': {**SMALLEST, 'passage': 'later', 'Q_req_ECS': '3000', 'Q_report_before': '383.25', 'V_p_before': '50', 'theta_b4_before': '49'},
    'first-hour-of-the-year': {**SMALLEST, 'Q_req_ECS': '1046.7', 'theta_b4_before': '50'},
    'first-hour-of-the-year-with-48-degrees': {**SMALLEST, 'Q_req_ECS': '1046.7', 'theta_b4_before': '50', 'theta_depart_aval_ECS': '48'},
    'top-exactly-at-the-temperature-to-deliver': {**SMALLEST, 'Q_req_ECS': '1046.7', 'theta_b4_before': '53'},
    'three-tanks': {**SMALLEST, 'Q_req_ECS': '3140.1', 'Nb_assembl': '3'},
    'energy-left-from-the-hour-before': {**SMALLEST, 'Q_req_ECS': '1046.7', 'Q_report_hour_1': '523.35'},
    'first-pass-forgets-the-last-hour': {**SMALLEST, 'Q_req_ECS': '1046.7', 'Q_report_before': '900', 'V_p_before': '70'},
    'heating-from-the-top': ROOMS,
    'heating-that-needs-more-than-one-zone': {**ROOMS, 'Q_req_CH': '2000'},
    'heating-of-exactly-one-zone': {**ROOMS, 'Q_req_CH': '872.25'},
    'heating-second-pass': {**ROOMS, 'passage': 'later', 'Q_req_CH': '2000', 'Q_report_before': '1127.75', 'V_p_before': '50', 'theta_b4_before': '42'},
    'heating-from-zone-3': {**ROOMS, 'z_p_ch': '3'},
    'heating-from-zone-2': {**ROOMS, 'z_p_ch': '2'},
    'heating-from-zone-1-that-is-too-cool': {**ROOMS, 'z_p_ch': '1'},
    'heating-from-zone-1': {**ROOMS, 'z_p_ch': '1', 'theta_b1_before': '40'},
    'heating-with-the-tank-exactly-at-the-departure': {**ROOMS, 'theta_depart_aval_ch': '45'},
    'heating-without-demand-and-pipes-at-rest': {**ROOMS, 'Q_req_CH': '0', 'theta_entrant': '20', 'theta_depart_aval_ch': '20'},
    'heating-with-water-that-gives-nothing': {**ROOMS, 'theta_entrant': '35'},
    'heating-with-everything-equal': {**ROOMS, 'theta_entrant': '45', 'theta_depart_aval_ch': '45'},
    'heating-departure-above-the-setpoint': {**ROOMS, 'theta_depart_aval_ch': '50', 'theta_entrant': '40'},
    'heating-with-two-tanks': {**ROOMS, 'Nb_assembl': '2'},
    'heating-with-a-rest-of-the-hour-before': {**ROOMS, 'Q_report_hour_1': '100'},
    'hot-water-of-a-tank-for-both-at-65': {**SMALLEST, 'Q_req_ECS': '1046.7', 'Q_req_CH': '3000', 'theta_depart_aval_ECS': '58', 'theta_depart_aval_ch': '50', 'z_p_ch': '3', 'theta_b4_before': '65', 'theta_c_base': '65'},
    'refused-heating-return-above-the-departure': {**ROOMS, 'theta_entrant': '36'},
    'refused-negative-heating': {**ROOMS, 'Q_req_CH': '-1'},
    'refused-zone-5': {**ROOMS, 'z_p_ch': '5'},
    'refused-zone-0-with-hot-water': {**SMALLEST, 'Q_req_ECS': '1000', 'z_p_ch': '0'},
    'refused-empty-zone': {**SMALLEST, 'Q_req_ECS': '1000', 'V_z': '0'},
    'refused-negative-demand': {**SMALLEST, 'Q_req_ECS': '-1'},
    'refused-no-tank': {**SMALLEST, 'Q_req_ECS': '1000', 'Nb_assembl': '0'},
    'refused-one-tank-and-a-half': {**SMALLEST, 'Q_req_ECS': '1000', 'Nb_assembl': '1.5'},
    'refused-entering-water-as-warm-as-the-water-to-deliver': {**SMALLEST, 'Q_req_ECS': '1000', 'theta_entrant': '53'},
    'delivery-at-55-from-a-tank-at-55': {**SMALLEST, 'Q_req_ECS': '1046.7', 'theta_depart_aval_ECS': '55'},
    'refused-delivery-above-the-setpoint': {**SMALLEST, 'Q_req_ECS': '1000', 'theta_depart_aval_ECS': '56', 'theta_b4_before': '60'},
    'refused-negative-rest-of-a-pass': {**SMALLEST, 'passage': 'later', 'Q_req_ECS': '1000', 'Q_report_before': '-1'},
    'refused-negative-rest-of-an-hour': {**SMALLEST, 'Q_req_ECS': '1000', 'Q_report_hour_1': '-1'},
    'refused-negative-water': {**SMALLEST, 'passage': 'later', 'Q_req_ECS': '1000', 'V_p_before': '-1'},
}

AT_THE_LIMIT = {}
