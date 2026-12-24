def needs(*amounts, area=100):
    return {'SREF': str(area), 'poste': [a[0] for a in amounts], 'Q_req': [str(a[1]) for a in amounts]}


def draw(rng):
    uses = [rng.choice(('ch', 'fr', 'ecs')) for _ in range(rng.randint(0, 10))]
    return needs(*((use, rng.randint(0, 9000) * (-1 if use == 'fr' else 1)) for use in uses), area=rng.choice((50, 80, 100, 137.5, 2500)))


NAMED = {
    'january': needs(('ch', 900000), ('ecs', 140000), ('ch', 250000)),
    'july': needs(('fr', -300000), ('ecs', 120000), ('fr', -45000)),
    'all-three': needs(('ch', 100000), ('fr', -200000), ('ecs', 400000), area=80),
    'nothing': needs(),
    'refused-cooling-need-as-a-positive-number': needs(('fr', 1000)),
    'refused-negative-heating-need': needs(('ch', -1000)),
    'refused-negative-hot-water-need': needs(('ecs', -1000)),
    'refused-no-area': needs(('ch', 1000), area=0),
}

# A wrong comparison that changes no result.
AT_THE_LIMIT = {
    'domain: SREF > 0 -> SREF >= 0': 'Refused either way: the results are divided by the area.',
}
