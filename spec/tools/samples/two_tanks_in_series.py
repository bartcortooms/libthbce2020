from samples import pick


def draw(rng):
    zone = pick(rng, 10, 200, 0)
    return {'service': rng.choice(['hot-water', 'heating']), 'theta_entrant': pick(rng, 4, 45), 'V_p': '0' if rng.random() < 0.2 else pick(rng, 0, float(zone)),
            'z_p_ch': rng.choice('1234'), 'z_inj_ch': rng.choice('1234'), 'V_z_min': zone, 'theta_b4_principal': pick(rng, 5, 80)}


WATER = {'service': 'hot-water', 'theta_entrant': '10', 'V_p': '40', 'z_p_ch': '4', 'z_inj_ch': '1', 'V_z_min': '50', 'theta_b4_principal': '48'}
ROOMS = {**WATER, 'service': 'heating', 'theta_entrant': '30', 'theta_b4_principal': '44', 'z_p_ch': '3', 'z_inj_ch': '2'}

NAMED = {
    'hot-water': WATER,
    'heating': ROOMS,
    'pass-without-water': {**WATER, 'V_p': '0'},
    'pass-of-a-whole-zone': {**WATER, 'V_p': '50'},
    'first-tank-colder-than-the-water-that-enters': {**ROOMS, 'theta_b4_principal': '25'},
    'hot-water-ignores-the-zones-of-the-heating': {**WATER, 'z_p_ch': '2', 'z_inj_ch': '3'},
    'heating-at-the-bottom-of-the-second-tank': {**ROOMS, 'z_p_ch': '1'},
    'heating-that-comes-back-at-the-top-of-the-first-tank': {**ROOMS, 'z_inj_ch': '4'},
    'refused-more-water-than-a-zone': {**WATER, 'V_p': '51'},
    'refused-negative-water': {**WATER, 'V_p': '-1'},
    'refused-empty-zone': {**WATER, 'V_p': '0', 'V_z_min': '0'},
    'refused-draw-from-zone-5': {**ROOMS, 'z_p_ch': '5'},
    'refused-return-to-zone-0': {**ROOMS, 'z_inj_ch': '0'},
}

AT_THE_LIMIT = {}
