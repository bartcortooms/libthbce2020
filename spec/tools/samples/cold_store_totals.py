from samples import pick


def draw(rng):
    water, rooms, before = [0 if rng.random() < 0.25 else rng.randint(100, 20000) for _ in range(3)]
    before = before if rng.random() < 0.4 else 0
    winter = rng.random() < 0.8
    return {'Aut_ch': str(int(winter)), 'Q_req_ECS': str(water), 'Q_req_CH': str(rooms if winter else 0), 'Q_cons_eau_ecs': pick(rng, 0, 1500) if winter else '0', 'Q_cons_eau_ch': pick(rng, 0, 1500) if winter else '0',
            'Q_cons_CO2_ecs': pick(rng, 0, 9000), 'Q_cons_CO2_ch': pick(rng, 0, 9000) if winter else '0', 'W_aux_pro_ecs': pick(rng, 0, 60) if winter else '0', 'W_aux_pro_ch': pick(rng, 0, 60) if winter else '0',
            'Q_reste_ECS': str(rng.choice([0, 0, rng.randint(0, water + before)])), 'Q_reste_CH': str(rng.choice([0, 0, rng.randint(0, rooms)]) if winter else 0),
            'phi_pertes': pick(rng, -40, 300), 'Id_pos_gen': rng.choice(['0', '1']), 'Q_report_hour_1': str(before), 'nbh_report_1': str(rng.choice([0, 1, 23, 24, 25, rng.randint(0, 40)]))}


WINTER = {'Aut_ch': '1', 'Q_req_ECS': '8200', 'Q_req_CH': '9300', 'Q_cons_eau_ecs': '555', 'Q_cons_eau_ch': '612', 'Q_cons_CO2_ecs': '12468', 'Q_cons_CO2_ch': '1752', 'W_aux_pro_ecs': '7', 'W_aux_pro_ch': '8',
          'Q_reste_ECS': '0', 'Q_reste_CH': '0', 'phi_pertes': '136', 'Id_pos_gen': '1', 'Q_report_hour_1': '0', 'nbh_report_1': '0'}
SUMMER = {**WINTER, 'Aut_ch': '0', 'Q_req_CH': '0', 'Q_cons_eau_ecs': '0', 'Q_cons_eau_ch': '0', 'Q_cons_CO2_ch': '0', 'W_aux_pro_ecs': '0', 'W_aux_pro_ch': '0'}
SHORT = {**WINTER, 'Q_report_hour_1': '1000', 'Q_reste_ECS': '300', 'Q_reste_CH': '2000'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-hour-for-the-rooms-from-the-co2-heat-pump-only': {**WINTER, 'Q_req_ECS': '0', 'Q_cons_eau_ch': '0', 'W_aux_pro_ch': '0'},
    'winter-hour-with-both-and-the-water-machine-off': {**WINTER, 'Q_cons_eau_ch': '0', 'W_aux_pro_ch': '0'},
    'winter-hour-with-both': WINTER,
    'summer-hour': SUMMER,
    'summer-hour-without-a-demand': {**SUMMER, 'Q_req_ECS': '0', 'Q_cons_CO2_ecs': '100'},
    'winter-hour-for-the-rooms-only': {**WINTER, 'Q_req_ECS': '0'},
    'winter-hour-for-hot-water-only': {**WINTER, 'Q_req_CH': '0'},
    'winter-hour-without-a-demand-refills-the-tank': {**WINTER, 'Q_req_ECS': '0', 'Q_req_CH': '0'},
    'both-are-short-of-heat': SHORT,
    'all-that-was-asked-is-missing': {**SHORT, 'Q_reste_ECS': '9200', 'Q_reste_CH': '9300'},
    'hour-24-with-missing-hot-water': {**SHORT, 'nbh_report_1': '23'},
    'hour-25-with-missing-hot-water': {**SHORT, 'nbh_report_1': '24'},
    'after-hour-25-nothing-missing': {**WINTER, 'nbh_report_1': '25'},
    'hot-water-only-now-missing': {**WINTER, 'Q_reste_ECS': '300'},
    'tank-in-a-cellar': {**WINTER, 'Id_pos_gen': '0'},
    'cold-tank-in-a-warm-room': {**WINTER, 'phi_pertes': '-12'},
    'refused-rooms-that-ask-in-summer': {**WINTER, 'Aut_ch': '0'},
    'refused-half-a-season': {**WINTER, 'Aut_ch': '0.5'},
    'refused-negative-hot-water': {**WINTER, 'Q_req_ECS': '-1'},
    'refused-negative-heating': {**WINTER, 'Q_req_CH': '-1'},
    'refused-more-missing-than-asked': {**SHORT, 'Q_reste_ECS': '9201'},
    'refused-more-missing-than-the-rooms-asked': {**SHORT, 'Q_reste_CH': '9301'},
    'refused-negative-rest': {**WINTER, 'Q_reste_ECS': '-1'},
    'refused-negative-rest-for-the-rooms': {**WINTER, 'Q_reste_CH': '-1'},
    'refused-negative-rest-of-the-hour-before': {**WINTER, 'Q_report_hour_1': '-1'},
    'refused-half-inside': {**WINTER, 'Id_pos_gen': '0.5'},
    'refused-negative-count': {**WINTER, 'nbh_report_1': '-1'},
    'refused-half-an-hour-in-the-count': {**WINTER, 'nbh_report_1': '1.5'},
    'refused-water-machine-that-makes-electricity-for-water': {**WINTER, 'Q_cons_eau_ecs': '-1'},
    'refused-water-machine-that-makes-electricity-for-rooms': {**WINTER, 'Q_cons_eau_ch': '-1'},
    'refused-co2-machine-that-makes-electricity-for-water': {**WINTER, 'Q_cons_CO2_ecs': '-1'},
    'refused-co2-machine-that-makes-electricity-for-rooms': {**WINTER, 'Q_cons_CO2_ch': '-1'},
    'refused-pump-that-makes-electricity-for-water': {**WINTER, 'W_aux_pro_ecs': '-1'},
    'refused-pump-that-makes-electricity-for-rooms': {**WINTER, 'W_aux_pro_ch': '-1'},
}
