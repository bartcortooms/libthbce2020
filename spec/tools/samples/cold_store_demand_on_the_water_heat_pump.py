from samples import pick


def draw(rng):
    usage, bottom = rng.choice(['hot-water', 'heating']), rng.choice([pick(rng, 14, 40), pick(rng, 16, 20)])
    middle = float(pick(rng, float(bottom), 55))
    upper = float(pick(rng, middle, 64))
    return {'usage': usage, 'Aut_ch': '0' if rng.random() < 0.1 else '1', 'theta_b1': bottom, 'theta_b2': str(middle), 'theta_b3': str(upper), 'theta_b4': pick(rng, upper, 65), 'V_z': pick(rng, 75, 1200, 0),
            'phi_pertes_1': pick(rng, -30, 40), 'phi_pertes_3': pick(rng, 5, 90), 'phi_pertes_4': pick(rng, 5, 90), 'theta_max_av': pick(rng, 50, 75, 0),
            'dtheta_evap': rng.choice(['-5', '-3', pick(rng, -8, 0)]), 'dtheta_cond': rng.choice(['5', '3', pick(rng, 0, 8)]), 'theta_b2_prev': pick(rng, 25, 55)}


WATER = {'usage': 'hot-water', 'Aut_ch': '1', 'theta_b1': '21.3', 'theta_b2': '38', 'theta_b3': '52', 'theta_b4': '58', 'V_z': '375', 'phi_pertes_1': '12', 'phi_pertes_3': '67', 'phi_pertes_4': '68.5',
         'theta_max_av': '60', 'dtheta_evap': '-5', 'dtheta_cond': '5', 'theta_b2_prev': '41'}
ROOMS = {**WATER, 'usage': 'heating'}
# Cases chosen for a reason. The name says which. In a zone of 100 L, 116.3 Wh is 1 K.
NAMED = {
    'bottom-too-warm-before-the-losses': WATER,
    'bottom-too-warm-after-the-rooms': ROOMS,
    'losses-alone-keep-the-machine-off': {**WATER, 'V_z': '100', 'phi_pertes_1': '116.3', 'theta_b1': '17.5'},
    'exactly-at-the-threshold-with-losses': {**WATER, 'V_z': '100', 'phi_pertes_1': '116.3', 'theta_b1': '18'},
    'just-above-the-threshold-with-losses': {**WATER, 'V_z': '100', 'phi_pertes_1': '116.3', 'theta_b1': '18.1'},
    'exactly-17-degrees-after-the-rooms': {**ROOMS, 'theta_b1': '17'},
    'just-above-17-degrees-after-the-rooms': {**ROOMS, 'theta_b1': '17.1'},
    'bottom-that-takes-much-heat-from-the-room': {**WATER, 'V_z': '100', 'phi_pertes_1': '-600', 'theta_b1': '17'},
    'top-as-warm-as-the-machine-allows': {**ROOMS, 'theta_b3': '60', 'theta_b4': '62'},
    'top-too-warm-but-losing-heat': {**WATER, 'theta_b3': '60', 'theta_b4': '60.2'},
    'outside-the-season': {**WATER, 'Aut_ch': '0'},
    'outside-the-season-for-the-rooms': {**ROOMS, 'Aut_ch': '0'},
    'no-difference-in-the-machine': {**ROOMS, 'dtheta_evap': '0', 'dtheta_cond': '0'},
    'lowest-limit-of-the-machine': {**ROOMS, 'theta_max_av': '0'},
    'highest-limit-of-the-machine': {**ROOMS, 'theta_max_av': '100'},
    'refused-half-a-season': {**ROOMS, 'Aut_ch': '0.5'},
    'refused-tank-without-water': {**ROOMS, 'V_z': '0'},
    'refused-evaporator-that-warms': {**ROOMS, 'dtheta_evap': '5'},
    'refused-condenser-that-cools': {**ROOMS, 'dtheta_cond': '-5'},
    'refused-limit-too-low': {**ROOMS, 'theta_max_av': '-1'},
    'refused-limit-too-high': {**ROOMS, 'theta_max_av': '101'},
}

AT_THE_LIMIT = {
    'domain: V_z > 0 -> V_z >= 0': 'Refused either way: the threshold with the losses divides by it.',
}
