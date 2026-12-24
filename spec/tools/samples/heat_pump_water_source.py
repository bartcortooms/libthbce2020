from samples import pick

SOURCES = ['probes', 'water-loop', 'ground-water', 'ground-water-with-exchanger']


def water(source, *heat, theta_b='11', back='9', r_b='0.1', length='150', heating='5', cooling='5'):
    """heat: what each machine gave to the source in the hour before, in W."""
    return {'source': source, 'theta_b': str(theta_b), 'T_retour_amont': str(back), 'R_b': str(r_b), 'L': str(length), 'delta_theta_Evap_CH': str(heating),
            'delta_theta_Cond_FR': str(cooling), 'phi_rejet_gnr_previous': [str(h) for h in heat]}


def draw(rng):
    sign = rng.choice([-1, -1, 1])
    heat = [rng.choice([0, rng.randint(100, 9000), rng.randint(100, 9000)]) * (sign if rng.random() < 0.8 else -sign) for _ in range(rng.choice([1, 1, 2, 3]))]
    return water(rng.choice(SOURCES + ['probes']), *heat, theta_b=pick(rng, 2, 30), back=pick(rng, 0, 25), r_b=rng.choice(['0', pick(rng, 0.02, 0.3, 2), '0.1']),
                 length=str(rng.randint(5, 60) * 10), heating=rng.choice(['5', '3', pick(rng, 0, 8)]), cooling=rng.choice(['5', '4', pick(rng, 0, 8)]))


# Cases chosen for a reason. The name says which.
NAMED = {
    'probes-that-heat': water('probes', -4500),
    'probes-that-cool-a-house': water('probes', 3000, cooling=4),
    'probes-after-an-hour-of-rest': water('probes', 0),
    'probes-with-two-machines': water('probes', -4500, -1500, length=300),
    'one-heated-and-one-cooled-more': water('probes', -1000, 2500),
    'heating-and-cooling-cancel': water('probes', -1500, 1500),
    'pipe-in-a-lake-without-resistance': water('probes', -4500, r_b=0, theta_b=6),
    'ground-water': water('ground-water', -4500),
    'ground-water-that-cools-a-house': water('ground-water', 4500),
    'ground-water-after-an-hour-of-rest': water('ground-water', 0),
    'ground-water-with-another-difference': water('ground-water', -4500, heating=3),
    'exchanger': water('ground-water-with-exchanger', -4500),
    'exchanger-after-an-hour-of-rest': water('ground-water-with-exchanger', 0),
    'water-loop': water('water-loop', -2000, theta_b=20),
    'water-loop-that-cools': water('water-loop', 2000, theta_b=28),
    'water-loop-after-an-hour-of-rest': water('water-loop', 0, theta_b=20),
    'no-machine': water('probes'),
    'no-difference-at-all': water('ground-water', -4500, heating=0, cooling=0),
    'refused-negative-resistance': water('probes', -4500, r_b='-0.1'),
    'refused-no-length': water('probes', -4500, length=0),
    'refused-negative-difference-in-heating': water('probes', -4500, heating=-5),
    'refused-negative-difference-in-cooling': water('probes', -4500, cooling=-5),
}

AT_THE_LIMIT = {'domain: L > 0 -> L >= 0': 'Refused either way: the heat is divided by it.'}
