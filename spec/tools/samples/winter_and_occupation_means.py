from samples import pick

FLOWS = ['Q_v_def_entr', 'Q_v_def_sort', 'Q_v_EA_entr', 'Q_v_EA_sort', 'q_spec_souffle', 'q_spec_repris']
NAMES = ['IMOIS', 'i_occ_zone', 'H_TH_b', 'H_v_def', 'H_vent', *FLOWS]


def hours(rows):
    """rows: month, occupied, loss through windows, leaks and ventilation, then the six flows, those that leave as positive sizes."""
    leaves = {'Q_v_def_sort', 'Q_v_EA_sort', 'q_spec_repris'}
    return {name: [str(-r[i] if name in leaves else r[i]) for r in rows] for i, name in enumerate(NAMES)}


def draw(rng):
    def some(low, high):
        return float(pick(rng, low, high))

    months = [1, 2] + [rng.choice([1, 2]) for _ in range(rng.choice([0, 1, 2, 4, 6]))] + [rng.randint(3, 12) for _ in range(rng.randint(2, 10))]
    rows = [(m, int(rng.random() < 0.6), some(10, 40), some(-3, 20), some(5, 20), some(5, 40), some(5, 40), some(0, 30), some(0, 5), some(50, 150), some(50, 150))
            for m in sorted(months)]
    rows[0] = (1, 1, *rows[0][2:])
    return hours(rows)


NIGHT = (1, 1, 14, 6, 13, 12, 8, 0, 0, 100, 100)
DAY = (1, 0, 22, 8, 13, 16, 10, 0, 0, 100, 100)
FEBRUARY = (2, 1, 20, 5, 13, 10, 6, 0, 0, 100, 100)
JULY = (7, 1, 24, 2, 13, 4, 4, 0, 0, 100, 100)

# Cases chosen for a reason. The name says which.
NAMED = {
    'a-night-and-a-day-in-winter-and-an-hour-in-summer': hours([NIGHT, DAY, FEBRUARY, JULY]),
    'three-hours-of-january-and-one-of-february': hours([NIGHT, NIGHT, DAY, FEBRUARY]),
    'summer-does-not-count-for-the-losses': hours([NIGHT, FEBRUARY, (7, 1, 90, 90, 90, 4, 4, 0, 0, 100, 100)]),
    'march-does-not-count': hours([NIGHT, FEBRUARY, (3, 1, 90, 90, 90, 4, 4, 0, 0, 100, 100)]),
    'december-does-not-count': hours([NIGHT, FEBRUARY, (12, 1, 90, 90, 90, 4, 4, 0, 0, 100, 100)]),
    'empty-hours-do-not-count-for-the-flows': hours([NIGHT, FEBRUARY, (7, 0, 24, 2, 13, 500, 400, 300, 200, 900, 800)]),
    'one-occupied-hour': hours([NIGHT, (2, 0, *FEBRUARY[2:])]),
    'air-inlets-in-both-directions': hours([(1, 1, 14, 6, 13, 12, 8, 30, 2, 0, 100), (2, 1, 14, 6, 13, 12, 8, 20, 4, 0, 100)]),
    'more-air-leaves-through-the-leaks-than-enters': hours([(1, 1, 14, -2, 13, 6, 12, 0, 0, 100, 100), (2, 1, 14, -1, 13, 7, 11, 0, 0, 100, 100)]),
    'no-air-moves': hours([(1, 1, 14, 0, 0, 0, 0, 0, 0, 0, 0), (2, 1, 20, 0, 0, 0, 0, 0, 0, 0, 0)]),
    'refused-no-february': hours([NIGHT, DAY, JULY]),
    'never-occupied': hours([DAY, (2, 0, *FEBRUARY[2:])]),
    'refused-extracted-air-as-a-positive-number': hours([NIGHT, (*FEBRUARY[:10], -100)]),
    'refused-month-zero': hours([NIGHT, FEBRUARY, (0, *JULY[1:])]),
}
