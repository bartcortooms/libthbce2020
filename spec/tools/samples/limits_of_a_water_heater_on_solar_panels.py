SIZES = {'51': (2100, 2100), '102': (2700, 3000), '136': (2700, 6000)}


def case(size, water, panels, number=1):
    """Hot water of the building and electricity of the panels of one, in Wh."""
    return {'version_ballon': size, 'Nb_ce': str(number), 'Q_ecs': [str(q) for q in water], 'E_PV': [str(e) for e in panels]}


def year(size, water, panels, number=1):
    """The same as two halves of a year, in kWh for the year."""
    return case(size, [water * 550, water * 450], [panels * 300, panels * 700], number)


def draw(rng):
    size, number = rng.choice(list(SIZES)), rng.choice((1, 1, 1, 2, 3, 20))
    most_water, most_panels = SIZES[size]
    water = rng.choice((300, most_water, rng.randint(100, 3500), rng.randint(300, most_water), rng.randint(300, most_water)))
    panels = rng.choice((0, most_panels, rng.randint(0, 7000), rng.randint(0, most_panels), rng.randint(0, most_panels)))
    return year(size, water, rng.choice((panels, panels // number)), number)


# Cases chosen for a reason. The name says which.
NAMED = {
    'small-one-within-its-limits': year('51', 1400, 1650),
    'middle-one-within-its-limits': year('102', 2500, 2900),
    'large-one-within-its-limits': year('136', 2650, 5200),
    'least-hot-water': year('51', 300, 1000),
    'less-than-the-least-hot-water': year('51', 299, 1000),
    'most-hot-water-of-the-small-one': year('51', 2100, 2100),
    'too-much-hot-water-for-the-small-one': year('51', 2101, 2000),
    'too-many-panels-for-the-small-one': year('51', 2000, 2101),
    'most-hot-water-of-the-middle-one': year('102', 2700, 3000),
    'too-much-hot-water-for-the-middle-one': year('102', 2701, 2000),
    'too-many-panels-for-the-middle-one': year('102', 2000, 3001),
    'most-hot-water-of-the-large-one': year('136', 2700, 6000),
    'too-much-hot-water-for-the-large-one': year('136', 2701, 2000),
    'too-many-panels-for-the-large-one': year('136', 2000, 6001),
    'two-flats-each-with-one': year('102', 2400, 1400, 2),
    'ten-flats-each-with-one': year('102', 18000, 2200, 10),
    'no-hours': case('51', [], []),
    'refused-no-water-heater': year('51', 1000, 1000, 0),
    'refused-half-a-water-heater': year('51', 1000, 1000, 1.5),
    'refused-negative-hot-water': case('51', [900000, -1], [0, 0]),
    'refused-negative-electricity': case('51', [900000, 0], [900000, -1]),
}
