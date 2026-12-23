from samples import pick


def hours(end, limit=None, mean=None, period=None, occupied=None):
    """One group. Lists of the same length; the limit is 27 °C and every hour counts unless given."""
    n = len(end)
    return {
        'theta_op_end': [str(x) for x in end], 'theta_op_mean': [str(x) for x in mean or end],
        'theta_op_conf_ch_corr': [str(x) for x in limit or [27] * n],
        'is_confort_adaptatif': [str(x) for x in period or [1] * n], 'i_occ_zone': [str(x) for x in occupied or [1] * n],
    }


def draw(rng):
    n = rng.randint(3, 24)
    start = rng.uniform(24, 29)
    end = [round(start + rng.uniform(-3, 3), 1) for _ in range(n)]
    mean = [round((a + b) / 2, 2) for a, b in zip([start, *end], end)]
    limit = [pick(rng, 26, 28) if rng.random() < 0.7 else str(x) for x in end]
    return hours(end, limit, mean, [int(rng.random() < 0.8) for _ in end], [int(rng.random() < 0.7) for _ in end])


DAY = [26.2, 26.0, 25.8, 25.7, 25.6, 25.6, 25.9, 26.3, 26.8, 27.3, 27.8, 28.2, 28.6, 29.0, 29.3, 29.4, 29.3, 29.0, 28.6, 28.1, 27.7, 27.3, 26.9, 26.5]
NIGHT_AT_SETPOINT = [26] * 6 + [27.4] * 16 + [26] * 2

# Cases chosen for a reason. The name says which.
NAMED = {
    'hot-day-in-a-home': hours(DAY, NIGHT_AT_SETPOINT, occupied=[1] * 9 + [0] * 8 + [1] * 7),
    'same-day-with-fans': hours(DAY, [round(x + 1.1, 1) for x in NIGHT_AT_SETPOINT], occupied=[1] * 9 + [0] * 8 + [1] * 7),
    'one-hour-3-5-degrees-too-warm': hours([30.5]),
    'exactly-at-the-limit': hours([27, 28, 29]),
    'just-below-the-limit': hours([26.99, 27.99, 28.99]),
    'too-warm-but-empty': hours([30, 30], occupied=[0, 0]),
    'too-warm-outside-the-period': hours([30, 30], period=[0, 0]),
    'occupied-in-one-hour-and-in-the-period-in-the-other': hours([30, 30], period=[1, 0], occupied=[0, 1]),
    'cool-hours-do-not-make-up-for-warm-ones': hours([22, 29, 22]),
    'mean-below-and-end-above-the-limit': hours([28], mean=[26.5]),
    'refused-occupancy-of-minus-one': hours([28], occupied=[-1]),
    'refused-half-in-the-period': hours([28], period=[0.5]),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: count(hour) <= 8760 -> count(hour) < 8760': 'A case at the limit would need a whole year of hours.',
}
