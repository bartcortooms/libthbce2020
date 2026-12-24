from samples import pick


def draw(rng):
    n = rng.randint(1, 24)
    return {'T_ext': [pick(rng, -12, 24) for _ in range(n)], 'en_saison': [str(int(rng.random() < 0.7)) for _ in range(n)]}


DAY = ['2.1', '1.5', '6', '12.4', '15.3', '11']

# Cases chosen for a reason. The name says which.
NAMED = {
    'day-in-the-season': {'T_ext': DAY, 'en_saison': ['1'] * 6},
    'season-that-ends': {'T_ext': DAY, 'en_saison': ['1', '1', '1', '0', '0', '0']},
    'cold-hour-in-summer': {'T_ext': ['9', '13'], 'en_saison': ['0', '0']},
    'exactly-fourteen-degrees': {'T_ext': ['14', '13.9'], 'en_saison': ['1', '1']},
    'warm-hours-take-nothing-off': {'T_ext': ['4', '24'], 'en_saison': ['1', '1']},
    'one-hour': {'T_ext': ['-7.5'], 'en_saison': ['1']},
    'refused-half-a-season': {'T_ext': ['5'], 'en_saison': ['0.5']},
    'refused-no-hours': {'T_ext': [], 'en_saison': []},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: count(hour) <= 8760 -> count(hour) < 8760': 'A case at the limit would need a whole year of hours.',
}
