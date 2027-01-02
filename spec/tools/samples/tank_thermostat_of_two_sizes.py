from samples import pick

DRAWN = ('theta_b1_drawn', 'theta_b2_drawn', 'theta_b3_drawn', 'theta_b4_drawn')
BEFORE = ('theta_b1_prev', 'theta_b2_prev', 'theta_b3_prev', 'theta_b4_prev')
LOSSES = ('phi_pertes_1', 'phi_pertes_2', 'phi_pertes_3', 'phi_pertes_4')


def draw(rng):
    low, high = pick(rng, 5, 150, 0), pick(rng, 5, 150, 0)
    water = sorted((pick(rng, 10, 65) if rng.random() < 0.4 else pick(rng, 50, 57) for _ in BEFORE), key=float)
    drawn = '0' if rng.random() < 0.6 else pick(rng, 0.5, min(float(low), float(high)))
    arrangement = rng.choice(['backup-inside', 'backup-inside', 'backup-inside-night-control'])
    return {
        'theta_c_base': rng.choice(['55', '55', '55', pick(rng, 45, 60)]),
        'type_prod_stockage': arrangement,
        'type_gest_base': rng.choice(['permanent', 'permanent', 'night', 'night' if arrangement == 'backup-inside-night-control' else 'day']),
        'hleg': str(rng.randint(0, 23)),
        'Statut_dtheta': rng.choice(['default', 'entered']),
        'dtheta_base': pick(rng, 0, 20),
        'z_reg_base': rng.choice('1234'),
        'V_z_bas': low,
        'V_z_haut': high,
        'V_p_h': drawn,
        **dict(zip(DRAWN, water if drawn == '0' else sorted((pick(rng, 10, 60) for _ in DRAWN), key=float))),
        **{name: pick(rng, -5, 25) for name in LOSSES},
        **dict(zip(BEFORE, water)),
        'theta_reg_1': pick(rng, 48, 58),
        'phi_pertes_reg_1': pick(rng, -5, 25),
    }


def tank(names, *values):
    return dict(zip(names, map(str, values)))


# A tank of 200 L whose backup warms 40 %: zones of 60 and 40 L. It has cooled a little since it was last heated.
COOLING = {'theta_c_base': '55', 'type_prod_stockage': 'backup-inside', 'type_gest_base': 'permanent', 'hleg': '12', 'Statut_dtheta': 'default', 'dtheta_base': '0', 'z_reg_base': '1', 'V_z_bas': '60', 'V_z_haut': '40', 'V_p_h': '0',
           **tank(DRAWN, 54, 54, 54, 54), **tank(LOSSES, 17, 17, 11, 11), **tank(BEFORE, 54, 54, 54, 54), 'theta_reg_1': '54.25', 'phi_pertes_reg_1': '17.5'}
COOL = {**COOLING, **tank(DRAWN, 20, 40, 50, 52), **tank(BEFORE, 20, 40, 50, 52), 'theta_reg_1': '21', **tank(LOSSES, 0, 10, 10, 11)}
RISING = {**COOLING, 'theta_reg_1': '45'}
DRAWING = {**COOLING, 'V_p_h': '30', **tank(DRAWN, 32, 54, 54, 54)}
# 69.78 W cool a lower zone of 60 L by 1 K in an hour, and an upper one of 40 L by 1.5 K.
ABOVE = {**DRAWING, **tank(BEFORE, 56.2, 56.2, 56.2, 56.2), 'phi_pertes_reg_1': '69.78'}
NIGHT = {**COOLING, 'type_prod_stockage': 'backup-inside-night-control', 'hleg': '0'}
LATE = {**COOL, 'type_gest_base': 'night'}
NOON = {**COOL, 'type_gest_base': 'day'}

NAMED = {
    'backup-that-warms-less-than-half': COOL,
    'backup-that-warms-more-than-half': {**COOL, 'V_z_bas': '40', 'V_z_haut': '60'},
    'backup-that-warms-half': {**COOL, 'V_z_bas': '50', 'V_z_haut': '50'},
    'tank-that-cools-within-the-hysteresis': COOLING,
    'heating-goes-on-to-55': RISING,
    'steady-temperature-within-the-hysteresis': {**COOLING, 'theta_reg_1': '54'},
    'exactly-at-the-lower-limit-and-cooling': {**COOLING, **tank(BEFORE, 53, 53, 53, 53)},
    'exactly-at-the-lower-limit-and-rising': {**RISING, **tank(BEFORE, 53, 53, 53, 53)},
    'exactly-at-55-and-rising': {**RISING, **tank(BEFORE, 55, 55, 55, 55)},
    'draw-switches-the-heater-on': DRAWING,
    'draw-with-a-sensor-above-55-in-a-lower-zone': ABOVE,
    'draw-with-a-sensor-above-55-in-an-upper-zone': {**ABOVE, 'z_reg_base': '3'},
    'draw-with-the-sensor-exactly-at-the-second-limit': {**ABOVE, **tank(BEFORE, 56, 56, 56, 56)},
    'sensor-in-zone-2': {**COOL, 'z_reg_base': '2', 'theta_reg_1': '39'},
    'sensor-in-zone-3': {**COOL, 'z_reg_base': '3', 'theta_reg_1': '49'},
    'sensor-at-the-top-with-a-wide-hysteresis': {**COOL, 'z_reg_base': '4', 'Statut_dtheta': 'entered', 'dtheta_base': '5'},
    'widest-hysteresis': {**COOLING, 'Statut_dtheta': 'entered', 'dtheta_base': '20', **tank(BEFORE, 36, 36, 36, 36), 'theta_reg_1': '37'},
    'night-control-starts-the-heat-pump': NIGHT,
    'night-control-with-midnight-counted-as-24': {**NIGHT, 'hleg': '24'},
    'night-control-of-a-heat-pump-that-works-at-night': {**NIGHT, 'type_gest_base': 'night'},
    'night-control-over-a-tank-that-is-warm': {**NIGHT, **tank(BEFORE, 58, 58, 58, 58), **tank(DRAWN, 58, 58, 58, 58)},
    'night-control-an-hour-later': {**NIGHT, 'hleg': '1'},
    'refused-night-control-of-a-heat-pump-that-works-by-day': {**NIGHT, 'type_gest_base': 'day'},
    **{f'night-at-{h}-h': {**LATE, 'hleg': str(h)} for h in (0, 4, 5, 12, 22, 23, 24)},
    **{f'day-at-{h}-h': {**NOON, 'hleg': str(h)} for h in (10, 11, 16, 17)},
    'warm-top-over-a-cool-sensor': {**COOL, **tank(DRAWN, 45, 60, 70, 75), **tank(BEFORE, 45, 60, 70, 75)},
    'first-hour-of-the-year': {**COOLING, 'hleg': '1', **tank(DRAWN, 50, 50, 50, 50), **tank(BEFORE, 50, 50, 50, 50), 'theta_reg_1': '50', 'phi_pertes_reg_1': '0'},
    'air-warmer-than-the-water': {**COOL, **tank(LOSSES, -3, 2, 6, 7), 'phi_pertes_reg_1': '-3'},
    'refused-no-lower-zones': {**COOL, 'V_z_bas': '0'},
    'refused-no-upper-zones': {**COOL, 'V_z_haut': '0'},
    'refused-negative-water': {**DRAWING, 'V_p_h': '-1'},
    'refused-hour-25': {**COOL, 'hleg': '25'},
    'refused-hour-before-0': {**COOL, 'hleg': '-1'},
    'refused-half-an-hour': {**COOL, 'hleg': '4.5'},
    'refused-hysteresis-above-20': {**COOL, 'Statut_dtheta': 'entered', 'dtheta_base': '21'},
    'refused-negative-hysteresis': {**COOL, 'Statut_dtheta': 'entered', 'dtheta_base': '-1'},
    'refused-zone-5': {**COOL, 'z_reg_base': '5'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'Q_req_sto_base: Q_manque > 0 -> Q_manque >= 0': 'Both give 0.',
}
