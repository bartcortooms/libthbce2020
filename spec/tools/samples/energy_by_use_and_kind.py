HEAT = ('ch', 'fr', 'ecs')
OTHERS = ('ecl', 'auxvent', 'auxdist', 'deplacement', 'mobilier')
KINDS = ('gaz', 'fioul', 'charbon', 'bois', 'elec', 'reseau')
CELLS = [(use, kind) for use in HEAT for kind in KINDS] + [(use, 'elec') for use in OTHERS]


def table(*amounts, level='building', area=100, lump=0):
    return {
        'niveau': level, 'SREF': str(area), 'Cef_fr_elec_refroidissement': str(lump),
        'poste': [a[0] for a in amounts], 'energie': [a[1] for a in amounts], 'Q': [str(a[2]) for a in amounts],
    }


def draw(rng):
    level = rng.choice(('group', 'zone', 'building'))
    cells = [c for c in CELLS if level != 'group' or c[0] not in ('deplacement', 'mobilier')]
    if rng.random() < 0.3:
        cells = [c for c in cells if c[1] == 'elec']
    amounts = ((*rng.choice(cells), rng.choice((0, rng.randint(1, 90000)))) for _ in range(rng.randint(0, 12)))
    return table(*amounts, level=level, area=rng.choice((50, 80, 100, 137.5, 2500)), lump=rng.choice((0, 0, 0.7, 2.4)))


HOUSE = [('ch', 'gaz', 900000), ('ecs', 'gaz', 200000), ('ch', 'elec', 9000), ('ecs', 'elec', 4000), ('ecl', 'elec', 15000), ('auxvent', 'elec', 12000), ('auxdist', 'elec', 5000)]

NAMED = {
    'january-of-a-house-on-gas': table(*HOUSE, ('mobilier', 'elec', 170000)),
    'the-same-house-as-a-group': table(*HOUSE, level='group'),
    'a-cell-in-two-hours': table(('ch', 'gaz', 700), ('ch', 'gaz', 300)),
    'every-cell': table(*((use, kind, 100 * 3 ** i) for i, (use, kind) in enumerate(CELLS))),
    'coal-in-every-row': table(('ch', 'charbon', 1000), ('fr', 'charbon', 2000), ('ecs', 'charbon', 4000)),
    'year-with-a-lump-sum': table(('ch', 'elec', 1400000), ('ecs', 'elec', 550000), lump=0.7),
    'lump-sum-beside-electric-cooling': table(('fr', 'elec', 300000), ('fr', 'reseau', 100000), lump=1.5),
    'plug-loads-only': table(('mobilier', 'elec', 170000)),
    'nothing': table(),
    'refused-gas-for-light': table(('ecl', 'gaz', 100)),
    'refused-negative-import': table(('ch', 'elec', -100)),
    'refused-no-area': table(('ch', 'elec', 100), area=0),
    'refused-lift-of-a-group': table(('deplacement', 'elec', 100), level='group'),
    'refused-plug-loads-of-a-group': table(('mobilier', 'elec', 100), level='group'),
    'refused-negative-lump-sum': table(lump=-1),
}

# A wrong comparison that changes no result.
AT_THE_LIMIT = {
    'domain: SREF > 0 -> SREF >= 0': 'Refused either way: the results are divided by the area.',
}
