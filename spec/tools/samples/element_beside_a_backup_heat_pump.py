from samples import pick


def cold_night(**changes):
    """At 3 h the heat pump gives 1,650 Wh of the 2,430 Wh that the tank asks. The element warms the upper third of the tank, the heat pump the upper half."""
    return {'Is_RE': 'night', 'hleg': '3', 'Pnom_RE': '1500', 'f_aux_RE': '0.3', 'f_aux': '0.5', 'R_dim': '1', 'Q_fou_pac': '1650', 'Q_rest_pac': '780', 'Q_cons_pac': '712.5'} | changes


def draw(rng):
    f_aux = rng.choice(['0.5', '0.5', '1', pick(rng, 0.15, 1, 2)])
    share = rng.choice([1, 0, rng.uniform(0.1, 1), rng.uniform(0.1, 1), rng.uniform(0.1, 1)])
    missing = rng.choice(['0', pick(rng, 1, 900, 1), pick(rng, 500, 9000, 1), pick(rng, 500, 9000, 1)])
    return {'Is_RE': rng.choice(['none', 'always', 'always', 'night', 'night', 'night']), 'hleg': str(rng.choice([*range(25), 0, 1, 2, 3, 4, 5, 23])),
            'Pnom_RE': rng.choice(['0', '500', '1500', '2400', pick(rng, 200, 6000)]), 'f_aux_RE': f_aux if share == 1 else str(int(float(f_aux) * share * 1000) / 1000), 'f_aux': f_aux,
            'R_dim': str(rng.choice([1, 1, 1, 2, 3])), 'Q_fou_pac': rng.choice(['0', pick(rng, 200, 9000, 1)]), 'Q_rest_pac': missing, 'Q_cons_pac': pick(rng, 5, 3500, 1)}


# Cases chosen for a reason. The name says which. 0.3 / 0.5 × 780 = 468 Wh.
NAMED = {
    'cold-night': cold_night(),
    'element-too-weak': cold_night(Pnom_RE='300'),
    'element-exactly-strong-enough': cold_night(Pnom_RE='468'),
    'heat-pump-stopped-by-the-cold': cold_night(Q_fou_pac='0', Q_rest_pac='2430', Q_cons_pac='28'),
    'nothing-missing': cold_night(Q_rest_pac='0', Q_fou_pac='2430'),
    'no-element': cold_night(Is_RE='none'),
    'no-element-and-no-data-of-one': cold_night(Is_RE='none', Pnom_RE='0', f_aux_RE='0'),
    'by-day-with-an-element-for-the-night': cold_night(hleg='14'),
    'by-day-with-an-element-for-all-hours': cold_night(hleg='14', Is_RE='always'),
    **{f'night-only-at-{h}-h': cold_night(hleg=str(h)) for h in (0, 4, 5, 22, 23, 24)},
    'both-warm-the-same-water': cold_night(f_aux_RE='0.5'),
    'whole-tank-for-the-heat-pump': cold_night(f_aux='1', f_aux_RE='0.35'),
    'element-that-warms-nothing': cold_night(f_aux_RE='0'),
    'element-without-power': cold_night(Pnom_RE='0'),
    'two-heat-pumps-and-a-weak-element': cold_night(R_dim='2', Pnom_RE='300', Q_fou_pac='3300', Q_rest_pac='1900', Q_cons_pac='1425'),
    'heat-pump-without-any-power-at-rest': cold_night(Q_fou_pac='0', Q_rest_pac='2430', Q_cons_pac='0'),
    'refused-element-larger-than-the-heat-pump': cold_night(f_aux_RE='0.6'),
    'refused-heat-pump-that-warms-nothing': cold_night(f_aux='0', f_aux_RE='0'),
    'refused-more-than-the-whole-tank': cold_night(f_aux='1.1'),
    'refused-negative-share': cold_night(f_aux_RE='-0.1'),
    'refused-negative-power': cold_night(Pnom_RE='-1'),
    'refused-half-an-hour': cold_night(hleg='3.5'),
    'refused-hour-25': cold_night(hleg='25'),
    'refused-hour-before-midnight': cold_night(hleg='-1'),
    'refused-no-machine': cold_night(R_dim='0'),
    'refused-half-a-machine': cold_night(R_dim='1.5'),
    'refused-negative-heat': cold_night(Q_fou_pac='-1'),
    'refused-negative-rest': cold_night(Q_rest_pac='-1'),
    'refused-negative-electricity': cold_night(Q_cons_pac='-1'),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: f_aux > 0 -> f_aux >= 0': 'Refused either way: Eq. 3166 divides by it.',
}
