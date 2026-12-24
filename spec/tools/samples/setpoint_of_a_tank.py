from samples import pick


def draw(rng):
    use = rng.choice(['heating', 'heating', 'hot-water', 'both'])
    return {'id_fou_sto': use, 'theta_c_saisi': pick(rng, 55 if use == 'both' else 30, 90, 0),
            'theta_max_ecs': rng.choice(['53', '48', '55', pick(rng, 40, 60, 0)]), 'theta_max_ch': rng.choice(['35', '45', '55', pick(rng, 28, 80, 0)])}


BUFFER = {'id_fou_sto': 'heating', 'theta_c_saisi': '45', 'theta_max_ecs': '0', 'theta_max_ch': '35'}
WATER = {'id_fou_sto': 'hot-water', 'theta_c_saisi': '55', 'theta_max_ecs': '53', 'theta_max_ch': '0'}
BOTH = {'id_fou_sto': 'both', 'theta_c_saisi': '65', 'theta_max_ecs': '53', 'theta_max_ch': '60'}

NAMED = {
    'buffer-for-a-heated-floor': BUFFER,
    'tank-for-hot-water': WATER,
    'tank-for-both': BOTH,
    'hot-water-ignores-what-is-entered': {**WATER, 'theta_c_saisi': '40', 'theta_max_ch': '70'},
    'hot-water-ignores-a-number-outside-the-table': {**WATER, 'theta_c_saisi': '200'},
    'heating-ignores-the-hot-water': {**BUFFER, 'theta_max_ecs': '53'},
    'buffer-exactly-at-the-departure': {**BUFFER, 'theta_c_saisi': '35'},
    'buffer-below-55': {**BUFFER, 'theta_c_saisi': '40'},
    'both-exactly-at-55': {**BOTH, 'theta_c_saisi': '55', 'theta_max_ch': '55'},
    'both-with-hot-water-warmer-than-the-heating': {**BOTH, 'theta_c_saisi': '58', 'theta_max_ecs': '58', 'theta_max_ch': '35'},
    'hot-water-that-leaves-at-55': {**WATER, 'theta_max_ecs': '55'},
    'highest-setpoint': {**BUFFER, 'theta_c_saisi': '110'},
    'lowest-setpoint': {**BUFFER, 'theta_c_saisi': '0', 'theta_max_ch': '0'},
    'refused-setpoint-above-110': {**BUFFER, 'theta_c_saisi': '111'},
    'refused-setpoint-below-0': {**BUFFER, 'theta_c_saisi': '-1', 'theta_max_ch': '-5'},
    'refused-buffer-cooler-than-the-departure': {**BUFFER, 'theta_c_saisi': '34'},
    'refused-both-below-55': {**BOTH, 'theta_c_saisi': '54', 'theta_max_ch': '35', 'theta_max_ecs': '48'},
    'refused-both-cooler-than-the-heating': {**BOTH, 'theta_c_saisi': '59'},
    'refused-both-cooler-than-the-hot-water': {**BOTH, 'theta_max_ecs': '66'},
    'refused-hot-water-that-leaves-above-55': {**WATER, 'theta_max_ecs': '56'},
}

AT_THE_LIMIT = {}
