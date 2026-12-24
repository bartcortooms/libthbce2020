from samples import pick


def draw(rng):
    first, needed, zone = rng.random() < 0.5, float(pick(rng, 40, 60, 0)), pick(rng, 75, 1200, 0)
    most = float(zone) * 1.163 * 50
    given = {'passage': 'first' if first else 'later', 'Q_req_ECS': pick(rng, 0, most * 1.6, 0), 'Q_report_before': pick(rng, 0, most, 0), 'theta_cw': pick(rng, 5, 20),
             'theta_ecs_max': str(needed), 'V_z': zone, 'theta_b4_before': pick(rng, needed + 2.5, 66) if rng.random() < 0.8 else pick(rng, 25, needed + 2),
             'Q_report_hour_1': '0' if rng.random() < 0.6 else pick(rng, 0, most / 3, 0)}
    return given


FIRST = {'passage': 'first', 'Q_req_ECS': '9000', 'Q_report_before': '0', 'theta_cw': '11', 'theta_ecs_max': '55', 'V_z': '375', 'theta_b4_before': '64.6', 'Q_report_hour_1': '0'}
LATER = {**FIRST, 'passage': 'later', 'Q_report_before': '4000'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'part-of-the-top-zone': FIRST,
    'more-than-the-top-zone-holds': {**FIRST, 'Q_req_ECS': '30000'},
    'exactly-the-top-zone': {**FIRST, 'Q_req_ECS': '22285.9875'},
    'with-heat-that-was-missing-an-hour-ago': {**FIRST, 'Q_report_hour_1': '1500'},
    'nothing-asked': {**FIRST, 'Q_req_ECS': '0'},
    'top-just-warm-enough': {**FIRST, 'theta_b4_before': '57.5'},
    'top-just-too-cool': {**FIRST, 'theta_b4_before': '57.4'},
    'second-pass': LATER,
    'second-pass-ignores-the-hour-before': {**LATER, 'Q_report_hour_1': '1500'},
    'second-pass-with-nothing-left': {**LATER, 'Q_report_before': '0'},
    'second-pass-from-a-cool-zone': {**LATER, 'theta_b4_before': '41'},
    'refused-negative-demand': {**FIRST, 'Q_req_ECS': '-1'},
    'refused-negative-rest': {**LATER, 'Q_report_before': '-1'},
    'refused-negative-rest-of-the-hour-before': {**FIRST, 'Q_report_hour_1': '-1'},
    'refused-tank-without-water': {**FIRST, 'V_z': '0'},
    'refused-hot-water-as-cold-as-the-mains': {**FIRST, 'theta_ecs_max': '11'},
    'refused-hot-water-colder-than-the-mains': {**FIRST, 'theta_ecs_max': '10'},
}
