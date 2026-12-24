from samples import pick

ROWS = ['35', '45', '55', '65']
FIRST_ROWS = ['45', '55', '65', '35']
FIRST_COLUMNS = [2, 1, 3]


def machine(value=None, rows=0, columns=0, order=None, **changes):
    """One machine. value(row, column) gives COP, status and power of an entered cell; the first rows and columns are entered."""
    order = order or ROWS
    given = {'Statut_donnees': 'measured' if value else 'none', 'Statut_val_pivot': 'default', 'Val_COP': '0', 'Val_Pabs': '0' if value else '8',
             'M_aval': str(rows or 1), 'M_amont': str(columns or 1), 'theta_aval': order}
    for j in (1, 2, 3):
        cells = [value(row, j) if value and row in FIRST_ROWS[:rows] and j in FIRST_COLUMNS[:columns] else ('0', 'none', '0') for row in order]
        for name, part in zip(('Performance', 'COR', 'Pabs'), zip(*cells)):
            given[f'{name}_{j}'] = list(part)
    return {**given, **changes}


def draw(rng):
    order = ROWS[:]
    if rng.random() < 0.3:
        rng.shuffle(order)
    if rng.random() < 0.4:
        return machine(None, 0, 0, order, Statut_val_pivot=rng.choice(['declared', 'declared', 'default']), Val_COP=pick(rng, 2, 6), Val_Pabs=pick(rng, 2, 40))
    return machine(lambda row, column: (pick(rng, 1.5, 6), rng.choice(['certified', 'justified']), pick(rng, 2, 40)), rng.randint(1, 4), rng.randint(1, 3), order)


def invented(row, column):
    """Invented values, all different, so that a cell in the wrong place shows. Not those of a product."""
    i = ROWS.index(row)
    return str(round(5.1 - 0.7 * i + 0.3 * column, 1)), 'justified' if (i + column) % 3 == 0 else 'certified', str(round(9 - 0.8 * i + 0.3 * column, 1))


def changed(given, name, row, value):
    column = list(given[name])
    column[given['theta_aval'].index(row)] = value
    return {**given, name: column}


FULL = machine(invented, 4, 3)
SOME = machine(invented, 2, 2)
PIVOT = machine(invented, 1, 1)
DECLARED = machine(Statut_val_pivot='declared', Val_COP='4')
NAMED = {
    'default': machine(),
    'default-with-an-entry-without-effect': machine(Val_COP='5'),
    'declared-below-the-cap': DECLARED,
    'declared-exactly-at-the-cap': {**DECLARED, 'Val_COP': '4.625'},
    'declared-above-the-cap': {**DECLARED, 'Val_COP': '5.5'},
    'all-cells-entered': FULL,
    'only-a-certified-pivot': changed(PIVOT, 'COR_2', '45', 'certified'),
    'only-a-justified-pivot': changed(PIVOT, 'COR_2', '45', 'justified'),
    'two-rows-and-two-columns': SOME,
    'three-rows-and-one-column': machine(invented, 3, 1),
    'one-row-and-three-columns': machine(invented, 1, 3),
    'rows-in-another-order': machine(invented, 2, 3, ['65', '45', '35', '55']),
    'declared-values-beside-tested-ones': {**SOME, 'Statut_val_pivot': 'declared', 'Val_COP': '6', 'Val_Pabs': '3'},
    'refused-row-missing': {name: value[:-1] if isinstance(value, list) else value for name, value in PIVOT.items()},
    'refused-row-twice': {**PIVOT, 'theta_aval': ['35', '45', '55', '55']},
    'refused-no-rows-entered': {**PIVOT, 'M_aval': '0'},
    'refused-half-a-row': {**PIVOT, 'M_aval': '1.5'},
    'refused-five-rows': {**FULL, 'M_aval': '5'},
    'refused-no-columns-entered': {**PIVOT, 'M_amont': '0'},
    'refused-half-a-column': {**PIVOT, 'M_amont': '1.5'},
    'refused-four-columns': {**FULL, 'M_amont': '4'},
    'refused-negative-cop': machine(Val_COP='-1'),
    'refused-negative-power': {**PIVOT, 'Val_Pabs': '-1'},
    'refused-no-declared-cop': {**DECLARED, 'Val_COP': '0'},
    'refused-no-power': {**DECLARED, 'Val_Pabs': '0'},
    **{f'refused-a-needed-{what}-is-missing-in-column-{j}': changed(FULL, f'{name}_{j}', '55', empty)
       for what, name, empty in (('cop', 'Performance', '0'), ('power', 'Pabs', '0'), ('status', 'COR', 'none')) for j in (1, 2, 3)},
    **{f'refused-a-{what}-outside-in-column-{j}': changed(PIVOT, f'{name}_{j}', '65', full)
       for what, name, full in (('cop', 'Performance', '3'), ('power', 'Pabs', '5'), ('status', 'COR', 'certified')) for j in (1, 2, 3)},
}
