from samples import pick
from samples.gas_absorption_heat_pump_gue_table import TABLES

AIR, BRINE, WATER = ['-15', '-7', '2', '7', '20'], ['-2.5', '2.5', '7.5', '12.5', '17.5'], ['2.5', '7.5', '12.5', '17.5']
COLUMNS = {name: AIR if 'air-water' in name else BRINE if 'brine' in name else WATER for name in TABLES}
COLUMNS.update({'cooling-air': ['5', '15', '25', '35', '45'], 'cooling-tower': ['2.5', '12.5', '22.5', '32.5', '42.5']})


def uneven(i, j):
    """Invented values, all different and not on a plane, so that a wrong cell shows. Not those of a product."""
    return str(round(1.4 - 0.07 * i + 0.09 * j + 0.01 * i * j, 2)), str(24000 - 310 * i + 270 * j + 40 * i * j), str(900 - 21 * i + 17 * j + 5 * i * j)


def machine(name, source, water, cell=uneven, order=None):
    """One machine in one hour. cell(row, column) gives GUE, gas and electricity, with row and column as numbers from 1."""
    rows, columns = TABLES[name][0], COLUMNS[name]
    order = order or rows
    given = {'machine': name, 'theta_amont': source, 'theta_aval': water, 'ligne_aval': order}
    for j in range(1, 6):
        cells = [cell(rows.index(row) + 1, j) if j <= len(columns) else ('0', '0', '0') for row in order]
        for i, part in enumerate(('GUE', 'Pabs', 'Paux')):
            given[f'{part}_util_{j}'] = [one[i] for one in cells]
    return given


def somewhere(rng, points):
    """A temperature on one of the points, below them, above them, or in one of the intervals between them."""
    if rng.random() < 0.1:
        return rng.choice(points)
    numbers = [float(point) for point in points]
    ends = [numbers[0] - 10, *numbers, numbers[-1] + 10]
    k = rng.randrange(len(ends) - 1)
    return pick(rng, ends[k], ends[k + 1])


def draw(rng):
    name = rng.choice(list(TABLES))
    order = list(TABLES[name][0])
    if rng.random() < 0.2:
        rng.shuffle(order)
    return machine(name, somewhere(rng, COLUMNS[name]), somewhere(rng, order if order == sorted(order, key=float) else sorted(order, key=float)),
                   lambda i, j: (pick(rng, 0.4, 1.9, 2), pick(rng, 5000, 60000, 0), pick(rng, 50, 2500, 0)), order)


def middle(points, k):
    k = min(k, len(points) - 1)
    return str((float(points[k - 1]) + float(points[k])) / 2)


HEATING = machine('heating-air-water', '4', '37')
SMALL = machine('heating-water-water', '6', '41')


def without(given, part, j):
    column = given[f'{part}_util_{j}']
    return {**given, f'{part}_util_{j}': [column[0], '0', *column[2:]]}


NAMED = {
    'heating-on-a-mild-day': HEATING,
    'heating-in-frost': machine('heating-air-water', '-11', '48'),
    **{f'in-column-interval-{k}-{name}': machine(name, middle(COLUMNS[name], k), middle(TABLES[name][0], k)) for name in TABLES for k in range(1, len(COLUMNS[name]))},
    **{f'outside-cold-{name}': machine(name, '-20', '2') for name in TABLES},
    **{f'outside-warm-{name}': machine(name, '50', '70') for name in TABLES},
    'exactly-in-the-first-cell': machine('heating-air-water', '-15', '30'),
    'exactly-in-the-last-cell': machine('heating-air-water', '20', '50'),
    'exactly-in-the-last-cell-of-four-columns': machine('heating-water-water', '17.5', '60'),
    'exactly-in-the-pivot': machine('hot-water-brine-water', '-2.5', '60'),
    'rows-in-another-order': machine('cooling-air', '31', '12', uneven, ['26', '9.5', '4', '20.5', '15']),
    'refused-a-row-is-missing': {name: value[:-1] if isinstance(value, list) else value for name, value in HEATING.items()},
    'refused-a-row-twice': {**HEATING, 'ligne_aval': ['30', '35', '45', '45']},
    'refused-a-row-of-another-table': {**HEATING, 'ligne_aval': ['30', '35', '45', '60']},
    **{f'refused-an-empty-cell-{part}-{j}': without(HEATING, part, j) for part in ('GUE', 'Pabs', 'Paux') for j in range(1, 6)},
}

SAME = 'exactly at a temperature of the table both choices give the value of that column or row'
AT_THE_LIMIT = {
    "j2: theta_amont < Val_theta_amont[machine, '1'] -> theta_amont <= Val_theta_amont[machine, '1']": SAME,
    "j2: theta_amont <= Val_theta_amont[machine, '2'] -> theta_amont < Val_theta_amont[machine, '2']": SAME,
    "j2: theta_amont <= Val_theta_amont[machine, '3'] -> theta_amont < Val_theta_amont[machine, '3']": SAME,
    "j2: theta_amont <= Val_theta_amont[machine, '4'] -> theta_amont < Val_theta_amont[machine, '4']": SAME,
    "theta_am1: theta_amont < Val_theta_amont[machine, '1'] -> theta_amont <= Val_theta_amont[machine, '1']": SAME,
    'theta_am2: theta_amont > theta_am_N -> theta_amont >= theta_am_N': SAME,
    'theta_av1: theta_aval < theta_av_1 -> theta_aval <= theta_av_1': SAME,
    'theta_av2: theta_aval > theta_av_N -> theta_aval >= theta_av_N': SAME,
}
