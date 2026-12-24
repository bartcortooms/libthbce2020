from samples import pick

# The rows of the two printed tables, and the order in which rows and columns are entered (the pivot first).
ROWS = {'cooling-water': ['4', '9.5', '15', '20.5', '26'], 'cooling-air': ['22', '27', '32', '37']}
FIRST_ROWS = {'cooling-water': ['9.5', '20.5', '15', '26', '4'], 'cooling-air': ['27', '22', '32', '37']}
FIRST_COLUMNS = [4, 3, 2, 1, 5]
COLUMNS = range(1, 6)


def machine(system, value=None, rows=0, columns=0, order=None, **changes):
    """One machine. value(row, column) gives EER, status and power of an entered cell; the first rows and columns are entered."""
    order = order or ROWS[system]
    given = {'Sys_Thermo_Fr': system, 'Statut_donnees': 'measured' if value else 'none', 'Statut_val_pivot': 'default', 'Val_EER': '0',
             'Val_Pabs': '0' if value else '2', 'M_aval': str(rows or 1), 'M_amont': str(columns or 1), 'theta_aval': order}
    for j in COLUMNS:
        cells = [value(row, j) if value and row in FIRST_ROWS[system][:rows] and j in FIRST_COLUMNS[:columns] else ('0', 'none', '0') for row in order]
        for name, part in zip(('Performance', 'COR', 'Pabs'), zip(*cells)):
            given[f'{name}_{j}'] = list(part)
    return {**given, **changes}


def draw(rng):
    system = rng.choice(list(ROWS))
    order = list(ROWS[system])
    if rng.random() < 0.2:
        rng.shuffle(order)
    if rng.random() < 0.3:
        return machine(system, order=order, Statut_val_pivot=rng.choice(['declared', 'default']), Val_EER=pick(rng, 1.5, 6), Val_Pabs=pick(rng, 0.4, 6))

    def cell(row, column):
        return pick(rng, 1.2, 7), rng.choice(['certified', 'justified']), pick(rng, 0.4, 6)
    return machine(system, cell, rng.randint(1, len(order)), rng.randint(1, 5), order)


def invented(row, column):
    """Invented values, all different, so that a cell in the wrong place shows. Not those of a product."""
    i = [r for rows in ROWS.values() for r in rows].index(row) % 5
    return str(round(4.9 + 0.3 * i - 0.4 * column, 1)), 'justified' if (i + column) % 3 == 0 else 'certified', str(round(1.9 + 0.1 * i - 0.07 * column, 2))


def changed(given, name, row, value):
    """The same machine with another value in one cell."""
    column = list(given[name])
    column[given['theta_aval'].index(row)] = value
    return {**given, name: column}


AIR = machine('cooling-air', invented, 2, 3)
FULL = machine('cooling-water', invented, 5, 5)
PIVOT_ONLY = machine('cooling-air', invented, 1, 1)
DECLARED = machine('cooling-air', Statut_val_pivot='declared', Val_EER='3')

NAMED = {
    **{f'default-{system}': machine(system) for system in ROWS},
    **{f'all-cells-entered-{system}': machine(system, invented, len(ROWS[system]), 5) for system in ROWS},
    **{f'some-cells-entered-{system}': machine(system, invented, 2, 2) for system in ROWS},
    **{f'only-the-pivot-{system}': machine(system, invented, 1, 1) for system in ROWS},
    **{f'one-row-entered-{system}': machine(system, invented, 1, 5) for system in ROWS},
    **{f'one-column-entered-{system}': machine(system, invented, len(ROWS[system]), 1) for system in ROWS},
    'air-three-rows-one-column': machine('cooling-air', invented, 3, 1),
    'water-three-rows-three-columns': machine('cooling-water', invented, 3, 3),
    'water-four-rows-four-columns': machine('cooling-water', invented, 4, 4),
    'only-a-justified-pivot': changed(PIVOT_ONLY, 'COR_4', '27', 'justified'),
    'rows-in-another-order': machine('cooling-water', invented, 3, 3, ['26', '9.5', '4', '20.5', '15']),
    'declared-below-the-cap': DECLARED,
    'declared-exactly-at-the-cap': {**DECLARED, 'Val_EER': '3.375'},
    'declared-above-the-cap': {**DECLARED, 'Val_EER': '4'},
    'declared-above-the-cap-water': machine('cooling-water', Statut_val_pivot='declared', Val_EER='4.1'),
    'declared-worse-than-the-default': {**DECLARED, 'Val_EER': '2'},
    'refused-a-row-is-missing': {name: value[:-1] if isinstance(value, list) else value for name, value in PIVOT_ONLY.items()},
    'refused-a-row-twice': {**PIVOT_ONLY, 'theta_aval': ['22', '27', '32', '32']},
    'refused-a-row-of-another-table': {**PIVOT_ONLY, 'theta_aval': ['22', '27', '32', '26']},
    'refused-no-pivot': changed(changed(changed(PIVOT_ONLY, 'Performance_4', '27', '0'), 'COR_4', '27', 'none'), 'Pabs_4', '27', '0'),
    **{f'refused-a-needed-{what}-is-0-in-column-{j}': changed(FULL, f'{name}_{j}', '9.5', '0')
       for what, name in (('eer', 'Performance'), ('power', 'Pabs')) for j in COLUMNS},
    **{f'refused-a-needed-status-is-missing-in-column-{j}': changed(FULL, f'COR_{j}', '20.5', 'none') for j in COLUMNS},
    'refused-an-eer-outside': changed(AIR, 'Performance_5', '27', '4'),
    'refused-a-power-outside': changed(AIR, 'Pabs_1', '27', '1'),
    'refused-a-status-outside': changed(AIR, 'COR_4', '37', 'certified'),
    'refused-measured-cells-without-measured-data': {**PIVOT_ONLY, 'Statut_donnees': 'none', 'Val_Pabs': '2'},
    'refused-no-rows-entered': {**PIVOT_ONLY, 'M_aval': '0'},
    'refused-no-columns-entered': {**PIVOT_ONLY, 'M_amont': '0'},
    'refused-half-a-row': {**PIVOT_ONLY, 'M_aval': '1.5'},
    'refused-half-a-column': {**PIVOT_ONLY, 'M_amont': '1.5'},
    'refused-too-many-rows': {**machine('cooling-air', invented, 4, 5), 'M_aval': '5'},
    'refused-too-many-columns': {**machine('cooling-air', invented, 4, 5), 'M_amont': '6'},
    'refused-no-power-at-the-pivot': {**DECLARED, 'Val_Pabs': '0'},
    'refused-declared-eer-of-0': {**DECLARED, 'Val_EER': '0'},
    'refused-negative-eer': {**machine('cooling-water'), 'Val_EER': '-1'},
    'refused-negative-power': {**PIVOT_ONLY, 'Val_Pabs': '-1'},
}
