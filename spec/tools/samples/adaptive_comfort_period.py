import math

YEAR = list(range(1, 366))


def season(height, width=60, peak=200, base=6):
    """Invented running means: a smooth summer above a flat winter, and 0 on day 1."""
    return ['0'] + [str(round(base + (height - base) * math.exp(-((j - peak) / width) ** 2), 2)) for j in YEAR[1:]]


def given(values, days=YEAR):
    return {'j': [str(j) for j in days], 'theta_rm': list(values)}


def changed(values, changes):
    return [str(changes.get(j, value)) for j, value in zip(YEAR, values)]


def draw(rng):
    values = season(rng.uniform(13, 27), rng.uniform(25, 90), rng.randint(170, 230), rng.uniform(5.5, 9))
    spells = {}
    for _ in range(rng.randint(0, 3)):
        start, value = rng.randint(2, 355), rng.choice(['12', '15.99', '16', '16.01', '19'])
        spells.update({start + i: value for i in range(rng.randint(1, 9))})
    pairs = list(zip(YEAR, changed(values, spells)))
    if rng.random() < 0.2:
        rng.shuffle(pairs)
    return given([v for _, v in pairs], [j for j, _ in pairs])


SUMMER = season(22)
FLAT = ['0'] + ['10'] * 364

# Cases chosen for a reason. The name says which.
NAMED = {
    'ordinary-summer': given(SUMMER),
    'cool-week-in-july-stays-inside': given(changed(SUMMER, {j: 14 for j in range(195, 202)})),
    'warm-day-in-april-opens-early': given(changed(SUMMER, {100: 16.5})),
    'warm-day-in-november-closes-late': given(changed(SUMMER, {310: 17})),
    'exactly-16-degrees-on-one-day': given(changed(FLAT, {150: 16})),
    'just-below-16-degrees': given(changed(FLAT, {150: 15.99})),
    'cold-year-without-a-period': given(season(14)),
    'warm-to-the-last-day': given(changed(FLAT, {j: 18 for j in range(2, 366)})),
    'days-in-reverse-order': given(SUMMER[::-1], YEAR[::-1]),
    'refused-364-days': given(SUMMER[:-1], YEAR[:-1]),
    'refused-a-day-twice': given(SUMMER, [*YEAR[:-1], 200]),
    'refused-day-0': given(SUMMER, [0, *YEAR[1:]]),
}
