from samples import pick

BASE = ('theta_b1_base', 'theta_b2_base', 'theta_b3_base', 'theta_b4_base')
BEFORE = ('theta_b1_prev', 'theta_b2_prev', 'theta_b3_prev', 'theta_b4_prev')
LOSSES = ('phi_pertes_1', 'phi_pertes_2', 'phi_pertes_3', 'phi_pertes_4')
VOLUMES = ('V_1', 'V_2', 'V_3', 'V_4')


def water(rng):
    return sorted((pick(rng, 10, 70) if rng.random() < 0.4 else pick(rng, 50, 57) for _ in range(4)), key=float)


def draw(rng):
    low, high = pick(rng, 20, 100, 0), pick(rng, 20, 100, 0)
    if rng.random() < 0.5:
        high = low
    return {
        'type_prod_stockage': rng.choice(['backup-inside', 'backup-inside', 'second-tank']),
        'theta_c_ap': rng.choice(['55', '55', '55', pick(rng, 45, 60)]),
        'type_gest_ap': rng.choice(['permanent', 'permanent', 'night', 'day']),
        'hleg': str(rng.randint(0, 23)),
        'Statut_dtheta': rng.choice(['default', 'entered']),
        'dtheta_ap': pick(rng, 0, 20),
        'z_ap': rng.choice('12333344'),
        'z_reg_ap': rng.choice('12333444'),
        **dict(zip(VOLUMES, (low, low, high, high))),
        'V_p_h': '0' if rng.random() < 0.6 else pick(rng, 0.5, 40),
        **dict(zip(BASE, water(rng))),
        **{name: pick(rng, -5, 25) for name in LOSSES},
        **dict(zip(BEFORE, water(rng))),
        'theta_reg_1': pick(rng, 48, 58),
    }


def tank(names, *values):
    return dict(zip(names, map(str, values)))


# A solar tank of 200 L on a dull day. The sun warms the lower half, and the upper half has cooled a little.
DULL = {'type_prod_stockage': 'backup-inside', 'theta_c_ap': '55', 'type_gest_ap': 'permanent', 'hleg': '12', 'Statut_dtheta': 'default', 'dtheta_ap': '0', 'z_ap': '3', 'z_reg_ap': '3', **tank(VOLUMES, 50, 50, 50, 50), 'V_p_h': '0',
        **tank(BASE, 24, 32, 51, 54), **tank(LOSSES, 2, 6, 15, 16), **tank(BEFORE, 20, 31, 51.5, 54.5), 'theta_reg_1': '52'}
COOLING = {**DULL, **tank(BASE, 24, 32, 53.5, 54), **tank(BEFORE, 20, 31, 54, 54.5), 'theta_reg_1': '54.5'}
RISING = {**COOLING, 'theta_reg_1': '50'}
DRAWING = {**COOLING, 'V_p_h': '30', **tank(BASE, 18, 25, 40, 54)}

NAMED = {
    'dull-day': DULL,
    'water-that-cools-within-the-hysteresis': COOLING,
    'heating-goes-on-to-55': RISING,
    'steady-temperature-within-the-hysteresis': {**COOLING, 'theta_reg_1': '54'},
    'draw-switches-the-backup-on': DRAWING,
    'draw-while-the-sensor-was-above-55': {**DRAWING, **tank(BEFORE, 40, 50, 58, 60), 'theta_reg_1': '58.5'},
    'draw-that-leaves-the-upper-half-warm': {**DRAWING, **tank(BASE, 18, 40, 56, 60)},
    'draw-that-leaves-the-upper-half-at-exactly-55': {**DRAWING, **tank(BASE, 18, 40, 53, 57)},
    'one-warm-and-one-cool-zone': {**DULL, **tank(BASE, 24, 32, 50, 58)},
    'sun-that-warms-the-whole-tank': {**DULL, **tank(BASE, 60, 60, 60, 60)},
    'sun-that-warms-the-sensor-past-the-lower-limit': {**DULL, **tank(BASE, 53.5, 53.5, 53.5, 54)},
    'sensor-that-cools-past-the-lower-limit': {**COOLING, **tank(BASE, 24, 32, 52.9, 54), **tank(BEFORE, 20, 31, 53.1, 54.5)},
    'exactly-at-the-lower-limit-and-cooling': {**COOLING, **tank(BEFORE, 20, 31, 53, 54)},
    'exactly-at-the-lower-limit-and-rising': {**RISING, **tank(BEFORE, 20, 31, 53, 54)},
    'exactly-at-55-and-rising': {**RISING, **tank(BEFORE, 20, 31, 55, 55)},
    'sensor-at-the-top': {**DULL, 'z_reg_ap': '4', 'theta_reg_1': '55'},
    'sensor-in-zone-2': {**DULL, 'z_reg_ap': '2'},
    'sensor-in-zone-1': {**DULL, 'z_reg_ap': '1'},
    'backup-at-the-top': {**DULL, 'z_ap': '4'},
    'backup-in-zone-2': {**DULL, 'z_ap': '2'},
    'backup-at-the-bottom': {**DULL, 'z_ap': '1'},
    'small-upper-half': {**DULL, **tank(VOLUMES, 60, 60, 40, 40)},
    'four-different-zones-heated-from-the-bottom': {**DULL, 'z_ap': '1', **tank(VOLUMES, 70, 60, 40, 30)},
    'entered-hysteresis-of-five-kelvin': {**DULL, 'Statut_dtheta': 'entered', 'dtheta_ap': '5'},
    'no-hysteresis': {**RISING, 'Statut_dtheta': 'entered', 'dtheta_ap': '0'},
    'widest-hysteresis': {**DULL, 'Statut_dtheta': 'entered', 'dtheta_ap': '20', **tank(BEFORE, 20, 31, 36, 40), 'theta_reg_1': '37'},
    **{f'night-at-{h}-h': {**DULL, 'type_gest_ap': 'night', 'hleg': str(h)} for h in (0, 4, 5, 12, 22, 23)},
    'night-at-24-h-counted-at-the-end': {**DULL, 'type_gest_ap': 'night', 'hleg': '24'},
    **{f'day-at-{h}-h': {**DULL, 'type_gest_ap': 'day', 'hleg': str(h)} for h in (2, 10, 11, 16, 17)},
    'hour-without-sun-or-losses': {**DULL, **tank(BASE, 24, 32, 51, 54), **tank(BEFORE, 24, 32, 51, 54)},
    'hour-without-sun-with-the-backup-at-the-top': {**DULL, **tank(BASE, 24, 32, 51, 54), **tank(BEFORE, 24, 32, 51, 54), 'z_ap': '4'},
    'hour-without-sun-with-the-backup-in-zone-2': {**DULL, **tank(BASE, 24, 32, 51, 54), **tank(BEFORE, 24, 32, 51, 54), 'z_ap': '2'},
    'hour-without-sun-with-a-small-upper-half': {**DULL, **tank(BASE, 24, 32, 51, 54), **tank(BEFORE, 24, 32, 51, 54), **tank(VOLUMES, 60, 60, 40, 40)},
    'hour-without-sun-while-the-water-rises': {**RISING, **tank(BASE, 24, 32, 54, 55.5), **tank(BEFORE, 24, 32, 54, 55.5)},
    'hour-without-sun-in-warm-water': {**DULL, **tank(BASE, 24, 32, 56, 58), **tank(BEFORE, 24, 32, 56, 58)},
    'hour-without-sun-under-a-cool-sensor': {**DULL, **tank(BASE, 24, 32, 56, 58), **tank(BEFORE, 24, 32, 56, 58), 'z_reg_ap': '2'},
    'draw-in-a-forbidden-hour': {**DRAWING, 'type_gest_ap': 'night', 'hleg': '7'},
    'first-hour-of-the-year': {**DULL, 'hleg': '1', **tank(BASE, 49.8, 49.8, 49.7, 49.7), **tank(BEFORE, 50, 50, 50, 50), 'theta_reg_1': '50'},
    'draw-of-the-whole-tank': {**DRAWING, 'V_p_h': '200', **tank(BASE, 10, 10, 10, 10)},
    **{f'refused-empty-zone-{z}': {**DULL, f'V_{z}': '0'} for z in range(1, 5)},
    **{f'second-tank-with-the-backup-in-zone-{z}': {**DULL, 'type_prod_stockage': 'second-tank', 'z_ap': z} for z in '1234'},
    'second-tank-that-only-lacks-its-losses': {**DRAWING, 'type_prod_stockage': 'second-tank', 'z_ap': '1', **tank(BASE, 55, 55, 55, 55)},
    'water-for-both-uses': {**DRAWING, 'theta_c_ap': '60', 'V_p_h': '350'},
    'buffer-at-45': {**DULL, 'theta_c_ap': '45', **tank(BASE, 30, 34, 41, 42), **tank(BEFORE, 31, 35, 42, 43), 'theta_reg_1': '43'},
    'buffer-at-45-with-warmer-water': {**DULL, 'theta_c_ap': '45'},
    'buffer-at-45-that-is-still-rising': {**DULL, 'theta_c_ap': '45', **tank(BASE, 30, 34, 44, 44.5), **tank(BEFORE, 30, 34, 44, 44.5), 'theta_reg_1': '43.5'},
    'refused-negative-water': {**DRAWING, 'V_p_h': '-1'},
    'refused-hour-25': {**DULL, 'hleg': '25'},
    'refused-hour-before-0': {**DULL, 'hleg': '-1'},
    'refused-half-an-hour': {**DULL, 'hleg': '4.5'},
    'refused-hysteresis-above-20': {**DULL, 'Statut_dtheta': 'entered', 'dtheta_ap': '21'},
    'refused-negative-hysteresis': {**DULL, 'Statut_dtheta': 'entered', 'dtheta_ap': '-1'},
    'refused-backup-in-zone-5': {**DULL, 'z_ap': '5'},
    'refused-backup-between-two-zones': {**DULL, 'z_ap': '2.5'},
    'refused-sensor-in-zone-0': {**DULL, 'z_reg_ap': '0'},
}

AT_THE_LIMIT = {
    'Q_req_sto_ap: Q_manque > 0 -> Q_manque >= 0': 'Both give 0.',
}
