USES = ('ch', 'fr', 'ecs')
KINDS = ('gaz', 'fioul', 'charbon', 'bois', 'elec', 'reseau')


def year(*amounts, network='0'):
    return {'poste': [a[0] for a in amounts], 'energie': [a[1] for a in amounts], 'Q_cef': [str(a[2]) for a in amounts], 'RatENR_rdch': network}


def draw(rng):
    kinds = rng.choice((KINDS, KINDS, ('elec',), ('gaz', 'elec'), ('gaz', 'reseau')))
    return year(*((rng.choice(USES), rng.choice(kinds), rng.choice((0, rng.randint(1, 9000)))) for _ in range(rng.randint(0, 9))), network=rng.choice(('0', '0.5', '1')))


NAMED = {
    'nothing': year(),
    'gas-boiler': year(('ch', 'gaz', 9000), ('ecs', 'gaz', 3000), ('ch', 'elec', 100), ('ecs', 'elec', 50)),
    'two-hours-of-the-same-cell': year(('ch', 'gaz', 700), ('ch', 'gaz', 300)),
    'heat-pump-that-also-cools': year(('ch', 'elec', 2000), ('fr', 'elec', 400), ('ecs', 'elec', 1000)),
    'district-networks': year(('ch', 'reseau', 5000), ('ecs', 'reseau', 2000), ('fr', 'reseau', 700), network='0.6'),
    'every-cell': year(*((use, kind, 2 ** (6 * i + j)) for i, use in enumerate(USES) for j, kind in enumerate(KINDS))),
    'refused-negative-energy': year(('ch', 'gaz', -1)),
    'refused-share-above-1': year(('ch', 'reseau', 1), network='1.1'),
    'refused-negative-share': year(('ch', 'reseau', 1), network='-0.1'),
}
