from samples import pick

ZONES = ('theta_b1_prev', 'theta_b2_prev', 'theta_b3_prev', 'theta_b4_prev')


def draw(rng):
    water = sorted((pick(rng, 8, 65) for _ in ZONES), key=float)
    if rng.random() < 0.2:
        water = [water[3]] * 4
    air = water[0] if rng.random() < 0.1 else pick(rng, -5, 30)
    return {
        'V_tot': rng.choice([pick(rng, 10, 74, 0), '75', pick(rng, 76, 500, 0)]), 'Statut_UA': rng.choice(['certified', 'justified', 'default']),
        'UA_S': pick(rng, 0.5, 4, 2), 'position': rng.choice(['horizontal', 'vertical', 'solar-tank', 'other-tank']), 'theta_amb': air,
        **dict(zip(ZONES, water)),
    }


ORDINARY = {'V_tot': '200', 'Statut_UA': 'certified', 'UA_S': '1.4', 'position': 'vertical', 'theta_amb': '20',
            'theta_b1_prev': '15', 'theta_b2_prev': '38', 'theta_b3_prev': '52', 'theta_b4_prev': '55'}
FIRST = {name: '50' for name in ZONES}
DEFAULT = {**ORDINARY, 'Statut_UA': 'default', 'UA_S': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'certified-value': ORDINARY,
    'justified-value': {**ORDINARY, 'Statut_UA': 'justified'},
    'default-large-vertical': DEFAULT,
    'default-of-125-litres': {**DEFAULT, 'V_tot': '125'},
    'default-exactly-75-litres': {**DEFAULT, 'V_tot': '75'},
    'default-just-below-75-litres': {**DEFAULT, 'V_tot': '74.9'},
    'default-of-64-litres': {**DEFAULT, 'V_tot': '64'},
    'default-of-27-litres': {**DEFAULT, 'V_tot': '27'},
    'default-horizontal': {**DEFAULT, 'position': 'horizontal'},
    'default-horizontal-below-75-litres': {**DEFAULT, 'position': 'horizontal', 'V_tot': '50'},
    'default-of-a-buffer-of-100-litres': {**DEFAULT, 'position': 'other-tank', 'V_tot': '100'},
    'default-of-a-buffer-of-50-litres': {**DEFAULT, 'position': 'other-tank', 'V_tot': '50'},
    'default-of-a-solar-tank-of-300-litres': {**DEFAULT, 'position': 'solar-tank', 'V_tot': '300'},
    'default-of-a-solar-tank-of-100-litres': {**DEFAULT, 'position': 'solar-tank', 'V_tot': '100'},
    'default-ignores-the-entered-value': {**DEFAULT, 'UA_S': '3'},
    'first-hour-of-the-year': {**ORDINARY, **FIRST},
    'default-tank-45-K-warmer-than-the-air': {**DEFAULT, **FIRST, 'theta_amb': '5'},
    'air-warmer-than-the-lowest-zone': {**ORDINARY, 'theta_b1_prev': '10', 'theta_amb': '26'},
    'air-warmer-than-the-whole-tank': {**ORDINARY, **{name: '20' for name in ZONES}, 'theta_amb': '26'},
    'tank-without-losses': {**ORDINARY, 'UA_S': '0'},
    'refused-no-volume': {**ORDINARY, 'V_tot': '0'},
    'refused-negative-volume': {**ORDINARY, 'V_tot': '-10'},
    'refused-negative-coefficient': {**ORDINARY, 'UA_S': '-0.1'},
    'refused-unknown-status': {**ORDINARY, 'Statut_UA': 'declared'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: V_tot > 0 -> V_tot >= 0': 'Refused either way: the share of a zone divides by it.',
}
