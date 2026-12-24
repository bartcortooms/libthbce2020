from samples import pick


def draw(rng):
    prev, after = pick(rng, 35, 57), sorted(round(rng.uniform(35, 56), 1) for _ in range(2))
    return {'V_strat_3': pick(rng, 30, 500, 0), 'V_p_h': rng.choice(['0', '0', '60', '400']), 'theta_3': str(after[0]), 'theta_4': str(after[1]),
            'theta_3_prev': rng.choice([prev, prev, '50', '55', '56.5']), 'theta_3_prev_2': pick(rng, 35, 57), 'Pe_3_prev': pick(rng, -5, 80, 0)}


FIRST = {'V_strat_3': '165', 'V_p_h': '0', 'theta_3': '51', 'theta_4': '53', 'theta_3_prev': '52', 'theta_3_prev_2': '52.1', 'Pe_3_prev': '20'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'cools-slowly': FIRST,
    'after-a-draw': {**FIRST, 'V_p_h': '100'},
    'too-cool': {**FIRST, 'theta_3_prev': '49.9', 'theta_3_prev_2': '50.1'},
    'exactly-fifty-and-rising': {**FIRST, 'theta_3_prev': '50', 'theta_3_prev_2': '48'},
    'exactly-fifty-and-cooling': {**FIRST, 'theta_3_prev': '50', 'theta_3_prev_2': '51'},
    'being-heated': {**FIRST, 'theta_3_prev_2': '50'},
    'same-temperature-as-an-hour-ago': {**FIRST, 'theta_3_prev_2': '52'},
    'at-the-setpoint-after-a-draw': {**FIRST, 'V_p_h': '100', 'theta_3_prev': '55', 'theta_3_prev_2': '55'},
    'at-the-setpoint-without-losses-after-a-draw': {**FIRST, 'V_p_h': '100', 'theta_3_prev': '55', 'Pe_3_prev': '0'},
    'above-the-setpoint-after-a-draw': {**FIRST, 'V_p_h': '100', 'theta_3_prev': '55.2'},
    'heat-pump-has-done-the-work': {**FIRST, 'V_p_h': '100', 'theta_3': '55', 'theta_4': '55.5'},
    'refused-zone-without-water': {**FIRST, 'V_strat_3': '0'},
    'refused-negative-draw': {**FIRST, 'V_p_h': '-1'},
}
# Limits at which no case can tell the two forms apart, and why.
AT_THE_LIMIT = {
    'domain: V_strat_3 > 0 -> V_strat_3 >= 0': 'A formula then divides by zero, which is refused too.',
}
