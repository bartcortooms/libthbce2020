from samples import pick

ZONES = ('theta_b1_prev', 'theta_b2_prev', 'theta_b3_prev', 'theta_b4_prev')


def draw(rng):
    water = sorted((pick(rng, 8, 65) for _ in ZONES), key=float)
    if rng.random() < 0.2:
        water = [water[3]] * 4
    air = rng.choice(water) if rng.random() < 0.2 else pick(rng, -5, 30)
    return {'UA_S_util': pick(rng, 0.5, 4, 2), 'V_z_bas': pick(rng, 10, 200, 0), 'V_z_haut': pick(rng, 10, 200, 0), 'theta_amb': air, **dict(zip(ZONES, water))}


# A tank of 300 L whose backup warms 30 %
ORDINARY = {'UA_S_util': '2.4', 'V_z_bas': '105', 'V_z_haut': '45', 'theta_amb': '18', **dict(zip(ZONES, ('16', '34', '51', '55')))}

# Cases chosen for a reason. The name says which.
NAMED = {
    'backup-that-warms-less-than-half': ORDINARY,
    'backup-that-warms-more-than-half': {**ORDINARY, 'V_z_bas': '45', 'V_z_haut': '105'},
    'backup-that-warms-half': {**ORDINARY, 'V_z_bas': '75', 'V_z_haut': '75'},
    'first-hour-of-the-year': {**ORDINARY, **dict.fromkeys(ZONES, '50')},
    'air-warmer-than-the-whole-tank': {**ORDINARY, **dict.fromkeys(ZONES, '20'), 'theta_amb': '26'},
    'tank-without-losses': {**ORDINARY, 'UA_S_util': '0'},
    'refused-no-lower-zones': {**ORDINARY, 'V_z_bas': '0'},
    'refused-no-upper-zones': {**ORDINARY, 'V_z_haut': '0'},
    'refused-negative-coefficient': {**ORDINARY, 'UA_S_util': '-0.1'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {}
