from samples import pick

# The printed temperatures: those of the air for the columns, and those of the water or the room air for the rows.
AIR = {
    'heating-water': ['-15', '-7', '2', '7', '20'], 'heating-air': ['-15', '-7', '2', '7', '20'], 'dhw-outdoor': ['-7', '2', '7', '20', '35'],
    'dhw-extract': ['5', '10', '15', '20', '25', '30'], 'dhw-ambient': ['5', '10', '15', '20', '25', '30'],
}
ROWS = {
    'heating-water': ['23.5', '32.5', '42.5', '51', '60'], 'heating-air': ['5', '10', '15', '20', '25'],
    **{water: ['5', '15', '25', '35', '45', '55', '65'] for water in ('dhw-outdoor', 'dhw-extract', 'dhw-ambient')},
}


def table(columns, rows, air, heat, cell, order=None):
    """One machine in one hour. cell(row, column) gives the COP and the power in kW, with row and column as numbers from 1."""
    order = order or rows
    given = {'theta_amont': air, 'theta_aval': heat, 'N_amont': str(len(columns)), 'Val_theta_aval': order}
    for j in range(1, 7):
        given[f'Val_theta_amont_{j}'] = columns[j - 1] if j <= len(columns) else '0'
        cells = [cell(rows.index(row) + 1, j) if j <= len(columns) else ('0', '0') for row in order]
        given[f'COP_util_{j}'], given[f'Pabs_util_{j}'] = (list(part) for part in zip(*cells))
    return given


def machine(system, air, heat, cell, order=None):
    return table(AIR[system], ROWS[system], air, heat, cell, order)


def somewhere(rng, points):
    """A temperature on one of the points, below them, above them, or in one of the intervals between them."""
    numbers = [float(point) for point in points]
    if rng.random() < 0.1:
        return rng.choice(points)
    ends = [numbers[0] - 10, *numbers, numbers[-1] + 10]
    k = rng.randrange(len(ends) - 1)
    return pick(rng, ends[k], ends[k + 1])


def draw(rng):
    if rng.random() < 0.35:
        system = rng.choice(list(ROWS))
        columns, rows = AIR[system], ROWS[system]
    else:  # any table, also where the air is warmer than what is heated
        columns, rows = ([str(t) for t in sorted(rng.sample(range(-20, 41), n))] for n in (rng.choice([1, 2, 3, 4, 5, 6, 6, 6]), rng.randint(1, 7)))
    order = list(rows)
    if rng.random() < 0.2:
        rng.shuffle(order)
    return table(columns, rows, somewhere(rng, columns), somewhere(rng, rows), lambda i, j: (pick(rng, 1.2, 6), pick(rng, 0.4, 4)), order)


def uneven(i, j):
    """Invented values, all different and not on a plane, so that a wrong cell shows. Not those of a product."""
    return str(round(4.4 - 0.37 * i + 0.29 * j + 0.03 * i * j, 2)), str(round(1.9 - 0.11 * i + 0.07 * j + 0.01 * i * j, 2))


def empty(given, name, value='0'):
    return {**given, name: [value, *given[name][1:]]}


def between(points, k):
    k = min(k, len(points) - 1)
    return str((float(points[k - 1]) + float(points[k])) / 2)


WATER = machine('heating-water', '4', '36', uneven)
TANK = machine('dhw-extract', '22', '50', uneven)
ONE_CELL = table(['7'], ['32.5'], '7', '32.5', uneven)
TWO_BY_TWO = table(['-7', '7'], ['32.5', '42.5'], '0', '35', uneven)

NAMED = {
    'heating-with-water': WATER,
    'water-heater-on-extracted-air': TANK,
    'heating-room-air': machine('heating-air', '-3', '19', uneven),
    'water-heater-on-outdoor-air': machine('dhw-outdoor', '12', '48', uneven),
    'water-heater-in-a-garage': machine('dhw-ambient', '11', '40', uneven),
    'exactly-in-a-cell': machine('heating-water', '7', '32.5', uneven),
    'exactly-in-the-first-cell': machine('heating-water', '-15', '23.5', uneven),
    'exactly-in-the-last-cell': machine('heating-water', '20', '60', uneven),
    'exactly-in-the-last-cell-of-a-large-table': machine('dhw-extract', '30', '65', uneven),
    'colder-air-than-the-table': machine('heating-water', '-20', '36', uneven),
    'warmer-air-than-the-table': machine('heating-water', '24', '36', uneven),
    'colder-water-than-the-table': machine('heating-water', '4', '20', uneven),
    'warmer-water-than-the-table': machine('heating-water', '4', '63', uneven),
    'hot-water-in-frost': machine('dhw-outdoor', '-9', '50', uneven),
    'warmer-air-than-a-table-of-six-columns': machine('dhw-extract', '33', '50', uneven),
    'outside-on-both-sides': machine('dhw-ambient', '2', '70', uneven),
    'rows-in-another-order': machine('heating-water', '4', '36', uneven, ['60', '32.5', '23.5', '51', '42.5']),
    'two-columns-and-two-rows': TWO_BY_TWO,
    'warmer-air-than-two-columns': {**TWO_BY_TWO, 'theta_amont': '10'},
    'warmer-air-than-three-columns': table(['-7', '2', '7'], ['32.5', '42.5'], '9', '35', uneven),
    'warmer-air-than-four-columns': table(['-7', '2', '7', '20'], ['32.5', '42.5'], '21', '35', uneven),
    'one-cell-exactly': ONE_CELL,
    'one-cell-and-colder': {**ONE_CELL, 'theta_amont': '5', 'theta_aval': '30'},
    'one-cell-and-warmer': {**ONE_CELL, 'theta_amont': '9', 'theta_aval': '35'},
    **{f'middle-{k}-of-{system}': machine(system, between(AIR[system], k), between(ROWS[system], k), uneven)
       for system in ('heating-water', 'dhw-extract') for k in range(1, len(ROWS[system]))},
    'refused-no-column': {**WATER, 'N_amont': '0'},
    'refused-seven-columns': {**TANK, 'N_amont': '7'},
    'refused-half-a-column': {**WATER, 'N_amont': '4.5'},
    'refused-no-row': {name: [] if isinstance(value, list) else value for name, value in WATER.items()},
    'refused-row-twice': {**WATER, 'Val_theta_aval': ['23.5', '32.5', '32.5', '51', '60']},
    'refused-upper-row-twice': {**WATER, 'Val_theta_aval': ['23.5', '32.5', '42.5', '42.5', '60']},
    **{f'refused-column-{k}-not-warmer-than-column-{k - 1}': {**TANK, f'Val_theta_amont_{k}': TANK[f'Val_theta_amont_{k - 1}']} for k in range(2, 7)},
    **{f'refused-empty-cell-{name}': empty(TANK, name) for name in TANK if name.startswith(('COP', 'Pabs'))},
    **{f'refused-last-of-{k}-columns-{fault}': {**table(AIR['dhw-extract'][:k], ['45', '55'], '7', '50', uneven), **wrong}
       for k in range(2, 6) for fault, wrong in {
           'not-warmer': {f'Val_theta_amont_{k}': AIR['dhw-extract'][k - 2]},
           'without-cop': {f'COP_util_{k}': ['0', '3']},
           'without-power': {f'Pabs_util_{k}': ['0', '3']},
       }.items()},
}

SAME = 'Both forms give the value of that row or column: the other end of the interval then has the weight 0, or is the same.'
AT_THE_LIMIT = {label: SAME for label in (
    'j2: theta_amont < Val_theta_amont_1 -> theta_amont <= Val_theta_amont_1',
    'j2: theta_amont > theta_am_N -> theta_amont >= theta_am_N',
    'j2: theta_amont <= Val_theta_amont_5 -> theta_amont < Val_theta_amont_5',
    'theta_am1: theta_amont < Val_theta_amont_1 -> theta_amont <= Val_theta_amont_1',
    'theta_am2: theta_amont > theta_am_N -> theta_amont >= theta_am_N',
    'theta_av1: theta_aval < theta_av_1 -> theta_aval <= theta_av_1',
    'theta_av2: theta_aval < theta_av_1 -> theta_aval <= theta_av_1',
    'theta_av2: theta_aval > theta_av_N -> theta_aval >= theta_av_N',
    'theta_av2: Val_theta_aval > theta_av_1 -> Val_theta_aval >= theta_av_1',
)}
