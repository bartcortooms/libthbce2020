from samples import pick


def draw(rng):
    first, cold, zone = rng.random() < 0.5, float(pick(rng, 12, 52)), pick(rng, 75, 1200, 0)
    most = float(zone) * 1.163 * 40
    return {'passage': 'first' if first else 'later', 'Q_req_ecs': pick(rng, 0, most * 1.6, 0), 'Q_report_before': pick(rng, 0, most, 0), 'theta_aval': str(cold),
            'P_ech_ecs': pick(rng, 5, 80, 0), 'V_z': zone, 'theta_b4_before': pick(rng, cold + 3, 62) if rng.random() < 0.8 else pick(rng, 10, cold + 3)}


FIRST = {'passage': 'first', 'Q_req_ecs': '9000', 'Q_report_before': '0', 'theta_aval': '17', 'P_ech_ecs': '30', 'V_z': '375', 'theta_b4_before': '60'}
LATER = {**FIRST, 'passage': 'later', 'Q_report_before': '4000'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'part-of-the-top-zone': FIRST,
    'more-than-the-top-zone-holds': {**FIRST, 'Q_req_ecs': '25000'},
    'exactly-the-top-zone': {**FIRST, 'Q_req_ecs': '17445'},
    'more-than-the-exchanger-can-pass-on': {**FIRST, 'Q_req_ecs': '45000', 'P_ech_ecs': '12'},
    'exactly-what-the-exchanger-can-pass-on': {**FIRST, 'Q_req_ecs': '12000', 'P_ech_ecs': '12'},
    'nothing-asked': {**FIRST, 'Q_req_ecs': '0'},
    'top-just-warm-enough': {**FIRST, 'theta_b4_before': '20.1'},
    'top-as-warm-as-the-water-that-returns': {**FIRST, 'theta_b4_before': '20'},
    'top-just-too-cool': {**FIRST, 'theta_b4_before': '19.9'},
    'top-between-the-water-and-what-returns': {**FIRST, 'theta_b4_before': '18'},
    'second-pass': LATER,
    'second-pass-beyond-the-exchanger': {**LATER, 'P_ech_ecs': '2'},
    'second-pass-with-nothing-left': {**LATER, 'Q_report_before': '0'},
    'second-pass-from-a-cool-zone': {**LATER, 'theta_b4_before': '15'},
    'refused-negative-demand': {**FIRST, 'Q_req_ecs': '-1'},
    'rest-that-rounding-left-below-nothing': {**LATER, 'Q_report_before': '-0.000001'},
    'refused-negative-rest': {**LATER, 'Q_report_before': '-1'},
    'refused-exchanger-without-power': {**FIRST, 'P_ech_ecs': '0'},
    'refused-tank-without-water': {**FIRST, 'V_z': '0'},
}
