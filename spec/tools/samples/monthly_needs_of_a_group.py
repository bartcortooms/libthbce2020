from samples import pick


def month(hours, usage='1', shab=100, su=90):
    """hours: heat, cold (as a positive size) and light of each hour."""
    return {
        'Usage_number': usage, 'SHAB_gr': str(shab), 'SU_gr': str(su),
        'Q_sys_ch': [str(h[0]) for h in hours], 'Q_sys_fr': [str(-h[1]) for h in hours], 'C_ECL_GR': [str(h[2]) for h in hours],
    }


def draw(rng):
    hours = []
    for _ in range(rng.randint(2, 24)):
        need = rng.choice(['heat', 'cold', 'none'])
        hours.append((rng.randint(0, 8000) if need == 'heat' else 0, rng.randint(0, 4000) if need == 'cold' else 0, rng.randint(0, 200)))
    return month(hours, str(rng.choice([1, 1, 2, 2, rng.randint(3, 28)])), pick(rng, 20, 300), pick(rng, 20, 300))


WINTER_DAY = [(1500, 0, 0)] * 7 + [(2400, 0, 150)] * 2 + [(1200, 0, 0)] * 8 + [(2000, 0, 180)] * 5 + [(1600, 0, 0)] * 2

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-day-in-a-house': month(WINTER_DAY),
    'the-same-in-a-flat': month(WINTER_DAY, usage='2'),
    'the-same-in-use-3-counts-the-useful-area': month(WINTER_DAY, usage='3'),
    'the-same-in-an-office': month(WINTER_DAY, usage='16'),
    'one-kilowatt-hour-of-heat-per-square-metre': month([(100000, 0, 0)]),
    'one-kilowatt-hour-of-cold-per-square-metre': month([(0, 100000, 0)]),
    'one-kilowatt-hour-of-light-per-square-metre': month([(0, 0, 100000)]),
    'heat-and-cold-in-the-same-month': month([(3000, 0, 40), (0, 2000, 0), (0, 0, 0)]),
    'nothing-needed': month([(0, 0, 0), (0, 0, 0)]),
    'no-useful-area-given-for-a-house': month(WINTER_DAY, su=0),
    'no-living-area-given-for-an-office': month(WINTER_DAY, usage='16', shab=0),
    'refused-cooling-as-a-positive-number': month([(0, -500, 0)]),
    'refused-no-living-area-in-a-house': month(WINTER_DAY, shab=0),
    'refused-negative-heat': month([(-500, 0, 0)]),
    'refused-no-hours': month([]),
}

# Comparisons that give the same result either way.
AT_THE_LIMIT = {'domain: SREF_gr > 0 -> SREF_gr >= 0': 'Without an area Eqs. 2379 to 2381 divide by zero, which is refused too.'}
