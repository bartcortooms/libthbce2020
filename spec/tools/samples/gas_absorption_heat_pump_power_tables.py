from samples import pick
from samples.gas_absorption_heat_pump_gue_table import COOL, HOT, TABLES, changed, largest


def machine(name, value=None, rows=0, columns=0, order=None, **changes):
    """One machine. value(row, column) gives gas, electricity and status of an entered cell; the first rows and columns in the printed order are entered."""
    lines, row_rank, column_rank = TABLES[name]
    order = order or lines
    given = {'machine': name, 'Statut_donnees': 'measured' if value else 'none', 'Statut_Paux_pivot': 'default', 'Val_Pabs': '0' if value else '24000',
             'Val_Paux': '0', 'M_aval': str(rows or 1), 'M_amont': str(columns or 1), 'theta_aval': order}
    for j in range(1, 6):
        entered = value and j <= len(column_rank) and column_rank[j - 1] <= columns
        cells = [value(row, j) if entered and row_rank[lines.index(row)] <= rows else ('0', '0', 'none') for row in order]
        for i, part in enumerate(('Pabs', 'Paux', 'COR')):
            given[f'{part}_{j}'] = [cell[i] for cell in cells]
    return {**given, **changes}


def draw(rng):
    name = rng.choice(list(TABLES))
    lines, _, columns = TABLES[name]
    order = list(lines)
    if rng.random() < 0.2:
        rng.shuffle(order)
    if rng.random() < 0.35:
        return machine(name, order=order, Statut_Paux_pivot=rng.choice(['declared', 'default']), Val_Pabs=pick(rng, 5000, 60000, 0), Val_Paux=pick(rng, 50, 2500, 0))

    def cell(row, column):
        return pick(rng, 15000, 40000, 0), pick(rng, 200, 1500, 0), rng.choice(['certified', 'justified'])
    given = machine(name, cell, rng.randint(1, len(lines)), rng.randint(1, len(columns)), order)
    if rng.random() < 0.8:
        return given
    return {**without_electricity(given), 'Statut_Paux_pivot': rng.choice(['declared', 'default']), 'Val_Paux': pick(rng, 50, 2500, 0)}


def invented(row, column):
    """Invented values, all different, so that a cell in the wrong place shows. Not those of a product."""
    i = (COOL if row in COOL else HOT).index(row)
    return str(25000 + 310 * i - 1070 * column), str(700 + 13 * i - 41 * column), 'justified' if (i + column) % 3 == 0 else 'certified'


FULL = machine('heating-air-water-hot', invented, 5, 5)
PIVOT_ONLY = machine('heating-air-water', invented, 1, 1)


def without_electricity(given):
    return {**given, **{f'Paux_{j}': ['0'] * len(given['theta_aval']) for j in range(1, 6)}}


def declared(name, gas, electricity):
    return machine(name, Statut_Paux_pivot='declared', Val_Pabs=gas, Val_Paux=electricity)


NAMED = {
    **{f'default-share-{name}': machine(name) for name in TABLES},
    **{f'default-floor-{name}': machine(name, Val_Pabs='6000') for name in TABLES},
    **{f'declared-share-of-the-gas-{name}': declared(name, '24000', '100') for name in TABLES},
    'declared-electricity': declared('heating-air-water', '24000', '900'),
    'declared-less-than-the-default': declared('heating-air-water', '10000', '350'),
    'declared-electricity-of-0': declared('heating-brine-water', '24000', '0'),
    **{f'only-the-pivot-{name}': machine(name, invented, 1, 1) for name in TABLES},
    **{f'two-rows-two-columns-{name}': machine(name, invented, 2, 2) for name in TABLES},
    **{f'three-rows-one-column-{name}': machine(name, invented, 3, 1) for name in TABLES},
    **{f'one-row-three-columns-{name}': machine(name, invented, 1, 3) for name in TABLES},
    **{f'all-rows-but-one-column-{name}': machine(name, invented, largest(name)[0], largest(name)[1] - 1) for name in TABLES},
    **{f'all-cells-entered-{name}': machine(name, invented, *largest(name)) for name in TABLES},
    **{f'electricity-not-measured-{name}': without_electricity(machine(name, invented, 2, 2)) for name in TABLES},
    'electricity-not-measured-but-declared': {**without_electricity(machine('heating-air-water', invented, 3, 1)), 'Statut_Paux_pivot': 'declared', 'Val_Paux': '1300'},
    'rows-in-another-order': machine('cooling-air', invented, 3, 3, ['26', '9.5', '4', '20.5', '15']),
    'refused-a-row-is-missing': {name: value[:-1] if isinstance(value, list) else value for name, value in PIVOT_ONLY.items()},
    'refused-a-row-twice': {**PIVOT_ONLY, 'theta_aval': ['30', '35', '45', '45']},
    'refused-a-row-of-another-table': {**PIVOT_ONLY, 'theta_aval': ['30', '35', '45', '60']},
    'refused-no-gas-at-the-pivot': changed(PIVOT_ONLY, 'Pabs_4', '45', '0'),
    **{f'refused-a-needed-{what}-is-0-in-column-{j}': changed(FULL, f'{part}_{j}', '35', '0') for what, part in (('gas', 'Pabs'), ('electricity', 'Paux')) for j in range(1, 6)},
    **{f'refused-a-needed-status-is-missing-in-column-{j}': changed(FULL, f'COR_{j}', '50', 'none') for j in range(1, 6)},
    **{f'refused-gas-outside-in-column-{j}': changed(PIVOT_ONLY, f'Pabs_{j}', '50', '20000') for j in range(1, 6)},
    **{f'refused-electricity-outside-in-column-{j}': changed(PIVOT_ONLY, f'Paux_{j}', '50', '400') for j in range(1, 6)},
    'refused-a-status-outside': changed(PIVOT_ONLY, 'COR_1', '30', 'certified'),
    'refused-measured-cells-without-measured-data': {**PIVOT_ONLY, 'Statut_donnees': 'none', 'Val_Pabs': '20000'},
    'refused-no-rows-entered': {**PIVOT_ONLY, 'M_aval': '0'},
    'refused-no-columns-entered': {**PIVOT_ONLY, 'M_amont': '0'},
    'refused-half-a-row': {**PIVOT_ONLY, 'M_aval': '1.5'},
    'refused-half-a-column': {**PIVOT_ONLY, 'M_amont': '1.5'},
    'refused-too-many-rows': {**machine('heating-air-water', invented, 4, 5), 'M_aval': '5'},
    'refused-too-many-columns': {**machine('heating-water-water', invented, 5, 4), 'M_amont': '5'},
    'refused-no-gas': machine('heating-air-water', Val_Pabs='0'),
    'refused-negative-gas': {**PIVOT_ONLY, 'Val_Pabs': '-1'},
    'refused-negative-electricity': {**PIVOT_ONLY, 'Val_Paux': '-1'},
    'refused-negative-electricity-in-a-cell': changed({**PIVOT_ONLY, **{f'Paux_{j}': ['0'] * len(PIVOT_ONLY['theta_aval']) for j in range(1, 6)}}, 'Paux_4', '45', '-1'),
}
