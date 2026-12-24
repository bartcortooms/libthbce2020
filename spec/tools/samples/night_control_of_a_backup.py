from samples import pick

BASE = ('theta_b1_base', 'theta_b2_base', 'theta_b3_base', 'theta_b4_base')
BEFORE = ('theta_b1_prev', 'theta_b2_prev', 'theta_b3_prev', 'theta_b4_prev')
VOLUMES = ('V_1', 'V_2', 'V_3', 'V_4')


def tank(names, *values):
    return dict(zip(names, map(str, values)))


def draw(rng):
    low, high = pick(rng, 20, 90, 0), pick(rng, 20, 90, 0)
    prev = sorted((pick(rng, 20, 60) for _ in range(4)), key=float)
    mean = (float(low) * (float(prev[0]) + float(prev[1])) + float(high) * (float(prev[2]) + float(prev[3]))) / 2 / (float(low) + float(high))
    return {
        'theta_c': rng.choice(['55', '55', pick(rng, 45, 60)]),
        'hleg': str(rng.choice([0, 1, 2, 3, 4, 1, 2, 3, 4, rng.randint(0, 24)])),
        'z_ap': rng.choice('12333'),
        **dict(zip(VOLUMES, (low, low, high, high))),
        'V_p_h': '0' if rng.random() < 0.7 else pick(rng, 0.5, 40),
        **dict(zip(BASE, sorted((pick(rng, 20, 60) for _ in range(4)), key=float))),
        **dict(zip(BEFORE, prev)),
        'theta_moy_avant': f'{mean - rng.uniform(-2, 12):.3f}',
        'i_active_avant': rng.choice('0001'),
        'i_cons_avant': rng.choice('00001'),
    }


# A tank of 270 L at two in the morning. The heat pump warmed it by 2 K in the last hour, and 15 K are still lacking.
SLOW = {'theta_c': '55', 'hleg': '2', 'z_ap': '3', **tank(VOLUMES, 67.5, 67.5, 67.5, 67.5), 'V_p_h': '0', **tank(BEFORE, 38, 38, 40, 44),
        **tank(BASE, 40, 40, 42, 45), 'theta_moy_avant': '38', 'i_active_avant': '0', 'i_cons_avant': '0'}
FAST = {**SLOW, 'theta_moy_avant': '34'}
WARM = {**SLOW, **tank(BEFORE, 55, 55, 55, 55), **tank(BASE, 55, 55, 55, 55)}

NAMED = {
    'heat-pump-that-is-too-slow': SLOW,
    'heat-pump-that-is-in-time': FAST,
    'heat-pump-that-is-just-in-time': {**SLOW, 'theta_moy_avant': '34.9'},
    'heat-pump-that-is-just-too-slow': {**SLOW, 'theta_moy_avant': '35.1'},
    'tank-that-cools': {**SLOW, 'theta_moy_avant': '41'},
    **{f'slow-at-{h}-h': {**SLOW, 'hleg': str(h)} for h in (0, 1, 3, 4, 5, 6, 7, 22, 23, 24)},
    **{f'fast-at-{h}-h': {**FAST, 'hleg': str(h)} for h in (0, 1, 3, 4, 5)},
    'last-hour-with-a-heat-pump-that-is-in-time': {**SLOW, 'hleg': '4', 'theta_moy_avant': '20'},
    **{f'rest-after-work-at-{h}-h': {**SLOW, 'hleg': str(h), 'i_active_avant': '1'} for h in (1, 2, 3, 4, 5, 6)},
    'rest-after-work-while-the-tank-got-much-warmer': {**FAST, 'i_active_avant': '1'},
    **{f'warm-before-at-{h}-h': {**SLOW, 'hleg': str(h), 'i_cons_avant': '1'} for h in (0, 2, 4, 5, 6, 7, 23)},
    **{f'warm-now-at-{h}-h': {**WARM, 'hleg': str(h)} for h in (0, 2, 4, 5, 6, 15, 23)},
    'warmer-than-the-setpoint': {**WARM, **tank(BEFORE, 55, 55, 56, 57)},
    'warmer-than-the-setpoint-in-the-last-hour': {**WARM, 'hleg': '4', **tank(BEFORE, 55, 55, 56, 57)},
    'warmer-than-the-setpoint-and-cooling-fast': {**WARM, 'hleg': '3', **tank(BEFORE, 55, 55, 56, 57), 'theta_moy_avant': '60', **tank(BASE, 50, 52, 53, 54)},
    'one-cold-zone-and-warm-ones': {**SLOW, **tank(BEFORE, 45, 55, 60, 62)},
    'warm-by-day-and-cool-at-night': {**SLOW, 'hleg': '23', **tank(BEFORE, 55, 55, 55, 55)},
    'draw-at-night-with-a-fast-heat-pump': {**FAST, 'V_p_h': '30'},
    'draw-in-the-first-hour': {**SLOW, 'hleg': '0', 'V_p_h': '30'},
    'draw-after-the-setpoint': {**WARM, 'V_p_h': '30', **tank(BASE, 30, 45, 54, 55)},
    'draw-by-day': {**SLOW, 'hleg': '8', 'V_p_h': '30'},
    'element-at-the-bottom': {**SLOW, 'z_ap': '1'},
    'element-in-zone-2': {**SLOW, 'z_ap': '2'},
    'zones-of-different-size': {**SLOW, **tank(VOLUMES, 40, 50, 60, 70)},
    'zones-of-different-size-from-the-bottom': {**SLOW, 'z_ap': '1', **tank(VOLUMES, 40, 50, 60, 70)},
    'zones-of-different-size-from-zone-2': {**SLOW, 'z_ap': '2', **tank(VOLUMES, 40, 50, 60, 70)},
    'heat-pump-that-has-just-warmed-the-top': {**SLOW, **tank(BASE, 50, 54, 55, 58)},
    'one-warm-and-one-cool-zone-at-the-top': {**SLOW, **tank(BASE, 40, 40, 50, 58)},
    'first-hour-of-the-year': {**SLOW, 'hleg': '1', **tank(BEFORE, 50, 50, 50, 50), 'theta_moy_avant': '50'},
    'just-below-400-litres': {**SLOW, **tank(VOLUMES, 99.9, 99.9, 99.9, 99.9)},
    'refused-400-litres': {**SLOW, **tank(VOLUMES, 100, 100, 100, 100)},
    **{f'refused-empty-zone-{z}': {**SLOW, f'V_{z}': '0'} for z in range(1, 5)},
    'element-in-zone-4-of-a-tank-with-a-small-lower-half': {**SLOW, 'z_ap': '4', **tank(VOLUMES, 40, 40, 80, 110)},
    'element-in-zone-4-at-60-percent': {**SLOW, 'z_ap': '4', **tank(VOLUMES, 30, 30, 60, 80)},
    'element-at-the-bottom-of-a-tank-with-a-large-lowest-zone': {**SLOW, 'z_ap': '1', **tank(VOLUMES, 200, 30, 30, 30)},
    'element-in-zone-2-of-a-tank-with-a-large-lower-half': {**SLOW, 'z_ap': '2', **tank(VOLUMES, 120, 120, 30, 30)},
    'refused-empty-zone-3-with-the-element-at-the-bottom': {**SLOW, 'z_ap': '1', 'V_3': '0'},
    'refused-empty-zone-4-with-the-element-at-the-bottom': {**SLOW, 'z_ap': '1', 'V_4': '0'},
    'refused-element-at-the-top': {**SLOW, 'z_ap': '4'},
    'refused-element-in-zone-3-above-60-percent': {**SLOW, **tank(VOLUMES, 100, 100, 40, 40)},
    'refused-element-in-zone-5': {**SLOW, 'z_ap': '5'},
    'refused-element-between-two-zones': {**SLOW, 'z_ap': '2.5'},
    'refused-negative-water': {**SLOW, 'V_p_h': '-1'},
    'refused-hour-25': {**SLOW, 'hleg': '25'},
    'refused-hour-before-0': {**SLOW, 'hleg': '-1'},
    'refused-half-an-hour': {**SLOW, 'hleg': '2.5'},
    'refused-mark-of-the-element': {**SLOW, 'i_active_avant': '0.5'},
    'refused-mark-of-the-setpoint': {**SLOW, 'i_cons_avant': '2'},
}

AT_THE_LIMIT = {
    'Q_req_sto_ap: Q_manque > 0 -> Q_manque >= 0': 'Both give 0.',
    'Nh_restant: h < h_night_to -> h <= h_night_to': 'At 5 h both give 0.',
    'derniere_heure: Q_requis > 0 -> Q_requis >= 0': 'A tank that lacks exactly nothing has been marked as warm already.',
}
