from samples import pick


def draw(rng):
    use = rng.choice(['heating', 'heating', 'hot-water', 'both'])
    main = pick(rng, 55 if use == 'both' else 30, 95, 0)
    return {'id_fou_sto': use, 'theta_c_ap_saisi': pick(rng, 55 if use == 'both' else 28, max(float(main), 55), 0), 'theta_c_base': '55' if use == 'hot-water' else main,
            'theta_max_ecs': rng.choice(['53', '48', '55', pick(rng, 40, 60, 0)]), 'theta_max_ch': rng.choice(['35', '45', '55', pick(rng, 25, 80, 0)])}


BUFFER = {'id_fou_sto': 'heating', 'theta_c_ap_saisi': '45', 'theta_c_base': '50', 'theta_max_ecs': '0', 'theta_max_ch': '40'}
WATER = {'id_fou_sto': 'hot-water', 'theta_c_ap_saisi': '55', 'theta_c_base': '55', 'theta_max_ecs': '53', 'theta_max_ch': '0'}
BOTH = {'id_fou_sto': 'both', 'theta_c_ap_saisi': '60', 'theta_c_base': '65', 'theta_max_ecs': '53', 'theta_max_ch': '55'}

NAMED = {
    'buffer-with-a-cooler-backup': BUFFER,
    'hot-water-only': WATER,
    'tank-for-both': BOTH,
    'hot-water-ignores-what-is-entered': {**WATER, 'theta_c_ap_saisi': '70', 'theta_max_ch': '80'},
    'hot-water-ignores-a-number-outside-the-table': {**WATER, 'theta_c_ap_saisi': '-20'},
    'heating-ignores-the-hot-water': {**BUFFER, 'theta_max_ecs': '53'},
    'both-heaters-at-the-same-setpoint': {**BUFFER, 'theta_c_ap_saisi': '50'},
    'buffer-exactly-at-the-departure': {**BUFFER, 'theta_max_ch': '45'},
    'both-exactly-at-55': {**BOTH, 'theta_c_ap_saisi': '55'},
    'both-exactly-at-the-hot-water': {**BOTH, 'theta_max_ecs': '60'},
    'hot-water-that-leaves-at-55': {**WATER, 'theta_max_ecs': '55'},
    'highest-setpoint': {**BUFFER, 'theta_c_ap_saisi': '110', 'theta_c_base': '110'},
    'lowest-setpoint': {**BUFFER, 'theta_c_ap_saisi': '0', 'theta_max_ch': '0'},
    'refused-setpoint-above-110': {**BUFFER, 'theta_c_ap_saisi': '111', 'theta_c_base': '120'},
    'refused-setpoint-below-0': {**BUFFER, 'theta_c_ap_saisi': '-1', 'theta_max_ch': '-5'},
    'refused-backup-warmer-than-the-main-heater': {**BUFFER, 'theta_c_ap_saisi': '51'},
    'refused-main-heater-of-a-hot-water-tank-below-55': {**WATER, 'theta_c_base': '54'},
    'refused-buffer-cooler-than-the-departure': {**BUFFER, 'theta_max_ch': '46'},
    'refused-both-below-55': {**BOTH, 'theta_c_ap_saisi': '54', 'theta_max_ch': '35', 'theta_max_ecs': '48'},
    'refused-both-cooler-than-the-heating': {**BOTH, 'theta_max_ch': '61'},
    'refused-both-cooler-than-the-hot-water': {**BOTH, 'theta_max_ecs': '61'},
    'refused-hot-water-that-leaves-above-55': {**WATER, 'theta_max_ecs': '56'},
}

AT_THE_LIMIT = {}
