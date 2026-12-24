from samples import pick


def draw(rng):
    return {
        'collecteurs_partages': rng.choice(['no', 'no', 'yes']),
        'Aut_ch': rng.choice(['0', '1']),
        'Aut_fr': rng.choice(['0', '1']),
        'position': rng.choice(['inside', 'outside', 'outside']),
        'b_therm': rng.choice(['0', '1', pick(rng, 0, 1, 2), pick(rng, 0, 1, 2), pick(rng, -0.2, 1.2, 2)]),
        'theta_ext': pick(rng, -15, 38),
    }


HOUSE = {'collecteurs_partages': 'no', 'Aut_ch': '1', 'Aut_fr': '0', 'position': 'inside', 'b_therm': '0.7', 'theta_ext': '3.5'}
GARAGE = {**HOUSE, 'position': 'outside'}
SHARED = {**HOUSE, 'collecteurs_partages': 'yes'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'inside-in-the-heating-season': HOUSE,
    'inside-in-the-cooling-season': {**HOUSE, 'Aut_ch': '0', 'Aut_fr': '1', 'theta_ext': '29'},
    'inside-in-the-summer-of-an-uncooled-house': {**HOUSE, 'Aut_ch': '0', 'theta_ext': '29'},
    'inside-with-both-seasons': {**HOUSE, 'Aut_fr': '1', 'theta_ext': '14'},
    'garage-in-the-heating-season': GARAGE,
    'garage-in-the-cooling-season': {**GARAGE, 'Aut_ch': '0', 'Aut_fr': '1', 'theta_ext': '29'},
    'garage-in-the-summer-of-an-uncooled-house': {**GARAGE, 'Aut_ch': '0', 'theta_ext': '29'},
    'garage-with-both-seasons': {**GARAGE, 'Aut_fr': '1', 'theta_ext': '14'},
    'outdoors': {**GARAGE, 'b_therm': '1'},
    'space-that-loses-nothing': {**GARAGE, 'b_therm': '0'},
    'space-colder-than-outdoors': {**GARAGE, 'b_therm': '1.1'},
    'shared-collectors-inside-in-winter': SHARED,
    'shared-collectors-inside-in-summer': {**SHARED, 'Aut_ch': '0', 'Aut_fr': '1', 'theta_ext': '29'},
    'shared-collectors-on-the-roof': {**SHARED, 'position': 'outside'},
    'shared-collectors-on-the-roof-in-summer': {**SHARED, 'position': 'outside', 'Aut_ch': '0', 'theta_ext': '29'},
    'refused-half-a-heating-season': {**HOUSE, 'Aut_ch': '0.5'},
    'refused-half-a-cooling-season': {**HOUSE, 'Aut_fr': '0.5'},
}
