from samples import pick
from samples.gas_engine_heat_pump_gue_table import TABLES


def machine(name, value=None, rows=0, columns=0, order=None, electricity=True, **changes):
    """One machine. value(row, column) gives gas, electricity and status of an entered cell. Without `electricity` only the gas is measured."""
    lines, row_rank, column_rank = TABLES[name]
    order = order or lines
    given = {'machine': name, 'Statut_donnees': 'measured' if value else 'none', 'Statut_Paux': 'measured' if value and electricity else 'default',
             'Statut_ECS': 'none', 'Val_Pabs': '0' if value else '20000', 'Val_Paux': '0', 'Val_eta': '0',
             'M_aval': str(rows or 1), 'M_amont': str(columns or 1), 'theta_aval': order}
    for j in range(1, 6):
        entered = value and column_rank[j - 1] <= columns
        cells = [value(row, j) if entered and row_rank[lines.index(row)] <= rows else ('0', '0', 'none') for row in order]
        given[f'Pabs_{j}'], given[f'Paux_{j}'], given[f'COR_{j}'] = ([cell[i] for cell in cells] for i in (0, 1, 2))
        if not electricity:
            given[f'Paux_{j}'] = ['0'] * len(order)
    return {**given, **changes}


def draw(rng):
    name = rng.choice(list(TABLES))
    lines = TABLES[name][0]
    order = list(lines)
    if rng.random() < 0.2:
        rng.shuffle(order)
    known = {'Statut_ECS': rng.choice(['none', 'default', 'declared', 'justified', 'certified']), 'Val_eta': pick(rng, 0, 0.6, 2)}
    if rng.random() < 0.4:
        return machine(name, order=order, **known, Val_Pabs=pick(rng, 5000, 80000, 0), Statut_Paux=rng.choice(['declared', 'default']), Val_Paux=pick(rng, 50, 3000, 0))

    def cell(row, column):
        return pick(rng, 5000, 80000, 0), pick(rng, 50, 3000, 0), rng.choice(['certified', 'justified'])
    electricity = rng.random() < 0.7
    more = {} if electricity else {'Statut_Paux': rng.choice(['declared', 'default']), 'Val_Paux': pick(rng, 50, 3000, 0)}
    return machine(name, cell, rng.randint(1, len(lines)), rng.randint(1, 5), order, electricity, **known, **more)


def invented(row, column):
    """Invented values, all different, so that a cell in the wrong place shows. Not those of a product."""
    i = next(lines.index(row) for lines, _, _ in TABLES.values() if row in lines)
    return str(21000 + 310 * i - 270 * column), str(900 + 21 * i + 17 * column), 'justified' if (i + column) % 3 == 0 else 'certified'


def changed(given, name, row, value):
    column = list(given[name])
    column[given['theta_aval'].index(row)] = value
    return {**given, name: column}


FULL = machine('heating-air-water', invented, 5, 5, Statut_ECS='certified', Val_eta='0.13')
PIVOT_ONLY = machine('heating-air-water', invented, 1, 1)
HOUSE = machine('heating-air-water')
HOTEL = machine('cooling-air-water')

NAMED = {
    **{f'default-{name}': machine(name, Statut_ECS='default') for name in TABLES},
    **{f'declared-electricity-{name}': machine(name, Statut_Paux='declared', Val_Paux='900') for name in TABLES},
    **{f'small-declared-electricity-{name}': machine(name, Statut_Paux='declared', Val_Paux='400') for name in TABLES},
    **{f'hot-water-{status}-{name}': machine(name, Statut_ECS=status, Val_eta=value) for name, value in (('heating-air-water', '0.11'), ('cooling-air-water', '0.4'))
       for status in ('declared', 'justified', 'certified')},
    'hot-water-declared-above-the-cap': {**HOUSE, 'Statut_ECS': 'declared', 'Val_eta': '0.14'},
    'hot-water-declared-exactly-at-the-cap': {**HOUSE, 'Statut_ECS': 'declared', 'Val_eta': '0.125'},
    'hot-water-declared-above-the-cap-cooling': {**HOTEL, 'Statut_ECS': 'declared', 'Val_eta': '0.5'},
    'hot-water-certified-above-the-usual': {**HOUSE, 'Statut_ECS': 'certified', 'Val_eta': '0.3'},
    'hot-water-certified-all-the-gas': {**HOUSE, 'Statut_ECS': 'certified', 'Val_eta': '1'},
    'hot-water-value-without-hot-water': {**HOUSE, 'Val_eta': '0.1'},
    'electricity-exactly-at-the-limit': {**HOUSE, 'Statut_Paux': 'declared', 'Val_Paux': '500'},
    **{f'{rows}-rows-{columns}-columns-{name}': machine(name, invented, rows, columns, Statut_ECS='certified', Val_eta='0.12') for name in TABLES
       for rows, columns in ((1, 1), (2, 2), (3, 1), (1, 3), (4, 4), (len(TABLES[name][0]), 5))},
    **{f'gas-measured-and-electricity-not-{name}': machine(name, invented, 3, 2, electricity=False) for name in TABLES},
    'gas-measured-and-electricity-declared': machine('heating-air-water', invented, 4, 2, electricity=False, Statut_Paux='declared', Val_Paux='700'),
    'rows-in-another-order': machine('cooling-air-water', invented, 3, 3, ['26', '9.5', '4', '20.5', '15']),
    'refused-a-row-is-missing': {name: value[:-1] if isinstance(value, list) else value for name, value in PIVOT_ONLY.items()},
    'refused-a-row-twice': {**PIVOT_ONLY, 'theta_aval': ['23.5', '32.5', '42.5', '51', '51']},
    **{f'refused-a-needed-gas-is-0-in-column-{j}': changed(FULL, f'Pabs_{j}', '51', '0') for j in range(1, 6)},
    **{f'refused-a-needed-power-is-0-in-column-{j}': changed(FULL, f'Paux_{j}', '51', '0') for j in range(1, 6)},
    **{f'refused-a-needed-status-is-missing-in-column-{j}': changed(FULL, f'COR_{j}', '60', 'none') for j in range(1, 6)},
    **{f'refused-gas-outside-in-column-{j}': changed(PIVOT_ONLY, f'Pabs_{j}', '51', '9000') for j in range(1, 6)},
    **{f'refused-electricity-outside-in-column-{j}': changed(PIVOT_ONLY, f'Paux_{j}', '51', '300') for j in range(1, 6)},
    **{f'refused-a-status-outside-in-column-{j}': changed(PIVOT_ONLY, f'COR_{j}', '51', 'certified') for j in range(1, 6)},
    'refused-electricity-measured-alone': {**HOUSE, 'Statut_Paux': 'measured'},
    'refused-electricity-with-another-status': {**PIVOT_ONLY, 'Statut_Paux': 'default'},
    'refused-no-gas': {**HOUSE, 'Val_Pabs': '0'},
    'refused-negative-gas': {**PIVOT_ONLY, 'Val_Pabs': '-1'},
    'refused-declared-electricity-of-0': {**HOUSE, 'Statut_Paux': 'declared'},
    'refused-negative-electricity': {**HOUSE, 'Val_Paux': '-1'},
    'refused-negative-hot-water': {**HOUSE, 'Val_eta': '-0.1'},
    'refused-more-hot-water-than-gas': {**HOUSE, 'Val_eta': '1.1'},
    'refused-more-hot-water-than-gas-after-the-correction': {**HOUSE, 'Statut_ECS': 'justified', 'Val_eta': '0.95'},
    'refused-no-rows-entered': {**PIVOT_ONLY, 'M_aval': '0'},
    'refused-no-columns-entered': {**PIVOT_ONLY, 'M_amont': '0'},
    'refused-half-a-row': {**PIVOT_ONLY, 'M_aval': '1.5'},
    'refused-half-a-column': {**PIVOT_ONLY, 'M_amont': '1.5'},
    'refused-too-many-rows': {**machine('cooling-air-air', invented, 4, 5), 'M_aval': '5'},
    'refused-too-many-columns': {**FULL, 'M_amont': '6'},
}
