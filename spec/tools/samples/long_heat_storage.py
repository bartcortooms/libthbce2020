from samples import pick


def history(hour, temperatures):
    """The most recent first. Includes the temperature before the first hour, which only the printed bounds need."""
    size = min(hour, 337)
    return {'hour': str(hour), 'age': [str(i + 1) for i in range(size)],
            'theta_mq_past': [temperatures(i) for i in range(size)]}


def draw(rng):
    hour = rng.choice([1, rng.randint(2, 24), rng.randint(25, 60), rng.randint(337, 5000)])
    base = rng.uniform(16, 30)
    area = pick(rng, 1.5, 3.5)
    other = [area, pick(rng, 1, 3.5), pick(rng, 1, 3.5)]
    return {
        'A_gr': pick(rng, 15, 300), 'A_mq_surf': area, 'C_mq_surf': rng.choice(['80', '110', '165', '260', '370']),
        'inertia_seq': rng.choice(['custom', 'default', 'very-light', 'light', 'medium', 'heavy']),
        'C_ms_surf_custom': pick(rng, 100, 900, 0), 'A_ms_surf': rng.choice(other),
        'inertia_ann': rng.choice(['custom', 'custom', 'default']),
        'C_ma_surf_custom': pick(rng, 400, 1500, 0), 'A_ma_surf': rng.choice(other),
        'theta_ms_previous': pick(rng, 15, 30), 'theta_ma_previous': pick(rng, 15, 30),
        **history(hour, lambda i: pick(rng, base - 3, base + 3)),
    }


def wave(i):
    """A hot spell: warmer every day, with a daily swing."""
    return str(round(27 - 0.02 * i + (1 if i % 24 < 12 else -1), 2))


ORDINARY = {
    'A_gr': '100', 'A_mq_surf': '2.5', 'C_mq_surf': '165', 'inertia_seq': 'medium', 'C_ms_surf_custom': '0', 'A_ms_surf': '2',
    'inertia_ann': 'custom', 'C_ma_surf_custom': '900', 'A_ma_surf': '1.5', 'theta_ms_previous': '24', 'theta_ma_previous': '21',
    **history(400, wave),
}
SHORT = {**ORDINARY, **history(100, wave)}
START = {**ORDINARY, 'theta_ms_previous': '18', 'theta_ma_previous': '18'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'hot-spell': ORDINARY,
    'first-hour': {**START, 'hour': '1', 'age': [], 'theta_mq_past': []},
    'hour-24-still-uses-18-degrees': {**ORDINARY, **history(24, wave)},
    'hour-25-uses-24-hours': {**ORDINARY, **history(25, wave)},
    # In hour 25 the oldest value, before the first hour, must not count.
    'hour-25-ignores-the-start': {**ORDINARY, **history(25, lambda i: '0' if i == 24 else '20')},
    'hour-336-still-uses-19-degrees': {**ORDINARY, **history(336, wave)},
    'hour-337-uses-336-hours': {**ORDINARY, **history(337, lambda i: '0' if i == 336 else '20')},
    'all-at-20-degrees': {**ORDINARY, **history(400, lambda i: '20'), 'theta_ms_previous': '20', 'theta_ma_previous': '20'},
    'default-classes-exchange-nothing': {**SHORT, 'inertia_seq': 'default', 'inertia_ann': 'default'},
    'default-yearly-class-beside-a-medium-one': {**SHORT, 'inertia_ann': 'default'},
    'very-light-class': {**SHORT, 'inertia_seq': 'very-light', 'C_ma_surf_custom': '165'},
    'light-class': {**SHORT, 'inertia_seq': 'light'},
    'light-class-in-a-building-that-is-heavy-for-the-day': {**SHORT, 'C_mq_surf': '260', 'inertia_seq': 'light', 'C_ma_surf_custom': '600'},
    'heavy-class': {**SHORT, 'inertia_seq': 'heavy'},
    'custom-two-week-capacity': {**SHORT, 'inertia_seq': 'custom', 'C_ms_surf_custom': '420'},
    'equal-exchange-areas': {**SHORT, 'A_ms_surf': '2.5', 'A_ma_surf': '2.5'},
    'neither-extra-capacity-nor-resistance': {**SHORT, 'inertia_seq': 'default', 'inertia_ann': 'default', 'A_ms_surf': '2.5', 'A_ma_surf': '2.5'},
    'refused-two-week-capacity-below-the-daily-one': {**SHORT, 'C_mq_surf': '370', 'inertia_seq': 'light'},
    'refused-yearly-capacity-below-the-two-week-one': {**SHORT, 'C_ma_surf_custom': '400'},
    'refused-no-exchange-area': {**SHORT, 'A_ms_surf': '0'},
    # Regular classes for which the printed difference of resistances is negative.
    'two-week-mass-with-more-exchange-area': {**SHORT, 'inertia_seq': 'heavy', 'A_ms_surf': '3'},
    'yearly-mass-with-more-exchange-area': {**SHORT, 'A_ma_surf': '4'},
    'default-classes-with-more-exchange-area': {**SHORT, 'inertia_seq': 'default', 'inertia_ann': 'default', 'A_ms_surf': '3', 'A_ma_surf': '3'},
    'refused-repeated-hour': {**SHORT, 'age': ['2', *SHORT['age'][1:]]},
    'refused-half-hour': {**SHORT, 'age': ['1.5', *SHORT['age'][1:]]},
    'refused-missing-hour': {**SHORT, 'age': SHORT['age'][1:], 'theta_mq_past': SHORT['theta_mq_past'][1:]},
    'hour-24-needs-no-history': {**ORDINARY, 'hour': '24', 'age': [], 'theta_mq_past': []},
    'hour-336-needs-only-the-last-day': {**ORDINARY, **history(24, wave), 'hour': '336'},
    'daily-mass-without-heat-capacity': {**SHORT, 'C_mq_surf': '0'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: A_gr > 0 -> A_gr >= 0': 'Refused either way: a resistance is 1 divided by this area.',
    'domain: A_mq_surf > 0 -> A_mq_surf >= 0': 'Refused either way: a resistance is 1 divided by this area.',
    'domain: A_ms_surf > 0 -> A_ms_surf >= 0': 'Refused either way: a resistance is 1 divided by this area.',
    'domain: A_ma_surf > 0 -> A_ma_surf >= 0': 'Refused either way: a resistance is 1 divided by this area.',
}
