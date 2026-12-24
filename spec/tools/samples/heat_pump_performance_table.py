from samples import pick

# The rows of each printed table, and the order in which rows and columns are entered (the pivot first).
TO_WATER = ('heating-solar-loop', 'heating-water', 'heating-ground-water-to-water', 'heating-brine-to-water', 'heating-soil-to-water')
TO_AIR = ('heating-air', 'heating-ground-water-to-air', 'heating-loop-to-air')
TAPS = ('dhw-outdoor', 'dhw-extract', 'dhw-ambient', 'dhw-ground-water', 'dhw-soil', 'dhw-brine', 'store-water')
ROWS = {
    **{system: ['23.5', '32.5', '42.5', '51', '60'] for system in TO_WATER}, **{system: ['5', '10', '15', '20', '25'] for system in TO_AIR},
    **{system: ['5', '15', '25', '35', '45', '55', '65'] for system in TAPS}, 'heating-soil-to-soil': ['35'],
    'heating-extract-to-air': ['-15', '-7', '2', '7', '20'], 'store-co2': ['2', '10', '15', '20', '26', '50'],
}
FIRST_ROWS = {
    **{system: ['32.5', '42.5', '51', '23.5', '60'] for system in TO_WATER}, **{system: ['20', '15', '25', '10', '5'] for system in TO_AIR},
    **{system: ['45', '35', '25', '55', '15', '65', '5'] for system in TAPS}, 'heating-soil-to-soil': ['35'],
    'heating-extract-to-air': ['7', '-7', '2', '20', '-15'], 'store-co2': ['15', '10', '20', '2', '26', '50'],
}
FIRST_COLUMNS = {
    'heating-water': [4, 2, 3, 5, 1], 'heating-air': [4, 2, 3, 5, 1], 'dhw-outdoor': [3, 2, 4, 1, 5],
    'dhw-extract': [4, 3, 5, 2, 6, 1], 'dhw-ambient': [3, 4, 2, 5, 6, 1],
    **{system: [2, 1, 3, 4] for system in ('heating-ground-water-to-water', 'heating-ground-water-to-air', 'dhw-ground-water')},
    **{system: [2, 3, 4, 1, 5] for system in ('heating-brine-to-water', 'dhw-brine')}, 'heating-loop-to-air': [3, 2, 4, 1, 5], 'heating-solar-loop': [3, 4, 2, 5, 1],
    **{system: [3, 2, 1, 4] for system in ('heating-soil-to-water', 'heating-soil-to-soil', 'dhw-soil')},
    'heating-extract-to-air': [4, 3, 5, 2, 1], 'store-co2': [3, 4, 1, 2, 5], 'store-water': [2, 3, 4, 5, 6, 1],
}


def machine(system, value=None, rows=0, columns=0, order=None, **changes):
    """One machine. value(row, column) gives COP, status and power of an entered cell; the first rows and columns are entered."""
    order = order or ROWS[system]
    given = {'Sys_Thermo': system, 'Statut_donnees': 'measured' if value else 'none', 'Statut_val_pivot': 'default', 'Val_COP': '0',
             'Val_Pabs': '0' if value else '2', 'M_aval': str(rows or 1), 'M_amont': str(columns or 1), 'theta_aval': order}
    for j in range(1, 7):
        cells = [value(row, j) if value and row in FIRST_ROWS[system][:rows] and j in FIRST_COLUMNS[system][:columns] else ('0', 'none', '0')
                 for row in order]
        for name, part in zip(('Performance', 'COR', 'Pabs'), zip(*cells)):
            given[f'{name}_{j}'] = list(part)
    return {**given, **changes}


def draw(rng):
    system = rng.choice(list(ROWS))
    large = rng.choice([1, 40])  # so that a good part of the heating machines is above 100 kW
    if rng.random() < 0.3:
        return machine(system, Statut_val_pivot=rng.choice(['declared', 'default']), Val_COP=pick(rng, 1.5, 6), Val_Pabs=pick(rng, 0.4 * large, 4 * large))

    def cell(row, column):
        return pick(rng, 1.2, 6), rng.choice(['certified', 'justified']), pick(rng, 0.4 * large, 4 * large)
    order = list(ROWS[system])
    if rng.random() < 0.2:
        rng.shuffle(order)
    return machine(system, cell, rng.randint(1, len(order)), rng.randint(1, len(FIRST_COLUMNS[system])), order)


def invented(row, column):
    """Invented values, all different, so that a cell in the wrong place shows. Not those of a product."""
    i = [r for rows in ROWS.values() for r in rows].index(row) % 5
    return str(round(4.6 - 0.4 * i + 0.3 * column, 1)), 'justified' if (i + column) % 3 == 0 else 'certified', str(round(1.5 + 0.1 * i + 0.05 * column, 2))


def changed(given, name, row, value):
    """The same machine with another value in one cell."""
    column = list(given[name])
    column[given['theta_aval'].index(row)] = value
    return {**given, name: column}


HEATING = machine('heating-water', invented, 3, 3)
FULL = machine('dhw-extract', invented, 7, 6)
PIVOT_ONLY = machine('heating-water', invented, 1, 1)
DECLARED = machine('heating-water', Statut_val_pivot='declared', Val_COP='4')


def heating_power(cop, power):
    """A certified pivot alone, whose COP times power is the heat in kW."""
    return machine('heating-water', lambda row, column: (cop, 'certified', power), 1, 1)


NAMED = {
    **{f'default-{system}': machine(system) for system in ROWS},
    **{f'all-cells-entered-{system}': machine(system, invented, len(ROWS[system]), len(FIRST_COLUMNS[system])) for system in ROWS},
    **{f'some-cells-entered-{system}': machine(system, invented, min(2, len(ROWS[system])), 2) for system in ROWS},
    'heating-three-rows-and-three-columns': HEATING,
    'heating-only-the-pivot': PIVOT_ONLY,
    'heating-only-a-justified-pivot': changed(PIVOT_ONLY, 'COR_4', '32.5', 'justified'),
    'heating-row-51-starts-from-an-entered-row': machine('heating-water', invented, 2, 1),
    'heating-row-60-starts-from-an-entered-row': machine('heating-water', invented, 4, 1),
    'heating-minus-15-starts-from-an-entered-column': machine('heating-water', invented, 1, 4),
    'extract-to-fresh-air-three-rows-and-four-columns': machine('heating-extract-to-air', invented, 3, 4),
    'extract-to-fresh-air-only-the-pivot': machine('heating-extract-to-air', invented, 1, 1),
    'extract-to-fresh-air-declared-exactly-at-the-cap': machine('heating-extract-to-air', Statut_val_pivot='declared', Val_COP='3.125'),
    'extract-to-fresh-air-declared-above-the-cap': machine('heating-extract-to-air', Statut_val_pivot='declared', Val_COP='4'),
    'extract-to-fresh-air-above-100-kW': machine('heating-extract-to-air', Val_Pabs='60'),
    'refused-extract-to-fresh-air-with-a-sixth-column': {**machine('heating-extract-to-air', invented, 5, 5), 'M_amont': '6'},
    'heating-to-air-three-columns': machine('heating-air', invented, 1, 3),
    'extract-air-five-columns': machine('dhw-extract', invented, 1, 5),
    'heating-rows-in-another-order': machine('heating-water', invented, 3, 3, ['60', '32.5', '23.5', '51', '42.5']),
    'declared-below-the-cap': DECLARED,
    'declared-exactly-at-the-cap': {**DECLARED, 'Val_COP': '4.375'},
    'declared-above-the-cap': {**DECLARED, 'Val_COP': '5'},
    'declared-above-the-cap-hot-water': machine('dhw-outdoor', Statut_val_pivot='declared', Val_COP='4'),
    'declared-worse-than-the-default': {**DECLARED, 'Val_COP': '2.5'},
    'heating-just-below-100-kW': heating_power('4', '24.9'),
    'heating-exactly-100-kW': heating_power('4', '25'),
    'heating-just-above-100-kW': heating_power('4', '25.1'),
    'heating-to-air-above-100-kW': machine('heating-air', Val_Pabs='40'),
    'heating-justified-below-100-kW-only-after-correction': changed(heating_power('4', '26'), 'COR_4', '32.5', 'justified'),
    'heating-above-100-kW-with-an-entered-column': machine('heating-water', lambda row, column: ('3.9', 'certified', '40'), 1, 2),
    'hot-water-above-100-kW': machine('dhw-outdoor', Val_Pabs='60'),
    'store-co2-four-rows-and-three-columns': machine('store-co2', invented, 4, 3),
    'store-co2-declared-exactly-at-the-cap': machine('store-co2', Statut_val_pivot='declared', Val_COP='2.75'),
    'store-co2-declared-above-the-cap': machine('store-co2', Statut_val_pivot='declared', Val_COP='3.4'),
    'store-water-three-rows-and-five-columns': machine('store-water', invented, 3, 5),
    'store-water-declared-above-the-cap': machine('store-water', Statut_val_pivot='declared', Val_COP='5'),
    'refused-store-co2-with-a-sixth-column': {**machine('store-co2', invented, 6, 5), 'M_amont': '6'},
    'brine-three-columns': machine('heating-brine-to-water', invented, 1, 3),
    'brine-hot-water-three-columns': machine('dhw-brine', invented, 1, 3),
    'loop-three-columns': machine('heating-loop-to-air', invented, 1, 3),
    'soil-three-rows': machine('heating-soil-to-water', invented, 3, 1),
    'ground-water-to-air-three-rows': machine('heating-ground-water-to-air', invented, 3, 1),
    'ground-water-above-100-kW': machine('heating-ground-water-to-water', Val_Pabs='40'),
    'ground-water-only-the-pivot': machine('heating-ground-water-to-water', invented, 1, 1),
    'ground-water-declared-exactly-at-the-cap': machine('heating-ground-water-to-water', Statut_val_pivot='declared', Val_COP='5.875'),
    'ground-water-declared-above-the-cap': machine('heating-ground-water-to-water', Statut_val_pivot='declared', Val_COP='6'),
    'refused-soil-to-soil-with-a-second-row': {**machine('heating-soil-to-soil', invented, 1, 4), 'M_aval': '2'},
    'refused-soil-with-a-fifth-column-counted': {**machine('heating-soil-to-water', invented, 5, 4), 'M_amont': '5'},
    'refused-soil-with-a-cop-in-a-fifth-column': changed(machine('heating-soil-to-water', invented, 5, 4), 'Performance_5', '32.5', '4'),
    'refused-soil-to-soil-at-another-temperature': {**machine('heating-soil-to-soil', invented, 1, 4), 'theta_aval': ['32.5']},
    'refused-a-row-is-missing': {name: value[:-1] if isinstance(value, list) else value for name, value in PIVOT_ONLY.items()},
    'refused-a-row-twice': {**PIVOT_ONLY, 'theta_aval': ['23.5', '32.5', '42.5', '51', '51']},
    'refused-a-row-of-another-table': {**PIVOT_ONLY, 'theta_aval': ['23.5', '32.5', '42.5', '55', '60']},
    'refused-no-pivot': changed(changed(changed(PIVOT_ONLY, 'Performance_4', '32.5', '0'), 'COR_4', '32.5', 'none'), 'Pabs_4', '32.5', '0'),
    'refused-a-needed-cop-is-0': changed(HEATING, 'Performance_3', '51', '0'),
    'refused-a-needed-power-is-0': changed(HEATING, 'Pabs_3', '51', '0'),
    'refused-a-needed-status-is-missing': changed(HEATING, 'COR_2', '42.5', 'none'),
    **{f'refused-a-needed-{what}-is-0-in-column-{j}': changed(FULL, f'{name}_{j}', '45', '0')
       for what, name in (('cop', 'Performance'), ('power', 'Pabs')) for j in range(1, 7)},
    'refused-a-cop-outside': changed(HEATING, 'Performance_5', '32.5', '4'),
    'refused-a-power-outside': changed(HEATING, 'Pabs_1', '32.5', '1'),
    'refused-a-status-outside': changed(HEATING, 'COR_4', '60', 'certified'),
    'refused-a-cop-in-a-sixth-column': changed(machine('dhw-outdoor', invented, 7, 5), 'Performance_6', '45', '4'),
    'refused-measured-cells-without-measured-data': {**PIVOT_ONLY, 'Statut_donnees': 'none', 'Val_Pabs': '2'},
    'refused-no-rows-entered': {**PIVOT_ONLY, 'M_aval': '0'},
    'refused-no-columns-entered': {**PIVOT_ONLY, 'M_amont': '0'},
    'refused-half-a-row': {**PIVOT_ONLY, 'M_aval': '1.5'},
    'refused-half-a-column': {**PIVOT_ONLY, 'M_amont': '1.5'},
    'refused-too-many-rows': {**machine('heating-water', invented, 5, 5), 'M_aval': '6'},
    'refused-too-many-columns': {**machine('heating-water', invented, 5, 5), 'M_amont': '6'},
    'refused-no-power-at-the-pivot': {**DECLARED, 'Val_Pabs': '0'},
    'refused-declared-cop-of-0': {**DECLARED, 'Val_COP': '0'},
    'refused-negative-cop': {**machine('heating-water'), 'Val_COP': '-1'},
    'refused-negative-power': {**PIVOT_ONLY, 'Val_Pabs': '-1'},
}
