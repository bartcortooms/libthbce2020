from samples import pick

AVAL = {'5': (1.8, 1.4), '15': (1.6, 1.3), '25': (1.4, 1.2), '35': (1.2, 1.1), '45': (1, 1), '55': (0.8, 0.9), '65': (0.6, 0.8)}
AMONT = [(0.5, 0.86), (0.8, 0.95), (1, 1), (1.25, 1.13), (1.5, 1.28)]


def table(cop, power, proof='certified', rows=AVAL, **changes):
    """The tables that grow from a pivot (COP, kW) with the default coefficients of Tables 178 and 179."""
    given = {'COR_pivot': proof}
    for j, (c, p) in enumerate(AMONT, 1):
        given[f'COP_util_{j}'] = [str(round(cop * a * c, 6)) for a, _ in rows.values()]
        given[f'Pabs_util_{j}'] = [str(round(power * b * p, 6)) for _, b in rows.values()]
    return {**given, **changes}


def draw(rng):
    given = {'COR_pivot': rng.choice(['certified', 'justified', 'not-measured'])}
    for j in range(1, 6):
        given[f'COP_util_{j}'] = [pick(rng, 1.2, 4) for _ in AVAL]
        given[f'Pabs_util_{j}'] = [pick(rng, 0.3, 2, 2) for _ in AVAL]
    return given


# Cases chosen for a reason. The name says which.
NAMED = {
    'printed-example': table(3, 0.8),
    'justified': table(2.7, 0.8, 'justified'),
    'default': table(2.16, 0.8, 'not-measured'),
    'weak-pivot-below-2.3': table(2.2, 1.1),
    'good-everywhere': table(8, 1.5),
    'bad-everywhere': table(0.8, 1.5),
    **{f'column-{j}-exactly-at-2.3': table(3, 0.8, **{f'COP_util_{j}': ['2.4', '2.31', '2.3', '2.29', '2.2', '2.1', '2']}) for j in range(1, 6)},
    **{f'column-{j}-of-a-justified-table-around-the-limit': table(2.7, 0.8, 'justified', **{f'COP_util_{j}': ['2.4', '2.31', '2.3', '2.29', '2.08', '2.06', '2']}) for j in range(1, 6)},
    'refused-six-rows': table(3, 0.8, rows={k: v for k, v in AVAL.items() if k != '65'}),
    **{f'refused-no-cop-in-column-{j}': table(3, 0.8, **{f'COP_util_{j}': ['2', '2', '2', '0', '2', '2', '2']}) for j in range(1, 6)},
    **{f'refused-no-power-in-column-{j}': table(3, 0.8, **{f'Pabs_util_{j}': ['1', '1', '1', '0', '1', '1', '1']}) for j in range(1, 6)},
}
