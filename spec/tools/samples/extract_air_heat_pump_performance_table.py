from samples import pick

ROWS = {'heating': ['23.5', '32.5', '42.5', '51', '60'], 'hot-water': ['5', '15', '25', '35', '45', '55', '65']}
ORDER = {'heating': ['32.5', '42.5', '51', '23.5', '60'], 'hot-water': ['45', '35', '25', '55', '15', '65', '5']}
TABLES = ('air_extrait', 'melange')


def table(name, rows, known, status, cop='0', power='0'):
    """Input for one table. known: { temperature of the water: (COP, status, power) }."""
    return {f'Statut_{name}': status, f'Val_COP_{name}': cop, f'Val_Pabs_{name}': power,
            f'Performance_{name}': [known[r][0] if r in known else '0' for r in rows], f'COR_{name}': [known[r][1] if r in known else 'none' for r in rows],
            f'Pabs_{name}_saisi': [known[r][2] if r in known else '0' for r in rows]}


def draw(rng):
    usage = rng.choice(['heating', 'hot-water'])
    rows = ROWS[usage][:]
    if rng.random() < 0.3:
        rng.shuffle(rows)
    given = {'usage': usage, 'theta_aval': rows}
    for name in TABLES:
        status = rng.choice(['measured', 'measured', 'measured', 'declared', 'declared', 'default'])
        count = rng.randint(1, len(rows)) if status == 'measured' else 0
        known = {r: (pick(rng, 1.5, 4.5, 2), rng.choice(['certified', 'justified']), pick(rng, 0.3, 1.8, 2)) for r in ORDER[usage][:count]}
        cop, power = (pick(rng, 1.5, 4.5, 2), pick(rng, 0.3, 1.8, 2)) if status == 'declared' else ('0', '0')
        given |= table(name, rows, known, status, cop, power)
    return given


def case(usage, first, second, rows=None):
    rows = rows or ROWS[usage]
    return {'usage': usage, 'theta_aval': rows, **table(TABLES[0], rows, *first), **table(TABLES[1], rows, *second)}


# Invented numbers, not those of a product.
NONE = ({}, 'default')
DECLARED = ({}, 'declared', '3.5', '0.8')
PIVOT = ({'32.5': ('3', 'certified', '0.8')}, 'measured')
ALL = ({'32.5': ('3.4', 'certified', '0.8'), '42.5': ('2.9', 'justified', '0.75'), '51': ('2.2', 'certified', '0.7'), '23.5': ('4', 'justified', '0.88'), '60': ('1.9', 'certified', '0.6')}, 'measured')
THREE = ({k: ALL[0][k] for k in ('32.5', '42.5', '51')}, 'measured')
WATER = ({'45': ('2.8', 'justified', '0.7'), '35': ('3.1', 'certified', '0.8')}, 'measured')
HEATING = case('heating', NONE, NONE)

# Cases chosen for a reason. The name says which.
NAMED = {
    'heating-without-data': HEATING,
    'hot-water-without-data': case('hot-water', NONE, NONE),
    'declared-below-the-cap': case('heating', DECLARED, ({}, 'declared', '3', '1.2')),
    'declared-above-the-cap': case('heating', ({}, 'declared', '4.5', '0.8'), ({}, 'declared', '4', '1.2')),
    'declared-hot-water': case('hot-water', ({}, 'declared', '3', '0.7'), ({}, 'declared', '3.2', '0.55')),
    'only-the-pivot-measured': case('heating', PIVOT, NONE),
    'pivot-justified': case('heating', ({'32.5': ('3', 'justified', '0.8')}, 'measured'), PIVOT),
    'three-rows-measured': case('heating', THREE, PIVOT),
    'all-rows-measured': case('heating', ALL, THREE),
    'two-rows-for-hot-water': case('hot-water', WATER, NONE),
    'mixture-measured-and-extracted-air-not': case('hot-water', NONE, WATER),
    'mixture-justified-only-at-the-pivot': case('hot-water', NONE, ({'45': ('3', 'justified', '0.7')}, 'measured')),
    'rows-in-another-order': case('heating', THREE, DECLARED, ['60', '32.5', '23.5', '51', '42.5']),
    'measured-cop-above-the-largest-useful-value': case('heating', ({'32.5': ('4.2', 'certified', '0.8')}, 'measured'), NONE),
    'refused-row-missing': case('heating', NONE, NONE, ['23.5', '32.5', '42.5', '51']),
    'refused-row-twice': case('heating', NONE, NONE, ['23.5', '32.5', '42.5', '51', '51']),
    'refused-row-of-the-other-use': case('heating', NONE, NONE, ['23.5', '32.5', '42.5', '51', '55']),
    'refused-row-out-of-order': case('heating', ({'32.5': ('3', 'certified', '0.8'), '51': ('2', 'certified', '0.7')}, 'measured'), NONE),
    'refused-row-of-the-mixture-out-of-order': case('heating', NONE, ({'32.5': ('3', 'certified', '0.8'), '60': ('2', 'certified', '0.7')}, 'measured')),
    'refused-measured-without-the-pivot': case('heating', ({'42.5': ('3', 'certified', '0.8')}, 'measured'), NONE),
    'refused-measured-without-any-row': case('heating', ({}, 'measured'), NONE),
    'refused-mixture-measured-without-any-row': case('heating', NONE, ({}, 'measured')),
    'refused-row-entered-for-a-declared-machine': case('heating', (PIVOT[0], 'declared', '3', '0.8'), NONE),
    'refused-mixture-entered-for-a-default-machine': case('heating', NONE, (PIVOT[0], 'default')),
    'refused-declared-without-cop': case('heating', ({}, 'declared', '0', '0.8'), NONE),
    'refused-declared-without-power': case('heating', ({}, 'declared', '3', '0'), NONE),
    'refused-mixture-declared-without-cop': case('heating', NONE, ({}, 'declared', '0', '0.8')),
    'refused-mixture-declared-without-power': case('heating', NONE, ({}, 'declared', '3', '0')),
    'refused-negative-cop': {**HEATING, 'Val_COP_air_extrait': '-1'},
    'refused-negative-power': {**HEATING, 'Val_Pabs_air_extrait': '-1'},
    'refused-negative-cop-of-the-mixture': {**HEATING, 'Val_COP_melange': '-1'},
    'refused-negative-power-of-the-mixture': {**HEATING, 'Val_Pabs_melange': '-1'},
    'refused-measured-cop-without-power': case('heating', ({'32.5': ('3', 'certified', '0')}, 'measured'), NONE),
    'refused-measured-power-without-cop': case('heating', ({'32.5': ('0', 'certified', '0.8')}, 'measured'), NONE),
    'refused-mixture-cop-without-power': case('heating', NONE, ({'32.5': ('3', 'certified', '0')}, 'measured')),
    'refused-mixture-power-without-cop': case('heating', NONE, ({'32.5': ('0', 'certified', '0.8')}, 'measured')),
    'refused-cop-without-status': {**HEATING, 'Performance_air_extrait': ['3', '0', '0', '0', '0']},
    'refused-power-without-status': {**HEATING, 'Pabs_air_extrait_saisi': ['1', '0', '0', '0', '0']},
    'refused-cop-of-the-mixture-without-status': {**HEATING, 'Performance_melange': ['3', '0', '0', '0', '0']},
    'refused-power-of-the-mixture-without-status': {**HEATING, 'Pabs_melange_saisi': ['1', '0', '0', '0', '0']},
}
