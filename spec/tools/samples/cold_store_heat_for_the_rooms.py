from samples import pick


def draw(rng):
    zone, second = pick(rng, 75, 1200, 0), pick(rng, 20, 55)
    return {'Q_req_CH': '0' if rng.random() < 0.1 else pick(rng, 0, float(zone) * 25, 0), 'theta_ch_max': pick(rng, 28, 60), 'theta_b2': second, 'theta_b3': pick(rng, float(second), 65), 'V_z': zone}


ROOMS = {'Q_req_CH': '5200', 'theta_ch_max': '40', 'theta_b2': '36', 'theta_b3': '58', 'V_z': '375'}
BOTH = {**ROOMS, 'theta_b2': '45', 'theta_b3': '50'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'zone-3-gives-all': ROOMS,
    'zone-3-gives-what-it-can': {**ROOMS, 'Q_req_CH': '9000'},
    'both-zones-together': BOTH,
    'both-zones-are-not-enough': {**BOTH, 'Q_req_CH': '9000'},
    'exactly-what-both-zones-have': {**BOTH, 'Q_req_CH': '6541.875'},
    'tank-too-cool': {**ROOMS, 'theta_b3': '39'},
    'tank-as-warm-as-the-pipes': {**ROOMS, 'theta_b2': '40', 'theta_b3': '40'},
    'nothing-asked': {**ROOMS, 'Q_req_CH': '0'},
    'refused-negative-demand': {**ROOMS, 'Q_req_CH': '-1'},
    'refused-tank-without-water': {**ROOMS, 'V_z': '0'},
}
