from samples import pick


def draw(rng):
    stock = rng.random() < 0.5
    low = pick(rng, 50, 1000, 0)
    prev = pick(rng, 30, 57)
    after = sorted(round(rng.uniform(15, 56), 1) for _ in range(4))
    return {'ballon': 'stock-tank' if stock else 'strategic-tank', 'V_bas': low, 'V_haut': low if stock else str(round(float(low) * 0.5, 1)), 'V_p_h': rng.choice(['0', '0', '60', '400']),
            **{f'theta_{z + 1}': str(t) for z, t in enumerate(after)}, **{f'Pe_{z}': pick(rng, -5, 80, 0) for z in range(1, 5)},
            'theta_1_prev': rng.choice([prev, prev, '50', '55']), 'theta_1_prev_2': pick(rng, 30, 57), 'Pe_1_prev': pick(rng, -5, 80, 0)}


FIRST = {'ballon': 'strategic-tank', 'V_bas': '335', 'V_haut': '165', 'V_p_h': '0', 'theta_1': '52', 'theta_2': '53', 'theta_3': '54', 'theta_4': '55', 'Pe_1': '40', 'Pe_2': '42',
         'Pe_3': '20', 'Pe_4': '21', 'theta_1_prev': '52', 'theta_1_prev_2': '52.1', 'Pe_1_prev': '41'}
STOCK = {**FIRST, 'ballon': 'stock-tank', 'V_haut': '335'}
FULL = {'theta_1': '55', 'theta_2': '55', 'theta_3': '55', 'theta_4': '55'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'cools-slowly': FIRST,
    'after-a-draw': {**FIRST, 'V_p_h': '100', 'theta_1': '40'},
    'too-cool': {**FIRST, 'theta_1_prev': '49.9', 'theta_1_prev_2': '50.1', 'theta_1': '49.9'},
    'exactly-fifty-and-rising': {**FIRST, 'theta_1_prev': '50', 'theta_1_prev_2': '48'},
    'exactly-fifty-and-rising-in-the-stock': {**STOCK, 'theta_1_prev': '50', 'theta_1_prev_2': '48'},
    'exactly-fifty-and-cooling': {**FIRST, 'theta_1_prev': '50', 'theta_1_prev_2': '51'},
    'being-heated': {**FIRST, 'theta_1_prev_2': '50'},
    'being-heated-in-the-stock': {**STOCK, 'theta_1_prev_2': '50'},
    'same-temperature-as-an-hour-ago': {**FIRST, 'theta_1_prev_2': '52'},
    'at-the-setpoint-after-a-draw': {**FIRST, 'V_p_h': '100', 'theta_1_prev': '55', 'theta_1_prev_2': '55', 'theta_1': '45'},
    'at-the-setpoint-without-losses-after-a-draw': {**FIRST, 'V_p_h': '100', 'theta_1_prev': '55', 'Pe_1_prev': '0', 'theta_1': '45'},
    'above-the-setpoint-after-a-draw': {**FIRST, 'V_p_h': '100', 'theta_1_prev': '55.2', 'theta_1': '45'},
    'full-tank-with-losses-alone': {**FIRST, **FULL, 'V_p_h': '1'},
    'tank-that-is-already-too-warm': {**FIRST, 'theta_1': '58', 'theta_2': '58', 'theta_3': '58', 'theta_4': '58', 'V_p_h': '1'},
    'stock-after-a-draw': {**STOCK, 'V_p_h': '300', 'theta_1': '12', 'theta_2': '25'},
    'refused-zone-without-water': {**FIRST, 'V_bas': '0'},
    'refused-upper-zone-without-water': {**FIRST, 'V_haut': '0'},
    'refused-stock-with-unequal-zones': {**STOCK, 'V_haut': '165'},
    'refused-negative-draw': {**FIRST, 'V_p_h': '-1'},
}
# Limits at which no case can tell the two forms apart, and why.
AT_THE_LIMIT = {
    'domain: V_bas > 0 -> V_bas >= 0': 'A formula then divides by zero, which is refused too.',
}
