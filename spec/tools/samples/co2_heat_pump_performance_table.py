from samples import pick

ROWS = ['2', '10', '15', '20', '26']
FIRST_ROWS = ['15', '10', '20', '2', '26']  # the order in which rows are entered, the pivot first
FIRST_COLUMNS = [3, 4, 1, 2, 5]


def machine(value=None, rows=0, columns=0, order=None, **changes):
    """One machine. value(row, column) gives COP, status and power of an entered cell; the first rows and columns are entered."""
    order = order or ROWS
    given = {'Statut_donnees': 'measured' if value else 'none', 'Statut_val_pivot': 'default', 'Val_COP': '0', 'Val_Pabs': '0' if value else '2',
             'M_aval': str(rows or 1), 'M_amont': str(columns or 1), 'theta_aval': order}
    for j in range(1, 6):
        cells = [value(row, j) if value and row in FIRST_ROWS[:rows] and j in FIRST_COLUMNS[:columns] else ('0', 'none', '0') for row in order]
        for name, part in zip(('Performance', 'COR', 'Pabs'), zip(*cells)):
            given[f'{name}_{j}'] = list(part)
    return {**given, **changes}


def draw(rng):
    if rng.random() < 0.3:
        return machine(Statut_val_pivot=rng.choice(['declared', 'default']), Val_COP=pick(rng, 1.2, 5), Val_Pabs=pick(rng, 2, 40))

    def cell(row, column):
        return pick(rng, 1.2, 6), rng.choice(['certified', 'justified']), pick(rng, 2, 40)
    order = list(ROWS)
    if rng.random() < 0.2:
        rng.shuffle(order)
    return machine(cell, rng.randint(1, 5), rng.randint(1, 5), order)


def invented(row, column):
    """Invented values, all different, so that a cell in the wrong place shows. Not those of a product."""
    i = ROWS.index(row)
    return str(round(4.7 - 0.31 * i + 0.27 * column, 2)), 'justified' if (i + column) % 3 == 0 else 'certified', str(round(7.5 - 0.23 * i + 0.17 * column, 2))


def changed(given, name, row, value):
    """The same machine with another value in one cell."""
    column = list(given[name])
    column[given['theta_aval'].index(row)] = value
    return {**given, name: column}


def whole_column(rows, columns, j):
    """More cells in column j than M_aval and M_amont announce."""
    return {**machine(invented, rows, columns), **{f'{name}_{j}': machine(invented, 5, 5)[f'{name}_{j}'] for name in ('Performance', 'COR', 'Pabs')}}


FULL = machine(invented, 5, 5)
PIVOT_ONLY = machine(invented, 1, 1)
DECLARED = machine(Statut_val_pivot='declared', Val_COP='2.5', Val_Pabs='6')
THREE = machine(invented, 3, 3)
NAMED = {
    'nothing-known': machine(),
    'declared-below-the-cap': DECLARED,
    'declared-exactly-at-the-cap': {**DECLARED, 'Val_COP': '2.75'},
    'declared-above-the-cap': {**DECLARED, 'Val_COP': '3.5'},
    'all-cells-entered': FULL,
    'only-the-pivot': PIVOT_ONLY,
    'only-a-justified-pivot': changed(PIVOT_ONLY, 'COR_3', '15', 'justified'),
    'two-rows-one-column': machine(invented, 2, 1),
    'one-row-air-at-20-entered': machine(invented, 1, 2),
    'one-row-three-columns': machine(invented, 1, 3),
    'one-row-four-columns': machine(invented, 1, 4),
    'one-row-five-columns': machine(invented, 1, 5),
    'three-rows-one-column': machine(invented, 3, 1),
    'four-rows-one-column': machine(invented, 4, 1),
    'five-rows-one-column': machine(invented, 5, 1),
    'three-rows-and-three-columns': THREE,
    'rows-in-another-order': machine(invented, 3, 3, ['26', '15', '2', '20', '10']),
    'refused-a-row-is-missing': {name: value[:-1] if isinstance(value, list) else value for name, value in PIVOT_ONLY.items()},
    'refused-a-row-twice': {**PIVOT_ONLY, 'theta_aval': ['2', '10', '15', '20', '20']},
    'refused-no-pivot': changed(changed(changed(PIVOT_ONLY, 'Performance_3', '15', '0'), 'COR_3', '15', 'none'), 'Pabs_3', '15', '0'),
    **{f'refused-a-needed-{what}-is-0-in-column-{j}': changed(FULL, f'{name}_{j}', '10', '0')
       for what, name in (('cop', 'Performance'), ('power', 'Pabs')) for j in range(1, 6)},
    **{f'refused-all-rows-in-column-{j}-with-two-announced': whole_column(2, 5, j) for j in range(1, 6)},
    **{f'refused-column-{j}-with-only-the-pivot-column-announced': whole_column(5, 1, j) for j in (1, 2, 4, 5)},
    'refused-a-needed-status-is-missing': changed(FULL, 'COR_2', '10', 'none'),
    'refused-a-cop-outside': changed(THREE, 'Performance_5', '15', '4'),
    'refused-a-power-outside': changed(THREE, 'Pabs_2', '15', '6'),
    'refused-a-status-outside': changed(THREE, 'COR_3', '26', 'certified'),
    'refused-measured-cells-without-measured-data': {**PIVOT_ONLY, 'Statut_donnees': 'none', 'Val_Pabs': '2'},
    'refused-no-rows-entered': {**PIVOT_ONLY, 'M_aval': '0'},
    'refused-no-columns-entered': {**PIVOT_ONLY, 'M_amont': '0'},
    'refused-half-a-row': {**PIVOT_ONLY, 'M_aval': '1.5'},
    'refused-half-a-column': {**PIVOT_ONLY, 'M_amont': '1.5'},
    'refused-too-many-rows': {**FULL, 'M_aval': '6'},
    'refused-too-many-columns': {**FULL, 'M_amont': '6'},
    'refused-no-power-at-the-pivot': {**DECLARED, 'Val_Pabs': '0'},
    'refused-declared-cop-of-0': {**DECLARED, 'Val_COP': '0'},
    'refused-negative-cop': {**machine(), 'Val_COP': '-1'},
    'refused-negative-power': {**PIVOT_ONLY, 'Val_Pabs': '-1'},
}
