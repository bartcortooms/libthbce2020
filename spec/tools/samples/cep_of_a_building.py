from samples import pick

HEAT_USES, OTHER_USES = ['ch', 'fr', 'ecs'], ['ecl', 'auxvent', 'auxdist', 'deplacement', 'mobilier']
FUELS = ['gaz', 'fioul', 'charbon', 'bois', 'reseau']


def building(amounts, areas=(100,), lump=0, heat_share=0, cold_share=0):
    """amounts: use, kind of energy and Wh of each."""
    return {
        'SREF_gr': [str(a) for a in areas], 'poste': [a[0] for a in amounts], 'energie': [a[1] for a in amounts], 'Q_imp': [str(a[2]) for a in amounts],
        'Cef_fr_elec_refroidissement_bat': str(lump), 'RatENR_rdch': str(heat_share), 'RatENR_rdfr': str(cold_share),
    }


def draw(rng):
    amounts = []
    for _ in range(rng.randint(0, 9)):
        use = rng.choice(HEAT_USES + HEAT_USES + OTHER_USES)
        amounts.append((use, rng.choice(['elec', *FUELS]) if use in HEAT_USES else 'elec', rng.randint(0, 40000) * 100))
    if rng.random() < 0.2:
        amounts = [a for a in amounts if a[1] not in ('bois', 'reseau')]
    if rng.random() < 0.1:
        amounts = [a for a in amounts if a[0] == 'mobilier']
    return building(amounts, [rng.randint(20, 300) for _ in range(rng.randint(1, 3))], rng.choice([0, pick(rng, 0, 5, 2)]), pick(rng, 0, 1, 2), pick(rng, 0, 1, 2))


USUAL = [('ecl', 'elec', 150000), ('auxvent', 'elec', 200000), ('mobilier', 'elec', 2500000)]
ELECTRIC = [('ch', 'elec', 2000000), ('ecs', 'elec', 1200000), *USUAL]


def one(use, kind):
    return building([(use, kind, 100000)], heat_share=0.4, cold_share=0.3)


# Cases chosen for a reason. The name says which.
NAMED = {
    'electric-house': building(ELECTRIC),
    'electric-house-with-a-lump-sum': building(ELECTRIC, lump=2.39),
    'wood-stove-and-electric-hot-water': building([('ch', 'bois', 4500000), ('ch', 'elec', 300000), ('ecs', 'elec', 1200000), *USUAL]),
    'gas-boiler': building([('ch', 'gaz', 3000000), ('ecs', 'gaz', 1500000), ('ch', 'elec', 50000), ('auxdist', 'elec', 40000), *USUAL]),
    'district-heating-60-percent-renewable': building([('ch', 'reseau', 3000000), ('ecs', 'reseau', 1500000), *USUAL], heat_share=0.6),
    'district-heating-and-cooling': building([('ch', 'reseau', 3000000), ('fr', 'reseau', 800000), *USUAL], heat_share=0.6, cold_share=0.5),
    'flats-with-a-lift': building([*ELECTRIC, ('deplacement', 'elec', 300000)], [60, 80, 60]),
    'one-kilowatt-hour-per-square-metre-of-electricity': one('ecl', 'elec'),
    'one-kilowatt-hour-per-square-metre-of-wood': one('ch', 'bois'),
    'one-kilowatt-hour-per-square-metre-of-gas': one('ecs', 'gaz'),
    'one-kilowatt-hour-per-square-metre-of-fuel-oil': one('ch', 'fioul'),
    'one-kilowatt-hour-per-square-metre-of-coal': one('ch', 'charbon'),
    'one-kilowatt-hour-per-square-metre-of-network-heat': one('ch', 'reseau'),
    'one-kilowatt-hour-per-square-metre-of-network-hot-water': one('ecs', 'reseau'),
    'one-kilowatt-hour-per-square-metre-of-network-cold': one('fr', 'reseau'),
    'one-kilowatt-hour-per-square-metre-of-plug-loads': one('mobilier', 'elec'),
    'the-same-use-in-two-halves-of-the-year': building([('ch', 'elec', 60000), ('ch', 'elec', 40000)]),
    'only-a-lump-sum': building([], lump=1.5),
    'nothing-used': building([]),
    'network-without-renewable-energy': building([('ch', 'reseau', 100000)], heat_share=0, cold_share=1),
    'network-with-only-renewable-energy': building([('ch', 'reseau', 100000), ('fr', 'reseau', 100000)], heat_share=1, cold_share=0),
    'an-amount-of-zero': building([('fr', 'elec', 0), *ELECTRIC]),
    'coal-boiler': building([('ch', 'charbon', 5000000), ('ecs', 'charbon', 1800000), ('ch', 'elec', 60000), *USUAL]),
    'refused-light-from-gas': building([('ecl', 'gaz', 100000)]),
    'refused-negative-import': building([('ch', 'elec', -1000)]),
    'refused-no-groups': building(ELECTRIC, []),
    'refused-one-group-without-area': building(ELECTRIC, [100, 0]),
    'refused-negative-lump-sum': building(ELECTRIC, lump=-1),
    'refused-share-above-one': building(ELECTRIC, heat_share=1.2),
    'refused-negative-share': building(ELECTRIC, heat_share=-0.1),
    'refused-cooling-share-above-one': building(ELECTRIC, cold_share=1.2),
    'refused-negative-cooling-share': building(ELECTRIC, cold_share=-0.1),
}
