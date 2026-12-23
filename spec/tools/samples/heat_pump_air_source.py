from samples import pick


def draw(rng):
    return {
        'air': rng.choice(['outdoor', 'unheated-space', 'extract']),
        'theta_ext': pick(rng, -15, 38),
        'theta_et': pick(rng, -5, 35),
        'T_air_extrait': pick(rng, 5, 32),
    }


WINTER = {'air': 'outdoor', 'theta_ext': '-3.5', 'theta_et': '8.2', 'T_air_extrait': '19.4'}
SUMMER = {'air': 'outdoor', 'theta_ext': '31', 'theta_et': '27.5', 'T_air_extrait': '26.3'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'outdoor-air-in-winter': WINTER,
    'air-of-a-garage-in-winter': {**WINTER, 'air': 'unheated-space'},
    'stale-air-in-winter': {**WINTER, 'air': 'extract'},
    'outdoor-air-in-summer': SUMMER,
    'air-of-a-garage-in-summer': {**SUMMER, 'air': 'unheated-space'},
    'stale-air-in-summer': {**SUMMER, 'air': 'extract'},
    'garage-colder-than-outdoors': {**WINTER, 'air': 'unheated-space', 'theta_et': '-5.1'},
    'stale-air-behind-a-heat-exchanger': {**WINTER, 'air': 'extract', 'T_air_extrait': '3.1'},
}
