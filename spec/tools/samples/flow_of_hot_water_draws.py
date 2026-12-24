from samples import pick


def draw(rng):
    return {'V_uw': '0' if rng.random() < 0.2 else rng.choice([pick(rng, 1, 47), pick(rng, 49, 400), pick(rng, 400, 6000)]), 'theta_ef': pick(rng, 4, 20), 'theta_depart': rng.choice(['53', '53', '55', pick(rng, 45, 60)]),
            'V_ef_ecs_1': '0' if rng.random() < 0.1 else pick(rng, 0.001, 0.3, 4), 'theta_retour_aval_1': pick(rng, 4, 20), 'theta_depart_aval_1': rng.choice(['53', '55'])}


# At 15 and 55 °C one draw is 48 L at the tap and 30 L of hot water (note on p. 1130).
SHOWER = {'V_uw': '40', 'theta_ef': '15', 'theta_depart': '55', 'V_ef_ecs_1': '0.02', 'theta_retour_aval_1': '12', 'theta_depart_aval_1': '53'}
NOTHING = {**SHOWER, 'V_uw': '0'}

NAMED = {
    'one-shower': SHOWER,
    'two-draws': {**SHOWER, 'V_uw': '60'},
    'evening-of-a-family': {**SHOWER, 'V_uw': '130'},
    'less-than-two-and-a-half-draws': {**SHOWER, 'V_uw': '110'},
    'a-little-water': {**SHOWER, 'V_uw': '3'},
    'building-with-many-homes': {**SHOWER, 'V_uw': '3000'},
    'water-for-more-than-an-hour': {**SHOWER, 'V_uw': '6000'},
    'hour-without-a-draw': NOTHING,
    'no-draw-after-many': {**NOTHING, 'V_ef_ecs_1': '0.0776'},
    'no-draw-yet': {**NOTHING, 'V_ef_ecs_1': '0', 'theta_retour_aval_1': '15', 'theta_depart_aval_1': '55'},
    'departure-at-the-temperature-of-the-tap': {**SHOWER, 'theta_depart': '40'},
    'last-departure-at-the-temperature-of-the-tap': {**NOTHING, 'theta_depart_aval_1': '40'},
    'refused-negative-volume': {**SHOWER, 'V_uw': '-1'},
    'refused-negative-last-volume': {**SHOWER, 'V_ef_ecs_1': '-0.01'},
    'refused-cold-water-as-warm-as-the-tap': {**SHOWER, 'theta_ef': '40'},
    'refused-cold-water-as-warm-as-the-tap-without-a-draw': {**NOTHING, 'theta_ef': '40'},
    'refused-last-cold-water-as-warm-as-the-tap': {**SHOWER, 'theta_retour_aval_1': '40'},
    'refused-departure-below-the-tap': {**SHOWER, 'theta_depart': '39'},
    'refused-last-departure-below-the-tap': {**SHOWER, 'theta_depart_aval_1': '39'},
}

AT_THE_LIMIT = {}
