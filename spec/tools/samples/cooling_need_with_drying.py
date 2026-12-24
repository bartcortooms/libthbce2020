from samples import pick


def draw(rng):
    n = rng.choice([1, 1, 2, 3])
    return {'Q_sys_fr_em': [rng.choice(['0', pick(rng, -3000, -10, 1), pick(rng, -3000, -10, 1)]) for _ in range(n)],
            'Q_sys_lat_em': [rng.choice(['0', pick(rng, -800, -1, 1), pick(rng, -800, -1, 1)]) for _ in range(n)]}


# Cases chosen for a reason. The name says which.
NAMED = {
    'air-conditioner-in-humid-weather': {'Q_sys_fr_em': ['-1500'], 'Q_sys_lat_em': ['-420']},
    'dry-weather': {'Q_sys_fr_em': ['-1500'], 'Q_sys_lat_em': ['0']},
    'fan-coil-beside-a-cooled-ceiling': {'Q_sys_fr_em': ['-900', '-600.5'], 'Q_sys_lat_em': ['-310.25', '0']},
    'no-need': {'Q_sys_fr_em': ['0', '0'], 'Q_sys_lat_em': ['0', '0']},
    'no-emitters': {'Q_sys_fr_em': [], 'Q_sys_lat_em': []},
    'refused-positive-need': {'Q_sys_fr_em': ['100'], 'Q_sys_lat_em': ['0']},
    'refused-positive-drying': {'Q_sys_fr_em': ['-100'], 'Q_sys_lat_em': ['20']},
}
