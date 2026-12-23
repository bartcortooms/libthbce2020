from samples import pick


def hour(op, rm='10', occupied='1', cold='19', warm='26'):
    return {'i_occ_zone': occupied, 'theta_iich': cold, 'theta_iifr': warm, 'theta_rm': rm, 'theta_op_moy_0_0': op}


def draw(rng):
    warm, rm = rng.choice(['26', '26', '28', '30']), rng.choice([pick(rng, -5, 15), pick(rng, 15, 30)])
    # The temperature must fall below, between and above the limits, which lie within 7 °C of the setpoint.
    op = rng.choice([pick(rng, 5, 19), pick(rng, 16, 26), pick(rng, 25, 33), pick(rng, 30, 38)])
    return hour(op, rm, rng.choice(['0', '1', '1', '1']), rng.choice(['19', '16', '7', '21']), warm)


# Cases chosen for a reason. The name says which. After 20 °C the three limits are 27.4, 28.4 and 29.4 °C, after 10 °C the setpoint.
NAMED = {
    'comfortable': hour('22'),
    'two-degrees-too-cold': hour('17'),
    'two-degrees-too-warm-after-cool-days': hour('28'),
    'warm-between-setpoint-and-category-1': hour('27', '20'),
    'warm-between-categories-1-and-2': hour('28', '20'),
    'warm-between-categories-2-and-3': hour('29', '20'),
    'too-warm-in-every-category': hour('31', '20'),
    'limit-of-category-3-only-above-the-setpoint': hour('27', '12'),
    'exactly-at-the-heating-setpoint': hour('19'),
    'exactly-at-the-cooling-setpoint': hour('26', '5'),
    'nobody-there-in-the-cold': hour('12', occupied='0'),
    'nobody-there-in-the-heat': hour('33', '20', occupied='0'),
    'reduced-setpoints': hour('15', cold='16', warm='30'),
    'first-day-with-a-running-mean-of-zero': hour('28', '0'),
    'after-frost': hour('5', '-8'),
    'equal-setpoints': hour('20', cold='21', warm='21'),
    'refused-crossed-setpoints': hour('22', cold='24', warm='21'),
    'refused-half-occupied': hour('22', occupied='0.5'),
}
