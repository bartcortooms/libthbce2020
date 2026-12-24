from samples import pick


def draw(rng):
    if rng.random() < 0.5:
        volumes = [rng.choice(['50', '75', '100', '125'])] * 4
    else:
        low, high = rng.choice(['60', '67.5', '120', '80']), rng.choice(['45', '80', '100', '30'])
        volumes = [low, low, high, high]
    zone = rng.choice([1, 1, 1, 2, 3, 3, 4])
    room = sum(map(float, volumes[zone - 1:])) / sum(map(float, volumes))
    previous = [pick(rng, 15, 80, 1) for _ in range(4)] if rng.random() < 0.7 else [pick(rng, 15, 80, 1)] * 4
    previous.sort(key=float)
    drawn = previous if rng.random() < 0.3 else sorted((pick(rng, 10, 70, 1) for _ in range(4)), key=float)
    return {
        'z_ech': str(zone),
        'hrel_ech': rng.choice(['0', pick(rng, 0, int(room * 100) / 100, 2), pick(rng, 0, int(room * 100) / 100, 2)]),
        **{f'V_{z}': volume for z, volume in enumerate(volumes, 1)},
        **{f'theta_b{z}_prev': theta for z, theta in enumerate(previous, 1)},
        **{f'theta_b{z}_drawn': theta for z, theta in enumerate(drawn, 1)},
    }


def tank(volumes, previous, drawn, zone='1', height='0'):
    return {
        'z_ech': zone,
        'hrel_ech': height,
        **{f'V_{z}': volume for z, volume in enumerate(volumes, 1)},
        **{f'theta_b{z}_prev': theta for z, theta in enumerate(previous, 1)},
        **{f'theta_b{z}_drawn': theta for z, theta in enumerate(drawn, 1)},
    }


EQUAL, UNEQUAL = ['75'] * 4, ['120', '120', '80', '80']
# SHOWER is what a draw of 45 litres leaves of MORNING in a tank with zones of 75 litres, with cold water at 10 °C.
MORNING, SHOWER = ['20', '30', '44', '55'], ['14', '24', '35.6', '48.4']


def at(height, zone='1', volumes=EQUAL):
    return tank(volumes, MORNING, SHOWER, zone, height)


# Cases chosen for a reason. The name says which.
NAMED = {
    'coil-in-the-lowest-zone': at('0'),
    'coil-lower-than-its-zone': at('0.1'),
    'coil-exactly-as-high-as-its-zone': at('0.25'),
    'coil-into-the-second-zone': at('0.35'),
    'coil-exactly-two-zones-high': at('0.5'),
    'coil-into-the-third-zone': at('0.6'),
    'coil-exactly-three-zones-high': at('0.75'),
    'coil-into-the-fourth-zone': at('0.9'),
    'coil-as-high-as-the-tank': at('1'),
    'unequal-zones-into-the-second': at('0.4', volumes=UNEQUAL),
    'unequal-zones-into-the-fourth': at('0.85', volumes=UNEQUAL),
    'backup-coil-in-zone-3': at('0', '3'),
    'backup-coil-lower-than-zone-3': at('0.1', '3'),
    'backup-coil-into-zone-4': at('0.4', '3'),
    'backup-coil-in-zone-4': at('0.1', '4'),
    'backup-coil-as-high-as-zone-4': at('0.25', '4'),
    'coil-from-the-second-zone': at('0.6', '2'),
    'coil-from-the-second-zone-to-the-top': at('0.75', '2'),
    'no-draw': tank(EQUAL, MORNING, MORNING, height='0.35'),
    'first-hour-without-a-draw': tank(EQUAL, ['50'] * 4, ['50'] * 4, height='0.35'),
    'refused-coil-higher-than-the-tank': at('0.6', '3'),
    'coil-too-high-through-rounding-only': at('0.2500000000005', '4'),
    'refused-coil-just-above-the-margin': at('0.250000000002', '4'),
    'refused-coil-higher-than-zone-4': at('0.26', '4'),
    'refused-negative-height': at('-0.1'),
    'refused-height-in-centimetres': at('35'),
    'refused-fifth-zone': at('0', '5'),
    'refused-zone-one-and-a-half': at('0', '1.5'),
    'no-draw-coil-lower-than-its-zone': tank(EQUAL, MORNING, MORNING, height='0.1'),
    'no-draw-coil-as-high-as-the-tank': tank(EQUAL, MORNING, MORNING, height='1'),
    'refused-first-zone-without-water': tank(['0', '100', '100', '100'], MORNING, SHOWER),
    'refused-second-zone-without-water': tank(['100', '0', '100', '100'], MORNING, SHOWER),
    'refused-third-zone-without-water': tank(['100', '100', '0', '100'], MORNING, SHOWER),
    'refused-fourth-zone-without-water': tank(['100', '100', '100', '0'], MORNING, SHOWER),
}

AT_THE_LIMIT = {
    'height(): first <= 4 -> first < 4': 'An exchanger that starts in zone 4 stays there either way, because no zone above 4 is ever chosen.',
    'height(): last >= 4 -> last > 4': 'The sum up to zone 4 only decides whether to go on after zone 4, and there is no zone above it.',
    'domain: hrel_ech * V_tot <= V_dessus + V_tot / 10 ** 12 -> hrel_ech * V_tot < V_dessus + V_tot / 10 ** 12': 'They differ only for a height exactly at the margin, which has no meaning of its own.',
}
