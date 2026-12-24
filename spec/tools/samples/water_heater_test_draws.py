from samples import pick

CYCLES = ['S', 'M', 'L', 'XL', 'XXL']


def draw(rng):
    return {
        'Id_cycle': rng.choice(CYCLES), 'theta_cw': rng.choice(['10', '10', pick(rng, 5, 20)]), 'theta_c_base': pick(rng, 48, 60),
        'etape': rng.choice(['C', 'D', 'E', 'E', 'E', 'E', 'F', 'failed']), 'Duree_E_1': str(rng.choice([rng.randint(0, 14), rng.randint(0, 40)])),
        **{f'theta_b{i}_prev': pick(rng, 10, 58) for i in (1, 2, 3, 4)},
    }


FULL = {'theta_b1_prev': '51.2', 'theta_b2_prev': '52.4', 'theta_b3_prev': '53.1', 'theta_b4_prev': '53.6'}
START = {'Id_cycle': 'L', 'theta_cw': '10', 'theta_c_base': '54', 'etape': 'E', 'Duree_E_1': '0', **FULL}
LATER = {**START, 'Duree_E_1': '1'}

NAMED = {
    'first-hour-of-the-test': {**START, 'etape': 'C', **{f'theta_b{i}_prev': '10' for i in (1, 2, 3, 4)}},
    'tank-kept-warm': {**START, 'etape': 'D'},
    'first-draw': START,
    **{f'programme-{cycle}-hour-{hour + 1}': {**START, 'Id_cycle': cycle, 'Duree_E_1': str(hour)} for cycle in CYCLES for hour in range(15)},
    'hour-before-midnight': {**START, 'Duree_E_1': '16'},
    'hour-after-midnight': {**START, 'Duree_E_1': '17'},
    'last-hour-of-the-day': {**START, 'Duree_E_1': '23'},
    'day-is-over': {**START, 'Duree_E_1': '24'},
    'second-day': {**START, 'Duree_E_1': '31'},
    'test-is-over': {**START, 'etape': 'F', 'Duree_E_1': '29'},
    'test-was-given-up': {**START, 'etape': 'failed'},
    'other-cold-water': {**LATER, 'theta_cw': '12'},
    'refused-half-an-hour': {**START, 'Duree_E_1': '1.5'},
    'refused-negative-hours': {**START, 'Duree_E_1': '-1'},
    'refused-cold-water-at-40': {**START, 'theta_cw': '40'},
    'refused-setpoint-of-the-cold-water': {**START, 'theta_c_base': '10'},
}
