# Days on which something changes: the ends of the months, the changes of the clock and the end of the year.
WEEKS = [4, 4, 5, 4, 5, 4, 4, 5, 4, 4, 5, 4]
MONTH_ENDS = [7 * sum(WEEKS[:n]) for n in range(1, 13)]
CALENDAR = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
CALENDAR_ENDS = [sum(CALENDAR[:n]) for n in range(1, 13)]
TURNS = [1, 79, 80, 293, 294, 365]


def hour(day, start):
    """Number of the hour that starts at `start` UTC on this day."""
    return {'h': str(24 * (day - 1) + start + 1)}


def draw(rng):
    kind = rng.random()
    if kind < 0.25:
        return hour(rng.choice(TURNS), rng.choice([0, 12, 21, 22, 23]))
    if kind < 0.75:
        return hour(rng.choice(MONTH_ENDS) + rng.choice([0, 0, 1]), rng.choice([0, 12, 21, 22, 23]))
    return {'h': str(rng.randint(1, 8760))}


# Cases chosen for a reason. The name says which. The rows are those of the table on p. 56, which counts from 0.
NAMED = {
    'row-0': {'h': '1'},
    'row-1': {'h': '2'},
    'row-1895-last-hour-of-winter-time': {'h': '1896'},
    'row-1896-first-hour-of-summer-time': {'h': '1897'},
    'row-7031-last-hour-of-summer-time': {'h': '7032'},
    'row-7032-first-hour-of-winter-time': {'h': '7033'},
    'row-8759-last-hour-of-the-year': {'h': '8760'},
    'noon-in-january': hour(10, 12),
    'noon-in-july': hour(200, 12),
    'two-hours-before-midnight-in-july-is-tomorrow': hour(200, 22),
    'and-in-january-it-is-not': hour(10, 22),
    'last-hour-with-a-week': hour(364, 22),
    'first-hour-without-a-week': hour(364, 23),
    'day-365': hour(365, 12),
    'refused-hour-0': {'h': '0'},
    'refused-hour-8761': {'h': '8761'},
    'refused-half-an-hour': {'h': '10.5'},
    **{f'last-week-of-month-{n}': hour(end - 3, 12) for n, end in enumerate(MONTH_ENDS, 1)},
    **{f'last-hour-of-calendar-month-{n}': hour(end, 23) for n, end in enumerate(CALENDAR_ENDS, 1)},
    **{f'first-hour-of-calendar-month-{n}': hour(end + 1, 0) for n, end in enumerate(CALENDAR_ENDS[:-1], 2)},
}
