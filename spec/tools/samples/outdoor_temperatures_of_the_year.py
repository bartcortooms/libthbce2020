from samples import pick

MONTHS = range(1, 13)
YEAR = ['3.5', '4.2', '8', '11.4', '15', '18.9', '21.3', '20.6', '17', '12.8', '7.1', '4']


def year(temperatures, months=MONTHS):
    return {'theta_ext': [str(t) for t in temperatures], 'IMOIS': [str(m) for m in months]}


def draw(rng):
    months = [*MONTHS, *(rng.choice(MONTHS) for _ in range(rng.choice([0, 0, 0, 0, 0, 1, 3, 12])))]
    rng.shuffle(months)
    return year([pick(rng, -15, 38) for _ in months], months)


def extremes(warmest):
    """A mild year with one warmest month and, five months later, one coldest. A program that forgets either gets another swing."""
    coldest = (warmest + 4) % 12 + 1
    return year(['30' if m == warmest else '-10' if m == coldest else 10 + m / 4 for m in MONTHS])


NAMED = {
    'one-hour-in-each-month': year(YEAR),
    'more-hours-in-january': year([*YEAR, '-6', '-1.5'], [*MONTHS, 1, 1]),
    'two-hours-in-each-month': year([*YEAR, *('-2', '9', '12', '3', '21', '30', '16', '33.5', '10', '18', '0', '7')], [*MONTHS, *MONTHS]),
    'months-out-of-order': year(YEAR[::-1], [*MONTHS][::-1]),
    'the-same-all-year': year(['12'] * 12),
    'warm-january': year(YEAR[6:] + YEAR[:6]),
    'below-zero-all-year': year([f'-{t}' for t in YEAR]),
    **{f'month-{m}-warmest-and-month-{(m + 4) % 12 + 1}-coldest': extremes(m) for m in MONTHS},
    **{f'refused-no-month-{m}': year(YEAR[:m - 1] + YEAR[m:], [n for n in MONTHS if n != m]) for m in MONTHS},
    'refused-month-0': year([*YEAR, '5'], [*MONTHS, 0]),
    'refused-month-13': year([*YEAR, '5'], [*MONTHS, 13]),
    'refused-half-a-month': year([*YEAR, '5'], [*MONTHS, 2.5]),
    'refused-no-hours': year([], []),
}
