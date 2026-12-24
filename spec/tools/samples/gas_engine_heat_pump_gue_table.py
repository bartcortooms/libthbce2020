from samples import pick

# The rows of each printed table, their order of entry, and the order of entry of the columns.
TABLES = {
    'heating-air-water': (['23.5', '32.5', '42.5', '51', '60'], [4, 1, 2, 3, 5], [5, 2, 3, 1, 4]),
    'heating-air-air': (['5', '10', '15', '20', '25'], [5, 4, 2, 1, 3], [5, 2, 3, 1, 4]),
    'cooling-air-water': (['4', '9.5', '15', '20.5', '26'], [5, 1, 3, 2, 4], [5, 4, 3, 1, 2]),
    'cooling-air-air': (['22', '27', '32', '37'], [2, 1, 3, 4], [4, 3, 2, 1, 5]),
}


def machine(name, value=None, rows=0, columns=0, order=None, **changes):
    """One machine. value(row, column) gives GUE and status of an entered cell; the first rows and columns in the printed order are entered."""
    lines, row_rank, column_rank = TABLES[name]
    order = order or lines
    given = {'machine': name, 'Statut_donnees': 'measured' if value else 'none', 'Statut_pivot': 'default', 'Val_GUE': '0',
             'M_aval': str(rows or 1), 'M_amont': str(columns or 1), 'theta_aval': order}
    for j in range(1, 6):
        entered = value and column_rank[j - 1] <= columns
        cells = [value(row, j) if entered and row_rank[lines.index(row)] <= rows else ('0', 'none') for row in order]
        given[f'GUE_{j}'], given[f'COR_{j}'] = ([cell[i] for cell in cells] for i in (0, 1))
    return {**given, **changes}


def draw(rng):
    name = rng.choice(list(TABLES))
    lines = TABLES[name][0]
    order = list(lines)
    if rng.random() < 0.2:
        rng.shuffle(order)
    if rng.random() < 0.3:
        return machine(name, order=order, Statut_pivot=rng.choice(['declared', 'default']), Val_GUE=pick(rng, 0.4, 2.4, 2))

    def cell(row, column):
        return pick(rng, 0.4, 1.9, 2), rng.choice(['certified', 'justified'])
    return machine(name, cell, rng.randint(1, len(lines)), rng.randint(1, 5), order)


def invented(row, column):
    """Invented values, all different, so that a cell in the wrong place shows. Not those of a product."""
    i = next(lines.index(row) for lines, _, _ in TABLES.values() if row in lines)
    return str(round(1.1 - 0.07 * i + 0.11 * column, 2)), 'justified' if (i + column) % 3 == 0 else 'certified'


def changed(given, name, row, value):
    """The same machine with another value in one cell."""
    column = list(given[name])
    column[given['theta_aval'].index(row)] = value
    return {**given, name: column}


FULL = machine('heating-air-water', invented, 5, 5)
PIVOT_ONLY = machine('heating-air-water', invented, 1, 1)
DECLARED = machine('heating-air-air', Statut_pivot='declared', Val_GUE='1.6')

NAMED = {
    **{f'default-{name}': machine(name) for name in TABLES},
    **{f'declared-{name}': machine(name, Statut_pivot='declared', Val_GUE='1.1') for name in TABLES},
    **{f'declared-above-the-cap-{name}': machine(name, Statut_pivot='declared', Val_GUE='2') for name in TABLES},
    **{f'{rows}-rows-{columns}-columns-{name}': machine(name, invented, rows, columns) for name in TABLES
       for rows, columns in ((1, 1), (2, 2), (3, 1), (1, 3), (2, 5), (4, 4), (len(TABLES[name][0]), 5))},
    'rows-in-another-order': machine('cooling-air-water', invented, 3, 3, ['26', '9.5', '4', '20.5', '15']),
    'only-a-justified-pivot': changed(PIVOT_ONLY, 'COR_4', '32.5', 'justified'),
    'declared-exactly-at-the-cap': {**DECLARED, 'Val_GUE': '1.75'},
    'refused-a-row-is-missing': {name: value[:-1] if isinstance(value, list) else value for name, value in PIVOT_ONLY.items()},
    'refused-a-row-twice': {**PIVOT_ONLY, 'theta_aval': ['23.5', '32.5', '42.5', '51', '51']},
    'refused-a-row-of-another-table': {**PIVOT_ONLY, 'theta_aval': ['23.5', '32.5', '42.5', '51', '37']},
    'refused-no-pivot': changed(changed(PIVOT_ONLY, 'GUE_4', '32.5', '0'), 'COR_4', '32.5', 'none'),
    **{f'refused-a-needed-gue-is-0-in-column-{j}': changed(FULL, f'GUE_{j}', '51', '0') for j in range(1, 6)},
    **{f'refused-a-needed-status-is-missing-in-column-{j}': changed(FULL, f'COR_{j}', '60', 'none') for j in range(1, 6)},
    **{f'refused-a-gue-outside-in-column-{j}': changed(PIVOT_ONLY, f'GUE_{j}', '51', '1.2') for j in range(1, 6)},
    **{f'refused-a-status-outside-in-column-{j}': changed(PIVOT_ONLY, f'COR_{j}', '51', 'certified') for j in range(1, 6)},
    'refused-measured-cells-without-measured-data': {**PIVOT_ONLY, 'Statut_donnees': 'none'},
    'refused-no-rows-entered': {**PIVOT_ONLY, 'M_aval': '0'},
    'refused-no-columns-entered': {**PIVOT_ONLY, 'M_amont': '0'},
    'refused-half-a-row': {**PIVOT_ONLY, 'M_aval': '1.5'},
    'refused-half-a-column': {**PIVOT_ONLY, 'M_amont': '1.5'},
    'refused-too-many-rows': {**machine('cooling-air-air', invented, 4, 5), 'M_aval': '5'},
    'refused-too-many-columns': {**FULL, 'M_amont': '6'},
    'refused-declared-gue-of-0': {**DECLARED, 'Val_GUE': '0'},
    'refused-negative-gue': {**DECLARED, 'Statut_pivot': 'default', 'Val_GUE': '-1'},
}
