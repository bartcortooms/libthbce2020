from samples import pick
from samples.gas_absorption_heat_pump_at_full_load import SAME, middle, somewhere, without
from samples.gas_engine_heat_pump_gue_table import TABLES

COLUMNS = {name: ['-15', '-7', '2', '7', '20'] if name.startswith('heating') else ['5', '15', '25', '35', '45'] for name in TABLES}


def uneven(i, j):
    """Invented values, all different and not on a plane, so that a wrong cell shows. Not those of a product."""
    return (str(round(1.4 - 0.07 * i + 0.09 * j + 0.01 * i * j, 2)), str(24000 - 310 * i + 270 * j + 40 * i * j), str(900 - 21 * i + 17 * j + 5 * i * j),
            str(round(0.05 + 0.011 * i + 0.017 * j + 0.002 * i * j, 3)))


def machine(name, source, water, cell=uneven, order=None):
    """One machine in one hour. cell(row, column) gives GUE, gas, electricity and the part for hot water, with row and column as numbers from 1."""
    rows = TABLES[name][0]
    order = order or rows
    given = {'machine': name, 'theta_amont': source, 'theta_aval': water, 'ligne_aval': order}
    for j in range(1, 6):
        cells = [cell(rows.index(row) + 1, j) for row in order]
        for i, part in enumerate(('GUE', 'Pabs', 'Paux', 'eta')):
            given[f'{part}_util_{j}'] = [one[i] for one in cells]
    return given


def draw(rng):
    name = rng.choice(list(TABLES))
    order = list(TABLES[name][0])
    if rng.random() < 0.2:
        rng.shuffle(order)
    return machine(name, somewhere(rng, COLUMNS[name]), somewhere(rng, sorted(order, key=float)),
                   lambda i, j: (pick(rng, 0.4, 1.9, 2), pick(rng, 5000, 80000, 0), pick(rng, 50, 3000, 0), rng.choice(['0', pick(rng, 0, 0.6, 2), pick(rng, 0, 0.6, 2)])), order)


HEATING = machine('heating-air-water', '4', '37')

NAMED = {
    'heating-on-a-mild-day': HEATING,
    'heating-in-frost': machine('heating-air-water', '-11', '48'),
    **{f'in-interval-{k}-{name}': machine(name, middle(COLUMNS[name], k), middle(TABLES[name][0], k)) for name in TABLES for k in range(1, 5)},
    **{f'outside-cold-{name}': machine(name, '-20', '2') for name in TABLES},
    **{f'outside-warm-{name}': machine(name, '50', '70') for name in TABLES},
    **{f'air-of-{t}-{name}': machine(name, t, '24') for name in ('heating-air-water', 'heating-air-air') for t in ('3', '5', '6')},
    'exactly-in-the-first-cell': machine('heating-air-water', '-15', '23.5'),
    'exactly-in-the-last-cell': machine('heating-air-water', '20', '60'),
    'exactly-in-the-pivot': machine('cooling-air-air', '35', '27'),
    'air-of-minus-3': machine('heating-air-water', '-3', '32.5'),
    'no-hot-water': machine('heating-air-air', '9', '20', lambda i, j: (*uneven(i, j)[:3], '0')),
    'rows-in-another-order': machine('cooling-air-water', '31', '12', uneven, ['26', '9.5', '4', '20.5', '15']),
    'refused-a-row-is-missing': {name: value[:-1] if isinstance(value, list) else value for name, value in HEATING.items()},
    'refused-a-row-twice': {**HEATING, 'ligne_aval': ['23.5', '32.5', '42.5', '51', '51']},
    'refused-a-row-of-another-table': {**HEATING, 'ligne_aval': ['23.5', '32.5', '42.5', '51', '37']},
    **{f'refused-an-empty-cell-{part}-{j}': without(HEATING, part, j) for part in ('GUE', 'Pabs', 'Paux') for j in range(1, 6)},
    **{f'refused-negative-hot-water-{j}': {**HEATING, f'eta_util_{j}': ['0.1', '-0.1', '0.1', '0.1', '0.1']} for j in range(1, 6)},
}

AT_THE_LIMIT = {
    **{f"j2{s}: theta_amont < {t}[machine, '1'] -> theta_amont <= {t}[machine, '1']": SAME for s, t in (('', 'Val_theta_amont'), ('_ecs', 'Val_theta_amont_ecs'))},
    **{f"j2{s}: theta_amont <= {t}[machine, '{j}'] -> theta_amont < {t}[machine, '{j}']": SAME for s, t in (('', 'Val_theta_amont'), ('_ecs', 'Val_theta_amont_ecs')) for j in (2, 3, 4)},
    **{f"j1{s}: theta_amont > {t}[machine, '5'] -> theta_amont >= {t}[machine, '5']": SAME for s, t in (('', 'Val_theta_amont'), ('_ecs', 'Val_theta_amont_ecs'))},
    'theta_i1: theta_aval < theta_av_1 -> theta_aval <= theta_av_1': SAME,
    'theta_i1: theta_aval > theta_av_N -> theta_aval >= theta_av_N': SAME,
    'theta_i1: Val_l < theta_aval -> Val_l <= theta_aval': SAME,
    'theta_i2: theta_aval < theta_av_1 -> theta_aval <= theta_av_1': SAME,
    'theta_i2: theta_aval > theta_av_N -> theta_aval >= theta_av_N': SAME,
    'theta_i2: Val_l > theta_av_1 -> Val_l >= theta_av_1': SAME,
}
