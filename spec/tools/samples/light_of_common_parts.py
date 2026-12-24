from samples import pick


def flats(hours=((1, '0.3'),), usage='2', zone='1000', building=None, occ=None):
    """hours: mobility of the week and of the hour. occ: the two correction factors of each hour."""
    occ = occ or [('0.5', '0.4')] * len(hours)
    return {
        'Usage_number': usage, 'SREF_zn': zone, 'SREF_bat': building or zone, 'p_a_mob': [str(h[0]) for h in hours], 'p_s_mob': [str(h[1]) for h in hours],
        't_a_occ': [str(o[0]) for o in occ], 't_s_occ': [str(o[1]) for o in occ]}


def draw(rng):
    def share():
        return rng.choice(['0', '1', pick(rng, 0, 1, 2), pick(rng, 0, 1, 2)])
    count, zone = rng.randint(1, 6), rng.randint(0, 40000) / 10
    return flats([(share(), share()) for _ in range(count)], usage=rng.choice(['2', '2', '2', '1', str(rng.randint(3, 28))]), zone=str(zone),
                 building=str(zone + rng.choice([0, rng.randint(1, 3000)]) or 1), occ=[(share(), share()) for _ in range(count)])


DAY = [(1, p) for p in ('0', '0.25', '0.1', '0.05', '0.35', '0')]

# Cases chosen for a reason. The name says which.
NAMED = {
    'one-hour-in-flats': flats(),
    'full-mobility': flats([(1, 1)]),
    'nobody-moves': flats([(1, 0)]),
    'holidays': flats([(0, 1)]),
    'half-a-week': flats([('0.5', '0.3')]),
    'a-short-year': flats(DAY),
    'flats-above-shops': flats(DAY, zone='800', building='2000'),
    'correction-factors-do-nothing': flats(DAY, occ=[(0, 0)] * 6),
    'correction-factors-of-1': flats(DAY, occ=[(1, 1)] * 6),
    'houses-have-none': flats(DAY, usage='1'),
    'offices-have-none': flats(DAY, usage='3'),
    'student-homes-have-none': flats(DAY, usage='14'),
    'zone-without-an-area': flats(zone='0', building='500'),
    'small-building': flats([(1, 1)], zone='1'),
    'refused-no-hours': flats([]),
    'refused-mobility-of-the-week-above-1': flats([('1.1', 1)]),
    'refused-mobility-of-the-hour-above-1': flats([(1, '1.1')]),
    'refused-negative-mobility-of-the-week': flats([('-0.1', 1)]),
    'refused-negative-mobility-of-the-hour': flats([(1, '-0.1')]),
    'refused-factor-of-the-week-above-1': flats(occ=[('1.1', 1)]),
    'refused-factor-of-the-hour-above-1': flats(occ=[(1, '1.1')]),
    'refused-negative-factor-of-the-week': flats(occ=[('-0.1', 1)]),
    'refused-negative-factor-of-the-hour': flats(occ=[(1, '-0.1')]),
    'refused-negative-area': flats(zone='-1', building='500'),
    'refused-no-building': flats(zone='0', building='0'),
    'refused-zone-larger-than-the-building': flats(zone='1000', building='999'),
    'refused-use-29': flats(usage='29'),
}
