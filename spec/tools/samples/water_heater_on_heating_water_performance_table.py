from samples import pick

ROWS = ['5', '15', '25', '35', '45', '55', '65']


def case(status, cop, power, rows=None):
    return {'theta_aval': rows or ROWS, 'Statut_val_pivot': status, 'Val_COP': str(cop), 'Val_Pabs': str(power)}


def draw(rng):
    rows = ROWS[:]
    if rng.random() < 0.3:
        rng.shuffle(rows)
    status = rng.choice(['certified', 'justified', 'declared', 'declared', 'default'])
    return case(status, '0' if status == 'default' else pick(rng, 2, 6, 2), pick(rng, 0.2, 1.5, 2), rows)


# Cases chosen for a reason. The name says which. The numbers are invented and not those of a product.
NAMED = {
    'certified': case('certified', '4.2', '0.5'),
    'justified': case('justified', '4.2', '0.5'),
    'declared-below-the-cap': case('declared', '4', '0.5'),
    'declared-exactly-at-the-cap': case('declared', '4.625', '0.5'),
    'declared-above-the-cap': case('declared', '5.5', '0.5'),
    'default': case('default', '0', '0.5'),
    'default-with-an-entry-without-effect': case('default', '5', '0.5'),
    'rows-in-another-order': case('certified', '3.6', '0.8', ['45', '65', '5', '35', '55', '15', '25']),
    'refused-row-missing': case('certified', '4.2', '0.5', ROWS[:6]),
    'refused-row-twice': case('certified', '4.2', '0.5', ROWS[:6] + ['5']),
    'refused-no-cop': case('certified', '0', '0.5'),
    'refused-negative-cop': case('default', '-1', '0.5'),
    'refused-no-power': case('certified', '4.2', '0'),
}
