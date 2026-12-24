from itertools import product

CELLS = list(product(('ch', 'ecs'), ('yes', 'no'), ('buche', 'plaquettes', 'granules')))


def wood(*amounts, area=100):
    return {
        'SREF': str(area), 'poste': [a[0] for a in amounts], 'Is_Generateur_Poele': [a[1] for a in amounts],
        'Type_Combustible_Bois': [a[2] for a in amounts], 'Q': [str(a[3]) for a in amounts],
    }


def draw(rng):
    return wood(*((*rng.choice(CELLS), rng.randint(0, 90000)) for _ in range(rng.randint(0, 9))), area=rng.choice((50, 80, 100, 137.5, 2500)))


NAMED = {
    'stove-on-logs': wood(('ch', 'yes', 'buche', 6000000)),
    'boiler-on-pellets': wood(('ch', 'no', 'granules', 9000000), ('ecs', 'no', 'granules', 2500000), area=150),
    'stove-on-pellets-beside-a-boiler-on-chips': wood(('ch', 'yes', 'granules', 1000000), ('ch', 'no', 'plaquettes', 8000000), ('ecs', 'no', 'plaquettes', 2000000)),
    'two-hours-of-one-stove': wood(('ch', 'yes', 'buche', 4000), ('ch', 'yes', 'buche', 2500)),
    'every-part': wood(*((*cell, 1000 * 3 ** i) for i, cell in enumerate(CELLS))),
    'no-wood': wood(),
    'refused-negative-wood': wood(('ch', 'yes', 'buche', -1)),
    'refused-no-area': wood(('ch', 'yes', 'buche', 1000), area=0),
}

# A wrong comparison that changes no result.
AT_THE_LIMIT = {
    'domain: SREF > 0 -> SREF >= 0': 'Refused either way: the results are divided by the area.',
}
