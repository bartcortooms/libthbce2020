from samples import pick

# The rows of each printed table, their order of entry, the columns with their order of entry, and the pivot's column.
HOT = ['30', '35', '45', '50', '60']
COOL = ['4', '9.5', '15', '20.5', '26']
TABLES = {
    'heating-air-water': (HOT[:4], [4, 3, 1, 2], [5, 2, 3, 1, 4]),
    'heating-air-water-hot': (HOT, [4, 3, 1, 5, 2], [5, 2, 3, 1, 4]),
    'heating-brine-water': (HOT[:4], [3, 4, 1, 2], [1, 2, 3, 4, 5]),
    'heating-brine-water-hot': (HOT, [3, 4, 1, 5, 2], [1, 2, 3, 4, 5]),
    'heating-water-water': (HOT, [4, 3, 1, 5, 2], [2, 1, 3, 4]),
    'hot-water-air-water': (HOT, [5, 4, 3, 2, 1], [5, 2, 3, 1, 4]),
    'hot-water-brine-water': (HOT, [5, 4, 3, 2, 1], [1, 2, 3, 4, 5]),
    'hot-water-water-water': (HOT, [4, 3, 1, 5, 2], [2, 1, 3, 4]),
    'cooling-air': (COOL, [5, 1, 3, 2, 4], [5, 4, 3, 1, 2]),
    'cooling-tower': (COOL, [5, 1, 3, 2, 4], [4, 3, 2, 1, 5]),
}


def machine(name, value=None, rows=0, columns=0, order=None, **changes):
    """One machine. value(row, column) gives GUE and status of an entered cell; the first rows and columns in the printed order are entered."""
    lines, row_rank, column_rank = TABLES[name]
    order = order or lines
    given = {'machine': name, 'Type_cycle_FR': 'single' if name.startswith('cooling') else 'none', 'Statut_donnees': 'measured' if value else 'none',
             'Statut_val_pivot': 'default', 'Val_GUE': '0', 'M_aval': str(rows or 1), 'M_amont': str(columns or 1), 'theta_aval': order}
    for j in range(1, 6):
        entered = value and j <= len(column_rank) and column_rank[j - 1] <= columns
        cells = [value(row, j) if entered and row_rank[lines.index(row)] <= rows else ('0', 'none') for row in order]
        given[f'Performance_{j}'], given[f'COR_{j}'] = ([cell[i] for cell in cells] for i in (0, 1))
    return {**given, **changes}


def draw(rng):
    name = rng.choice(list(TABLES))
    lines, _, columns = TABLES[name]
    order = list(lines)
    if rng.random() < 0.2:
        rng.shuffle(order)
    cycle = {'Type_cycle_FR': rng.choice(['single', 'double'])} if name.startswith('cooling') else {}
    if rng.random() < 0.3:
        return machine(name, order=order, Statut_val_pivot=rng.choice(['declared', 'default']), Val_GUE=pick(rng, 0.4, 2.4, 2), **cycle)

    def cell(row, column):
        return pick(rng, 0.4, 1.9, 2), rng.choice(['certified', 'justified'])
    return machine(name, cell, rng.randint(1, len(lines)), rng.randint(1, len(columns)), order, **cycle)


def invented(row, column):
    """Invented values, all different, so that a cell in the wrong place shows. Not those of a product."""
    i = (COOL if row in COOL else HOT).index(row)
    return str(round(1.1 - 0.07 * i + 0.11 * column, 2)), 'justified' if (i + column) % 3 == 0 else 'certified'


def changed(given, name, row, value):
    """The same machine with another value in one cell."""
    column = list(given[name])
    column[given['theta_aval'].index(row)] = value
    return {**given, name: column}


def largest(name):
    return len(TABLES[name][0]), len(TABLES[name][2])


FULL = machine('heating-air-water-hot', invented, 5, 5)
PIVOT_ONLY = machine('heating-air-water', invented, 1, 1)
DECLARED = machine('heating-brine-water', Statut_val_pivot='declared', Val_GUE='1.6')

NAMED = {
    **{f'default-{name}': machine(name) for name in TABLES},
    **{f'default-double-effect-{name}': machine(name, Type_cycle_FR='double') for name in ('cooling-air', 'cooling-tower')},
    **{f'only-the-pivot-{name}': machine(name, invented, 1, 1) for name in TABLES},
    **{f'two-rows-two-columns-{name}': machine(name, invented, 2, 2) for name in TABLES},
    **{f'three-rows-one-column-{name}': machine(name, invented, 3, 1) for name in TABLES},
    **{f'one-row-three-columns-{name}': machine(name, invented, 1, 3) for name in TABLES},
    **{f'all-rows-but-one-column-{name}': machine(name, invented, largest(name)[0], largest(name)[1] - 1) for name in TABLES},
    **{f'all-cells-entered-{name}': machine(name, invented, *largest(name)) for name in TABLES},
    'rows-in-another-order': machine('cooling-tower', invented, 3, 3, ['26', '9.5', '4', '20.5', '15']),
    'only-a-justified-pivot': changed(PIVOT_ONLY, 'COR_4', '45', 'justified'),
    'declared-below-the-cap': DECLARED,
    'declared-above-the-cap': {**DECLARED, 'Val_GUE': '2'},
    'declared-exactly-at-the-cap': {**DECLARED, 'Val_GUE': '1.8875'},
    'declared-above-the-cap-hot-water-from-water': machine('hot-water-water-water', Statut_val_pivot='declared', Val_GUE='1.7'),
    'refused-a-row-is-missing': {name: value[:-1] if isinstance(value, list) else value for name, value in PIVOT_ONLY.items()},
    'refused-a-row-twice': {**PIVOT_ONLY, 'theta_aval': ['30', '35', '45', '45']},
    'refused-a-row-of-another-table': {**PIVOT_ONLY, 'theta_aval': ['30', '35', '45', '60']},
    'refused-no-pivot': changed(changed(PIVOT_ONLY, 'Performance_4', '45', '0'), 'COR_4', '45', 'none'),
    'refused-cooling-without-a-cycle': machine('cooling-air', Type_cycle_FR='none'),
    'refused-heating-with-a-cycle': machine('heating-air-water', Type_cycle_FR='single'),
    **{f'refused-a-needed-gue-is-0-in-column-{j}': changed(FULL, f'Performance_{j}', '35', '0') for j in range(1, 6)},
    **{f'refused-a-needed-status-is-missing-in-column-{j}': changed(FULL, f'COR_{j}', '50', 'none') for j in range(1, 6)},
    **{f'refused-a-gue-outside-in-column-{j}': changed(PIVOT_ONLY, f'Performance_{j}', '50', '1.2') for j in range(1, 6)},
    'refused-a-status-outside': changed(PIVOT_ONLY, 'COR_1', '30', 'certified'),
    'refused-a-fifth-column-that-does-not-exist': changed(changed(machine('heating-water-water', invented, 5, 4), 'Performance_5', '45', '1.5'), 'COR_5', '45', 'certified'),
    'refused-measured-cells-without-measured-data': {**PIVOT_ONLY, 'Statut_donnees': 'none'},
    'refused-no-rows-entered': {**PIVOT_ONLY, 'M_aval': '0'},
    'refused-no-columns-entered': {**PIVOT_ONLY, 'M_amont': '0'},
    'refused-half-a-row': {**PIVOT_ONLY, 'M_aval': '1.5'},
    'refused-half-a-column': {**PIVOT_ONLY, 'M_amont': '1.5'},
    'refused-too-many-rows': {**machine('heating-air-water', invented, 4, 5), 'M_aval': '5'},
    'refused-too-many-columns': {**machine('heating-water-water', invented, 5, 4), 'M_amont': '5'},
    'refused-declared-gue-of-0': {**DECLARED, 'Val_GUE': '0'},
    'refused-negative-gue': machine('heating-air-water', Val_GUE='-1'),
}
