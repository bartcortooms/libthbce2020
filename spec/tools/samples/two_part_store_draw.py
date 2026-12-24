from samples import pick


def draw(rng):
    first, needed, zone, most = rng.random() < 0.4, float(pick(rng, 40, 54, 0)), float(pick(rng, 40, 500, 0)), rng.randint(8, 30)
    heat = zone * 1.163 * 40
    return {'passage': 'first' if first else 'later', 'Q_req_ecs': pick(rng, 0, heat * 1.8, 0), 'Q_report_before': pick(rng, 0, heat * 1.8, 0), 'V_p_h_before': pick(rng, 0, zone * 5, 0),
            'i_before': str(rng.randint(1, most)), 'theta_cw': pick(rng, 5, 20), 'theta_ecs_max': str(needed), 'V_z_min': str(zone), 'Nb_iter': str(most),
            'theta_strat_4_before': pick(rng, needed, 56) if rng.random() < 0.8 else pick(rng, 20, needed - 0.1), 'Q_report_hour_1': '0' if rng.random() < 0.6 else pick(rng, 0, heat, 0)}


FIRST = {'passage': 'first', 'Q_req_ecs': '6000', 'Q_report_before': '0', 'V_p_h_before': '0', 'i_before': '0', 'theta_cw': '10', 'theta_ecs_max': '50', 'V_z_min': '165',
         'Nb_iter': '18', 'theta_strat_4_before': '55', 'Q_report_hour_1': '0'}
LATER = {**FIRST, 'passage': 'later', 'Q_report_before': '3000', 'V_p_h_before': '165', 'i_before': '1'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'only-one-draw-allowed': {**FIRST, 'Nb_iter': '1'},
    'part-of-the-smallest-zone': FIRST,
    'more-than-the-smallest-zone': {**FIRST, 'Q_req_ecs': '20000'},
    'exactly-the-smallest-zone': {**FIRST, 'Q_req_ecs': '8635.275'},
    'with-heat-that-was-missing-an-hour-ago': {**FIRST, 'Q_report_hour_1': '1500'},
    'nothing-asked': {**FIRST, 'Q_req_ecs': '0'},
    'top-just-warm-enough': {**FIRST, 'theta_strat_4_before': '50'},
    'top-just-too-cool': {**FIRST, 'theta_strat_4_before': '49.9'},
    'second-draw': LATER,
    'second-draw-ignores-the-hour-before': {**LATER, 'Q_report_hour_1': '1500'},
    'second-draw-with-nothing-left': {**LATER, 'Q_report_before': '0'},
    'second-draw-from-a-cool-top': {**LATER, 'theta_strat_4_before': '41'},
    'draw-before-the-last': {**LATER, 'Q_report_before': '20000', 'i_before': '17'},
    'last-draw': {**LATER, 'Q_report_before': '20000', 'i_before': '18'},
    'refused-one-draw-too-many': {**LATER, 'i_before': '19'},
    'refused-later-draw-without-a-first': {**LATER, 'i_before': '0'},
    'refused-half-a-draw': {**LATER, 'i_before': '1.5'},
    'refused-half-a-number-of-draws': {**FIRST, 'Nb_iter': '8.5'},
    'refused-no-draw-allowed': {**FIRST, 'Nb_iter': '0'},
    'refused-negative-demand': {**FIRST, 'Q_req_ecs': '-1'},
    'refused-negative-rest': {**LATER, 'Q_report_before': '-1'},
    'refused-negative-rest-of-the-hour-before': {**FIRST, 'Q_report_hour_1': '-1'},
    'refused-negative-volume-before': {**LATER, 'V_p_h_before': '-1'},
    'refused-zone-without-water': {**FIRST, 'V_z_min': '0'},
    'refused-hot-water-as-cold-as-the-mains': {**FIRST, 'theta_ecs_max': '10'},
}
# Limits at which no case can tell the two forms apart, and why.
AT_THE_LIMIT = {
    'Q_w_sto_unit_report: theta_strat_4_before >= theta_ecs_max -> theta_strat_4_before > theta_ecs_max': 'Both lines give 0 when the draw gives all that was asked.',
}
