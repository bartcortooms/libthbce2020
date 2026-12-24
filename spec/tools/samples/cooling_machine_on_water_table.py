from samples import pick

# For each machine: the rows of the printed table, then rows and columns in the order in which they are entered (the pivot first).
WATER = ['4', '9.5', '15', '20.5', '26']
AIR = ['22', '27', '32', '37']
FIRST_WATER = ['9.5', '20.5', '15', '26', '4']
FIRST_AIR = ['27', '22', '32', '37']
KINDS = {
    'cooling-fresh-air-by-extracted-air': (['5', '15', '25', '35', '45'], ['35', '25', '45', '15', '5'], [2, 3, 1, 4]),
    'cooling-water-by-water': (WATER, FIRST_WATER, [4, 3, 2, 1, 5]),
    'cooling-air-by-water': (AIR, FIRST_AIR, [4, 3, 2, 1, 5]),
    'cooling-air-by-ground-water': (AIR, FIRST_AIR, [2, 3, 1, 4]),
    'cooling-water-by-ground-water': (WATER, FIRST_WATER, [2, 3, 1, 4]),
}
COLUMNS = range(1, 6)


def machine(kind, value=None, rows=1, columns=1, order=None, **changes):
    """One machine. value(row, column) gives EER, status and power of an entered cell; the first rows and columns are entered."""
    printed, first_rows, first_columns = KINDS[kind]
    order = order or printed
    given = {'Sys_Thermo_Fr': kind, 'Statut_donnees': 'measured' if value else 'none', 'Statut_val_pivot': 'default', 'Val_EER': '0',
             'Val_Pabs': '0' if value else '2', 'M_aval': str(rows), 'M_amont': str(columns), 'theta_aval': order}
    for j in COLUMNS:
        cells = [value(row, j) if value and row in first_rows[:rows] and j in first_columns[:columns] else ('0', 'none', '0') for row in order]
        for name, part in zip(('Performance', 'COR', 'Pabs'), zip(*cells)):
            given[f'{name}_{j}'] = list(part)
    return {**given, **changes}


def draw(rng):
    kind = rng.choice(list(KINDS))
    order = list(KINDS[kind][0])
    if rng.random() < 0.2:
        rng.shuffle(order)
    if rng.random() < 0.35:
        return machine(kind, order=order, Statut_val_pivot=rng.choice(['declared', 'default']), Val_EER=pick(rng, 1.5, 6), Val_Pabs=pick(rng, 0.4, 6))

    def cell(row, column):
        return pick(rng, 1.2, 7), rng.choice(['certified', 'justified']), pick(rng, 0.4, 6)
    return machine(kind, cell, rng.randint(1, len(order)), rng.randint(1, len(KINDS[kind][2])), order)


def invented(row, column):
    """Invented values, all different, so that a cell in the wrong place shows. Not those of a product."""
    i = next(rows for rows, _, _ in KINDS.values() if row in rows).index(row)
    return str(round(5.9 + 0.3 * i - 0.4 * column, 1)), 'justified' if (i + column) % 3 == 0 else 'certified', str(round(1.9 + 0.1 * i - 0.07 * column, 2))


def changed(given, name, row, value):
    """The same machine with another value in one cell."""
    column = list(given[name])
    column[given['theta_aval'].index(row)] = value
    return {**given, name: column}


def short(kind):
    return kind.removeprefix('cooling-')


FRESH, WATER_WATER, AIR_WATER, AIR_GROUND, WATER_GROUND = KINDS
FULL = machine(WATER_WATER, invented, 5, 5)
PIVOT_ONLY = machine(AIR_GROUND, invented)
SOME = machine(AIR_GROUND, invented, 2, 3)
DECLARED = machine(WATER_GROUND, Statut_val_pivot='declared', Val_EER='4')

NAMED = {
    **{f'default-{short(kind)}': machine(kind) for kind in KINDS},
    **{f'all-cells-entered-{short(kind)}': machine(kind, invented, len(rows), len(columns)) for kind, (rows, _, columns) in KINDS.items()},
    **{f'some-cells-entered-{short(kind)}': machine(kind, invented, 2, 2) for kind in KINDS},
    **{f'only-the-pivot-{short(kind)}': machine(kind, invented) for kind in KINDS},
    **{f'one-row-entered-{short(kind)}': machine(kind, invented, 1, len(columns)) for kind, (_, _, columns) in KINDS.items()},
    **{f'one-column-entered-{short(kind)}': machine(kind, invented, len(rows), 1) for kind, (rows, _, _) in KINDS.items()},
    **{f'three-rows-three-columns-{short(kind)}': machine(kind, invented, 3, 3) for kind in KINDS},
    **{f'four-rows-one-column-{short(kind)}': machine(kind, invented, 4, 1) for kind in (FRESH, WATER_WATER, WATER_GROUND)},
    'only-a-justified-pivot': changed(PIVOT_ONLY, 'COR_2', '27', 'justified'),
    'rows-in-another-order': machine(WATER_GROUND, invented, 3, 2, ['26', '9.5', '4', '20.5', '15']),
    'declared-below-the-cap': DECLARED,
    'declared-exactly-at-the-cap': {**DECLARED, 'Val_EER': '4.625'},
    'declared-above-the-cap': {**DECLARED, 'Val_EER': '5'},
    'declared-above-the-cap-air-by-water': machine(AIR_WATER, Statut_val_pivot='declared', Val_EER='5'),
    'declared-above-the-cap-fresh-air': machine(FRESH, Statut_val_pivot='declared', Val_EER='5'),
    'declared-worse-than-the-default': {**DECLARED, 'Val_EER': '2'},
    'refused-a-row-is-missing': {name: value[:-1] if isinstance(value, list) else value for name, value in PIVOT_ONLY.items()},
    'refused-a-row-twice': {**PIVOT_ONLY, 'theta_aval': ['22', '27', '32', '32']},
    'refused-a-row-of-another-table': {**PIVOT_ONLY, 'theta_aval': ['22', '27', '32', '26']},
    'refused-no-pivot': changed(changed(changed(PIVOT_ONLY, 'Performance_2', '27', '0'), 'COR_2', '27', 'none'), 'Pabs_2', '27', '0'),
    **{f'refused-a-needed-{what}-is-0-in-column-{j}': changed(FULL, f'{name}_{j}', '9.5', '0')
       for what, name in (('eer', 'Performance'), ('power', 'Pabs')) for j in COLUMNS},
    **{f'refused-a-needed-status-is-missing-in-column-{j}': changed(FULL, f'COR_{j}', '20.5', 'none') for j in COLUMNS},
    'refused-an-eer-outside': changed(SOME, 'Performance_4', '27', '4'),
    'refused-an-eer-in-a-column-that-is-not-there': changed(SOME, 'Performance_5', '27', '4'),
    'refused-a-power-outside': changed(SOME, 'Pabs_1', '37', '1'),
    'refused-a-status-outside': changed(SOME, 'COR_2', '37', 'certified'),
    'refused-measured-cells-without-measured-data': {**PIVOT_ONLY, 'Statut_donnees': 'none', 'Val_Pabs': '2'},
    'refused-the-second-column-of-table-201': machine(FRESH, invented, 1, 2) | {'Performance_1': ['0', '0', '0', '4', '0'], 'COR_1': ['none', 'none', 'none', 'certified', 'none'], 'Pabs_1': ['0', '0', '0', '2', '0'],
                                                                             'Performance_3': ['0'] * 5, 'COR_3': ['none'] * 5, 'Pabs_3': ['0'] * 5},
    'refused-no-rows-entered': {**PIVOT_ONLY, 'M_aval': '0'},
    'refused-no-columns-entered': {**PIVOT_ONLY, 'M_amont': '0'},
    'refused-half-a-row': {**PIVOT_ONLY, 'M_aval': '1.5'},
    'refused-half-a-column': {**PIVOT_ONLY, 'M_amont': '1.5'},
    'refused-too-many-rows': {**machine(AIR_GROUND, invented, 4, 4), 'M_aval': '5'},
    'refused-too-many-columns-ground-water': {**machine(AIR_GROUND, invented, 4, 4), 'M_amont': '5'},
    'refused-too-many-columns': {**machine(AIR_WATER, invented, 4, 5), 'M_amont': '6'},
    'refused-no-power-at-the-pivot': {**DECLARED, 'Val_Pabs': '0'},
    'refused-declared-eer-of-0': {**DECLARED, 'Val_EER': '0'},
    'refused-negative-eer': {**machine(WATER_WATER), 'Val_EER': '-1'},
    'refused-negative-power': {**PIVOT_ONLY, 'Val_Pabs': '-1'},
}
