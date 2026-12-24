from samples import pick


def draw(rng):
    third = pick(rng, 30, 65)
    return {'usage': rng.choice(['hot-water', 'heating']), 'Aut_ch': '0' if rng.random() < 0.15 else '1', 'theta_b1': pick(rng, 13, 30), 'theta_b3': third, 'theta_b4': pick(rng, max(float(third), 55), 65.4), 'V_z': pick(rng, 75, 1200, 0)}


WATER = {'usage': 'hot-water', 'Aut_ch': '1', 'theta_b1': '18.2', 'theta_b3': '50', 'theta_b4': '60.9', 'V_z': '375'}
ROOMS = {**WATER, 'usage': 'heating', 'theta_b4': '64'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'top-too-cool': WATER,
    'top-exactly-at-the-threshold': {**WATER, 'theta_b4': '62.5'},
    'top-just-below-the-threshold': {**WATER, 'theta_b4': '62.4'},
    'top-warm-and-zone-3-cool-for-hot-water': {**WATER, 'theta_b4': '64'},
    'zone-3-too-cool-for-the-rooms': ROOMS,
    'zone-3-exactly-at-the-threshold': {**ROOMS, 'theta_b3': '62.5'},
    'zone-3-just-below-the-threshold': {**ROOMS, 'theta_b3': '62.4'},
    'hot-water-outside-the-season': {**WATER, 'Aut_ch': '0'},
    'rooms-outside-the-season': {**ROOMS, 'Aut_ch': '0'},
    'bottom-hotter-than-the-setpoint': {**WATER, 'theta_b1': '66', 'theta_b4': '60'},
    'refused-half-a-season': {**ROOMS, 'Aut_ch': '0.5'},
    'refused-tank-without-water': {**ROOMS, 'V_z': '0'},
}
