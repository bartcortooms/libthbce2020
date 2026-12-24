from samples import pick

DRAWN = ('theta_b1_drawn', 'theta_b2_drawn', 'theta_b3_drawn', 'theta_b4_drawn')
BEFORE = ('theta_b1_prev', 'theta_b2_prev', 'theta_b3_prev', 'theta_b4_prev')
LOSSES = ('phi_pertes_1', 'phi_pertes_2', 'phi_pertes_3', 'phi_pertes_4')


def draw(rng):
    zone = pick(rng, 5, 100, 0)
    water = sorted((pick(rng, 10, 65) if rng.random() < 0.4 else pick(rng, 50, 57) for _ in BEFORE), key=float)
    drawn = '0' if rng.random() < 0.6 else pick(rng, 0.5, float(zone))
    setpoint = rng.choice(['55', '55', '55', pick(rng, 45, 60)])
    return {
        'theta_c_base': setpoint,
        'type_prod_stockage': rng.choice(['base-only', 'base-only', 'backup-inside', 'second-tank', 'separate-heater']),
        'type_gest_base': rng.choice(['permanent', 'permanent', 'night', 'day']),
        'hleg': str(rng.randint(0, 23)),
        'Statut_dtheta': rng.choice(['default', 'entered']),
        'dtheta_base': pick(rng, 0, 20),
        'z_reg_base': rng.choice('1234'),
        'V_z': zone,
        'V_p_h': drawn,
        **dict(zip(DRAWN, water if drawn == '0' else sorted((pick(rng, 10, 60) for _ in DRAWN), key=float))),
        **{name: pick(rng, -5, 25) for name in LOSSES},
        **dict(zip(BEFORE, water)),
        'theta_reg_1': pick(rng, 48, 58),
        'phi_pertes_reg_1': pick(rng, -5, 25),
    }


def tank(names, *values):
    return dict(zip(names, map(str, values)))


# A tank of 200 L that has cooled a little since it was last heated.
COOLING = {'theta_c_base': '55', 'type_prod_stockage': 'base-only', 'type_gest_base': 'permanent', 'hleg': '12', 'Statut_dtheta': 'default', 'dtheta_base': '0', 'z_reg_base': '1', 'V_z': '50', 'V_p_h': '0',
           **tank(DRAWN, 54, 54, 54, 54), **tank(LOSSES, 14, 14, 14, 14), **tank(BEFORE, 54, 54, 54, 54), 'theta_reg_1': '54.25', 'phi_pertes_reg_1': '14.5'}
COOL = {**COOLING, **tank(DRAWN, 20, 40, 50, 52), **tank(BEFORE, 20, 40, 50, 52), 'theta_reg_1': '21', **tank(LOSSES, 0, 8, 12, 13)}
RISING = {**COOLING, 'theta_reg_1': '45'}
DRAWING = {**COOLING, 'V_p_h': '30', **tank(DRAWN, 28, 54, 54, 54)}
# 58.15 W cool a zone of 50 L by 1 K in an hour.
ABOVE = {**DRAWING, **tank(BEFORE, 55.5, 55.5, 55.5, 55.5), 'phi_pertes_reg_1': '58.15'}

NIGHT = {**COOLING, 'type_prod_stockage': 'backup-inside-night-control', 'hleg': '0'}

NAMED = {
    'night-control-starts-the-heat-pump': NIGHT,
    'night-control-with-midnight-counted-as-24': {**NIGHT, 'hleg': '24'},
    'night-control-of-a-heat-pump-that-works-at-night': {**NIGHT, 'type_gest_base': 'night'},
    'night-control-over-a-tank-that-is-warm': {**NIGHT, **tank(BEFORE, 58, 58, 58, 58), **tank(DRAWN, 58, 58, 58, 58)},
    'night-control-an-hour-later': {**NIGHT, 'hleg': '1'},
    'night-control-after-a-draw-with-the-sensor-far-above-55': {**ABOVE, 'type_prod_stockage': 'backup-inside-night-control', **tank(BEFORE, 60, 60, 60, 60)},
    'refused-night-control-of-a-heat-pump-that-works-by-day': {**NIGHT, 'type_gest_base': 'day'},
    'cool-tank': COOL,
    'tank-that-cools-within-the-hysteresis': COOLING,
    'heating-goes-on-to-55': RISING,
    'steady-temperature-within-the-hysteresis': {**COOLING, 'theta_reg_1': '54'},
    'exactly-at-the-lower-limit-and-cooling': {**COOLING, **tank(BEFORE, 53, 53, 53, 53)},
    'exactly-at-the-lower-limit-and-rising': {**RISING, **tank(BEFORE, 53, 53, 53, 53)},
    'exactly-at-55-and-rising': {**RISING, **tank(BEFORE, 55, 55, 55, 55)},
    'draw-switches-the-heater-on': DRAWING,
    'draw-with-the-sensor-just-above-55': ABOVE,
    'draw-with-the-sensor-far-above-55': {**ABOVE, **tank(BEFORE, 60, 60, 60, 60)},
    'draw-with-the-sensor-exactly-at-the-second-limit': {**ABOVE, **tank(BEFORE, 56, 56, 56, 56)},
    'draw-that-cools-a-sensor-far-above-55': {**ABOVE, 'V_p_h': '50', **tank(BEFORE, 60, 60, 60, 60), **tank(DRAWN, 10, 60, 60, 60)},
    'losses-that-fell-since-the-hour-before': {**ABOVE, **tank(LOSSES, 14, 14, 14, 14)},
    'sensor-in-zone-1': {**COOL, 'type_gest_base': 'night', 'hleg': '2'},
    'sensor-in-zone-2': {**COOL, 'z_reg_base': '2', 'theta_reg_1': '39'},
    'sensor-in-zone-3': {**COOL, 'z_reg_base': '3', 'theta_reg_1': '49'},
    'sensor-at-the-top-with-a-wide-hysteresis': {**COOL, 'z_reg_base': '4', 'Statut_dtheta': 'entered', 'dtheta_base': '5'},
    'sensor-that-rises-under-warmer-zones': {**RISING, 'z_reg_base': '2', **tank(DRAWN, 40, 54, 56, 57), **tank(BEFORE, 40, 54, 56, 57), 'theta_reg_1': '53.5'},
    'sensor-above-55-over-a-cool-zone': {**RISING, 'z_reg_base': '4', **tank(DRAWN, 40, 54, 54.5, 55.5), **tank(BEFORE, 40, 54, 54.5, 55.5), 'theta_reg_1': '55', 'phi_pertes_reg_1': '58.15'},
    'entered-hysteresis-of-half-a-degree': {**COOLING, 'Statut_dtheta': 'entered', 'dtheta_base': '0.5'},
    'no-hysteresis': {**RISING, 'Statut_dtheta': 'entered', 'dtheta_base': '0'},
    'widest-hysteresis': {**COOLING, 'Statut_dtheta': 'entered', 'dtheta_base': '20', **tank(BEFORE, 36, 36, 36, 36), 'theta_reg_1': '37'},
    'night-at-0-h': {**COOL, 'type_gest_base': 'night', 'hleg': '0'},
    'night-at-4-h': {**COOL, 'type_gest_base': 'night', 'hleg': '4'},
    'night-at-5-h': {**COOL, 'type_gest_base': 'night', 'hleg': '5'},
    'night-at-12-h': {**COOL, 'type_gest_base': 'night', 'hleg': '12'},
    'night-at-22-h': {**COOL, 'type_gest_base': 'night', 'hleg': '22'},
    'night-at-23-h': {**COOL, 'type_gest_base': 'night', 'hleg': '23'},
    'night-at-24-h-counted-at-the-end': {**COOL, 'type_gest_base': 'night', 'hleg': '24'},
    'day-at-10-h': {**COOL, 'type_gest_base': 'day', 'hleg': '10'},
    'day-at-11-h': {**COOL, 'type_gest_base': 'day', 'hleg': '11'},
    'day-at-16-h': {**COOL, 'type_gest_base': 'day', 'hleg': '16'},
    'day-at-17-h': {**COOL, 'type_gest_base': 'day', 'hleg': '17'},
    'day-at-2-h': {**COOL, 'type_gest_base': 'day', 'hleg': '2'},
    'draw-in-a-forbidden-hour': {**DRAWING, 'type_gest_base': 'night', 'hleg': '7'},
    'warm-top-over-a-cool-sensor': {**COOL, **tank(DRAWN, 45, 60, 65, 70), **tank(BEFORE, 45, 60, 65, 70), **tank(LOSSES, 10, 12, 13, 14)},
    'first-hour-of-the-year': {**COOLING, 'hleg': '1', **tank(DRAWN, 50, 50, 50, 50), **tank(BEFORE, 50, 50, 50, 50), 'theta_reg_1': '50', 'phi_pertes_reg_1': '0'},
    'air-warmer-than-the-water': {**COOL, **tank(LOSSES, -3, 2, 6, 7), 'phi_pertes_reg_1': '-3'},
    'draw-of-the-whole-tank': {**DRAWING, 'V_p_h': '200', **tank(DRAWN, 10, 10, 10, 10)},
    'buffer-at-45-that-has-cooled': {**COOLING, 'theta_c_base': '45', **tank(DRAWN, 40, 41, 42, 42), **tank(BEFORE, 40, 41, 42, 42), 'theta_reg_1': '40.5'},
    'buffer-at-45-with-water-at-48': {**COOLING, 'theta_c_base': '45', 'V_p_h': '100', **tank(DRAWN, 48, 48, 48, 48), **tank(BEFORE, 48, 48, 48, 48)},
    'buffer-at-65-with-water-at-60': {**COOLING, 'theta_c_base': '65', **tank(DRAWN, 60, 60, 60, 60), **tank(BEFORE, 60, 60, 60, 60)},
    'buffer-exactly-at-its-setpoint-and-rising': {**RISING, 'theta_c_base': '45', **tank(DRAWN, 45, 45, 45, 45), **tank(BEFORE, 45, 45, 45, 45), 'theta_reg_1': '44'},
    'water-for-both-uses-of-two-whole-tanks': {**DRAWING, 'theta_c_base': '60', 'V_p_h': '400', **tank(DRAWN, 30, 30, 30, 30)},
    **{f'{k}-after-a-draw-from-warm-water': {**ABOVE, 'type_prod_stockage': k, **tank(BEFORE, 60, 60, 60, 60)} for k in ('backup-inside', 'second-tank', 'separate-heater')},
    'separate-heater-without-a-draw': {**COOLING, 'type_prod_stockage': 'separate-heater'},
    'more-water-than-a-small-first-tank-holds': {**DRAWING, 'type_prod_stockage': 'second-tank', 'V_p_h': '900'},
    'refused-empty-zone': {**COOL, 'V_z': '0'},
    'water-for-both-uses-and-a-loop': {**DRAWING, 'V_p_h': '450'},
    'refused-more-water-than-the-tank': {**DRAWING, 'V_p_h': '451'},
    'refused-more-water-than-a-tank-with-a-backup': {**DRAWING, 'type_prod_stockage': 'backup-inside', 'V_p_h': '451'},
    'refused-negative-water': {**DRAWING, 'V_p_h': '-1'},
    'refused-hour-25': {**COOL, 'hleg': '25'},
    'refused-hour-before-0': {**COOL, 'hleg': '-1'},
    'refused-half-an-hour': {**COOL, 'hleg': '4.5'},
    'refused-hysteresis-above-20': {**COOL, 'Statut_dtheta': 'entered', 'dtheta_base': '21'},
    'refused-negative-hysteresis': {**COOL, 'Statut_dtheta': 'entered', 'dtheta_base': '-1'},
    'refused-zone-5': {**COOL, 'z_reg_base': '5'},
}

AT_THE_LIMIT = {
    'Q_req_sto_base: Q_manque > 0 -> Q_manque >= 0': 'Both give 0.',
    'domain: V_z > 0 -> V_z >= 0': 'Refused either way: the second condition divides by it.',
}
