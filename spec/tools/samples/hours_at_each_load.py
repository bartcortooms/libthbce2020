MACHINES = {
    'heating': ('heating', 'heating-and-hot-water', 'heating-and-cooling', 'all-three'),
    'cooling': ('cooling', 'heating-and-cooling', 'all-three'),
    'hot-water': ('hot-water', 'heating-and-hot-water', 'all-three'),
}
SHARED = ('heating-and-hot-water', 'all-three')
COOLS = ('cooling', 'heating-and-cooling', 'all-three')
BANDS = ['0', '0.05', '0.1', '0.15', '0.2', '0.25', '0.3', '0.35', '0.4', '0.45', '0.5', '0.55', '0.6', '0.65', '0.7', '0.75', '0.8', '0.85', '0.9', '0.95', '1']


def year(service, machine, *hours):
    """hours: in service, load of the machine, part of hot water, works for cooling."""
    names = ('en_service', 'tau_charge', 'R_fonc_ECS', 'i_a_refroidi')
    return {'id_fonction': service, 'id_fougen': machine, **{name: [str(h[i]) for h in hours] for i, name in enumerate(names)}}


def draw(rng):
    service = rng.choice(list(MACHINES))
    machine = rng.choice(MACHINES[service])
    hours = []
    for _ in range(rng.randint(1, 14)):
        load = rng.choice((0, 100, 104, rng.randint(1, 99), rng.randint(1, 99)))
        water = min(100, rng.choice((0, load, rng.randint(0, load)))) if machine in SHARED else 0
        hours.append((rng.choice((1, 1, 1, 0)), load / 100, water / 100, rng.randint(0, 1) if machine in COOLS else 0))
    return year(service, machine, *hours)


NAMED = {
    'every-limit-of-a-heater': year('heating', 'heating', *((1, load, 0, 0) for load in BANDS)),
    'every-limit-of-a-cooler': year('cooling', 'cooling', *((1, load, 0, 1) for load in BANDS)),
    'every-limit-of-a-water-heater': year('hot-water', 'hot-water', *((1, load, 0, 0) for load in BANDS)),
    'summer-counts-as-out-of-season': year('heating', 'heating', (0, 0, 0, 0), (0, '0.5', 0, 0), (1, 0, 0, 0), (1, '0.5', 0, 0)),
    'boiler-heating-beside-hot-water': year('heating', 'heating-and-hot-water', (1, '0.64', '0.2', 0), (1, '0.34', '0.2', 0), (1, '0.2', '0.2', 0), (1, 1, '0.5', 0)),
    'boiler-hot-water-beside-heating': year('hot-water', 'heating-and-hot-water', (1, '0.64', '0.2', 0), (1, '0.36', '0.05', 0), (1, '0.9', 0, 0)),
    'hot-water-takes-the-whole-hour': year('heating', 'heating-and-hot-water', (1, 1, 1, 0), (1, 1, '0.25', 0)),
    'reversible-heat-pump-heating': year('heating', 'heating-and-cooling', (1, '0.4', 0, 0), (1, '0.7', 0, 1)),
    'reversible-heat-pump-cooling': year('cooling', 'heating-and-cooling', (1, '0.4', 0, 0), (1, '0.7', 0, 1)),
    'three-services-heating': year('heating', 'all-three', (1, '0.64', '0.2', 0), (1, '0.64', '0.2', 1), (1, 1, 1, 0)),
    'three-services-cooling': year('cooling', 'all-three', (1, '0.64', '0.2', 0), (1, '0.64', '0.2', 1), (1, 1, 1, 1)),
    'three-services-hot-water': year('hot-water', 'all-three', (1, '0.64', '0.2', 0), (1, '0.7', '0.45', 1)),
    'refused-heating-of-a-cooler': year('heating', 'cooling', (1, '0.5', 0, 0)),
    'refused-heating-of-a-water-heater': year('heating', 'hot-water', (1, '0.5', 0, 0)),
    'refused-cooling-of-a-heater': year('cooling', 'heating', (1, '0.5', 0, 0)),
    'refused-cooling-of-a-water-heater': year('cooling', 'hot-water', (1, '0.5', 0, 0)),
    'refused-cooling-of-a-boiler': year('cooling', 'heating-and-hot-water', (1, '0.5', 0, 0)),
    'refused-hot-water-of-a-heater': year('hot-water', 'heating', (1, '0.5', 0, 0)),
    'refused-hot-water-of-a-cooler': year('hot-water', 'cooling', (1, '0.5', 0, 0)),
    'refused-hot-water-of-a-reversible-machine': year('hot-water', 'heating-and-cooling', (1, '0.5', 0, 0)),
    'load-above-one-is-in-the-last-band': year('heating', 'heating', (1, '1.05', 0, 0), (1, 1, 0, 0)),
    'refused-hot-water-for-more-than-the-hour': year('hot-water', 'heating-and-hot-water', (1, '1.1', '1.05', 0)),
    'refused-load-below-zero': year('hot-water', 'hot-water', (1, '-0.01', '-0.01', 0)),
    'refused-negative-part-of-hot-water': year('heating', 'heating-and-hot-water', (1, '0.5', '-0.1', 0)),
    'refused-hot-water-above-the-load': year('heating', 'heating-and-hot-water', (1, '0.5', '0.6', 0)),
    'refused-part-of-hot-water-without-that-service': year('heating', 'heating', (1, '0.5', '0.2', 0)),
    'refused-part-of-hot-water-of-a-water-heater': year('hot-water', 'hot-water', (1, '0.5', '0.2', 0)),
    'refused-cooling-by-a-boiler': year('heating', 'heating-and-hot-water', (1, '0.5', 0, 1)),
    'refused-half-in-season': year('heating', 'heating', ('0.5', '0.5', 0, 0)),
    'refused-half-cooling': year('cooling', 'cooling', (1, '0.5', 0, '0.5')),
}
