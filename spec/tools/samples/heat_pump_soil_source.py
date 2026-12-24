from samples import pick


def soil(theta_b, *heat, r_b='0.1', length='400'):
    """heat: what each machine gave to the soil in the hour before, in W."""
    return {'theta_b': str(theta_b), 'R_b': str(r_b), 'L': str(length), 'phi_rejet_gnr_previous': [str(h) for h in heat]}


def draw(rng):
    return soil(pick(rng, -6, 16), *[-rng.choice([0, rng.randint(100, 9000), rng.randint(100, 9000)]) for _ in range(rng.choice([1, 1, 2, 3]))],
                r_b=rng.choice(['0', '0.1', pick(rng, 0.05, 0.5, 2)]), length=str(rng.randint(10, 60) * 10))


# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-hour': soil(6, -5000),
    'between-minus-5-and-0': soil(-1, -5000),
    'between-5-and-10': soil(9, -5000),
    'after-an-hour-of-rest': soil(6, 0),
    'two-machines': soil(6, -5000, -3000, length=800),
    'no-machine': soil(6),
    'exactly-minus-5': soil(-5, 0),
    'exactly-0': soil(0, 0),
    'exactly-5': soil(5, 0),
    'exactly-10': soil(10, 0),
    'just-below-minus-5': soil('-5.2', 0),
    'just-above-10': soil('10.2', 0),
    'far-below-the-table': soil(-4, -9000, length=200),
    'summer-hour-for-hot-water': soil(15, -2000),
    'no-resistance': soil(6, -5000, r_b=0),
    'refused-machine-that-cools': soil(6, 2000),
    'refused-one-of-two-machines-cools': soil(6, -5000, 100),
    'refused-negative-resistance': soil(6, -5000, r_b='-0.1'),
    'refused-no-length': soil(6, -5000, length=0),
}

AT_THE_LIMIT = {
    'domain: L > 0 -> L >= 0': 'Refused either way: the heat is divided by it.',
    **{f'theta_amont: theta_f <= theta_sol_{n} -> theta_f < theta_sol_{n}': 'Two lines meet at a column of the table.' for n in (1, 2, 3, 4)},
}
