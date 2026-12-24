from samples import pick

ROWS = {'heating': ['23.5', '32.5', '42.5', '51', '60'], 'hot-water': ['5', '15', '25', '35', '45', '55', '65']}


def uneven(i, k):
    """Invented values, not on a line, so that a wrong row or table shows. Not those of a product."""
    return str(round(4.1 - 0.4 * i + 0.02 * i * i - 0.3 * k, 2)), str(round(1.05 - 0.07 * i + 0.003 * i * i + 0.4 * k, 3))


def hour(usage, matrice, air, water, order=None, cell=uneven):
    order = order or ROWS[usage]
    given = {'usage': usage, 'matrice': matrice, 'theta_amont': air, 'theta_aval': water, 'Val_theta_aval': order}
    for k, name in enumerate(('air_extrait', 'melange')):
        cells = [cell(ROWS[usage].index(r) if r in ROWS[usage] else 0, k) for r in order]
        given[f'COP_{name}'], given[f'Pabs_{name}'] = (list(part) for part in zip(*cells))
    return given


def draw(rng):
    usage, matrice = rng.choice(['heating', 'hot-water']), rng.choice(['mixed', 'extract'])
    order = ROWS[usage][:]
    if rng.random() < 0.3:
        rng.shuffle(order)
    air = rng.choice([pick(rng, -5, 35), pick(rng, 0, 25), str(rng.randrange(0, 31, 5))])
    water = rng.choice([pick(rng, float(ROWS[usage][0]) - 5, float(ROWS[usage][-1]) + 5), rng.choice(order)])
    return hour(usage, matrice, air, water, order, lambda i, k: (pick(rng, 1.2, 5, 2), pick(rng, 0.3, 1.8, 2)))


# Cases chosen for a reason. The name says which.
WINTER = hour('heating', 'mixed', '9', '36')
NAMED = {
    'mixture-in-winter': WINTER,
    'extracted-air-in-hard-frost': hour('heating', 'extract', '19', '40'),
    'the-pivot-of-the-mixture': hour('heating', 'mixed', '15', '32.5'),
    'the-pivot-of-extracted-air': hour('heating', 'extract', '20', '32.5'),
    'the-pivot-of-the-mixture-for-hot-water': hour('hot-water', 'mixed', '15', '45'),
    'the-pivot-of-extracted-air-for-hot-water': hour('hot-water', 'extract', '20', '45'),
    'hot-water-from-the-mixture': hour('hot-water', 'mixed', '7.5', '48'),
    'hot-water-in-summer': hour('hot-water', 'extract', '27', '52'),
    'extracted-air-warmer-than-the-table': hour('heating', 'extract', '28', '30'),
    'hot-water-air-warmer-than-the-table': hour('hot-water', 'extract', '33', '30'),
    'mixture-between-0-and-5': hour('heating', 'mixed', '2', '55'),
    'mixture-colder-than-the-table': hour('heating', 'mixed', '-2', '55'),
    'extracted-air-colder-than-the-table': hour('hot-water', 'extract', '3', '20'),
    'extracted-air-between-5-and-10': hour('hot-water', 'extract', '7', '20'),
    'water-colder-than-the-table': hour('heating', 'mixed', '10', '20'),
    'water-warmer-than-the-table': hour('heating', 'mixed', '10', '63'),
    'exactly-on-a-column-and-a-row': hour('hot-water', 'mixed', '10', '55'),
    'rows-in-another-order': hour('heating', 'mixed', '9', '36', ['60', '32.5', '23.5', '51', '42.5']),
    'mixture-between-25-and-30': hour('hot-water', 'mixed', '27', '40'),
    'refused-row-missing': hour('heating', 'mixed', '9', '36', ROWS['heating'][:4]),
    'refused-row-twice': hour('heating', 'mixed', '9', '36', ['23.5', '32.5', '32.5', '51', '60']),
    **{f'refused-empty-{name}': {**WINTER, key: ['0', *WINTER[key][1:]]} for name, key in (
        ('cop-of-extracted-air', 'COP_air_extrait'), ('cop-of-the-mixture', 'COP_melange'), ('power-of-extracted-air', 'Pabs_air_extrait'), ('power-of-the-mixture', 'Pabs_melange'))},
}
