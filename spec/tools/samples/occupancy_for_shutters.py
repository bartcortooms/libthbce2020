HOURS = list(range(1, 25))


def day(occupied, now, year=1, order=None, **changed):
    """One hour of a day in which people are there in the hours of `occupied`."""
    order = order or HOURS
    return {'p_a_occ': str(year), 'h': [str(h) for h in order], 'p_s_occ': [str(int(h in occupied)) for h in order], 'h_jour': str(now), **changed}


def draw(rng):
    occupied, there = [], rng.random() < 0.7
    for h in HOURS:
        if rng.random() < 0.22:
            there = not there
        if there:
            occupied.append(h)
    empty = [h for h in HOURS if h not in occupied]
    now = rng.choice(empty) if empty and rng.random() < 0.75 else rng.randint(1, 24)
    return day(occupied, now, int(rng.random() < 0.85))


def without(first, last):
    return [h for h in HOURS if not first <= h <= last]


HOME, OFFICE = without(10, 17), list(range(9, 19))

# Cases chosen for a reason. The name says which.
NAMED = {
    'home-while-people-are-out': day(HOME, 12),
    'home-with-people-in': day(HOME, 20),
    'home-while-people-are-out-in-holidays': day(HOME, 12, year=0),
    'home-with-people-in-by-the-week-in-holidays': day(HOME, 20, year=0),
    'office-before-work': day(OFFICE, 8),
    'office-at-lunch': day([h for h in OFFICE if h != 13], 13),
    'office-after-work': day(OFFICE, 19),
    'office-on-sunday': day([], 12),
    'absence-from-hour-7': day(without(7, 12), 7),
    'absence-from-hour-6': day(without(6, 12), 10),
    'absence-to-hour-22': day(without(18, 22), 22),
    'absence-to-hour-23': day(without(18, 23), 20),
    'absence-from-7-to-22': day(without(7, 22), 15),
    'second-of-two-absences': day([h for h in without(9, 11) if not 14 <= h <= 16], 15),
    'home-between-two-absences': day([h for h in without(9, 11) if not 14 <= h <= 16], 12),
    'absence-by-day-in-a-day-with-a-long-night-out': day(list(range(8, 12)) + list(range(15, 20)), 13),
    'hours-in-another-order': day(HOME, 12, order=HOURS[::-1]),
    'refused-23-hours': day(HOME, 12, order=HOURS[:-1]),
    'refused-an-hour-twice': day(HOME, 12, order=[*HOURS[:-1], 1]),
    'refused-hour-0': day(HOME, 0),
    'refused-half-a-week': day(HOME, 12, year='0.5'),
    'refused-half-an-hour-of-people': day(HOME, 12, p_s_occ=['0.5'] * 24),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'derniere: h < h_jour -> h <= h_jour': 'It counts only if nobody is there in the hour itself, and then that hour is not a candidate.',
    'prochaine: h > h_jour -> h >= h_jour': 'It counts only if nobody is there in the hour itself, and then that hour is not a candidate.',
}
