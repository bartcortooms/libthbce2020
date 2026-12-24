from samples import pick


def year(hours, rooms=(('1', '1'),), threshold='300'):
    """hours: light allowed, sun up, Einat of the three kinds. rooms: part of the group, part with daylight."""
    names = ('I_ecl', 'Jour_astro', 'Einat_0', 'Einat_1', 'Einat_2')
    return {**{name: [str(h[i]) for h in hours] for i, name in enumerate(names)}, 'Seuil_auto_lumi': threshold,
            'Ratio_local': [r[0] for r in rooms], 'Ratio_ecl_nat': [r[1] for r in rooms]}


def draw(rng):
    hours = []
    for _ in range(rng.randint(1, 12)):
        sun = int(rng.random() < 0.7)
        light = [rng.choice([0, rng.randint(0, 700)]) * sun, rng.choice([0, 0, rng.randint(0, 500)]) * sun, rng.randint(0, 700) * sun]
        hours.append((int(rng.random() < 0.7), sun, *light))
    n = rng.randint(1, 4)
    cuts = sorted(rng.sample(range(1, 100), n - 1))
    parts = [b - a for a, b in zip([0, *cuts], [*cuts, 100])]
    reach = rng.choice([[0], [1], [0, 1], ['0.3', '0.5', '0.8'], [0, 1, '0.4', '0.75']])
    return year(hours, [(str(p / 100), str(rng.choice(reach))) for p in parts], pick(rng, 100, 500))


DAY = [(0, 0, 0, 0, 0), (1, 0, 0, 0, 0), (1, 1, 0, 0, 250), (1, 1, 0, 0, 900), (0, 1, 0, 0, 900), (1, 1, 0, 0, 350)]
# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'home': year(DAY),
    'exactly-at-the-threshold': year([(1, 1, 0, 0, 300)]),
    'large-and-ordinary-rooms': year([(1, 1, 100, 120, 100), (1, 1, 100, 0, 150)], [('0.6', '1'), ('0.4', '0.5')]),
    'never-allowed-by-day': year([(1, 0, 0, 0, 0), (0, 1, 0, 0, 800)]),
    'no-room-with-daylight': year([(1, 1, 0, 0, 0)], [('0.3', '0'), ('0.7', '0')]),
    'rooms-of-all-kinds': year(DAY, [('0.5', '1'), ('0.3', '0.6'), ('0.2', '0')]),
    'three-thirds-with-daylight': year(DAY, [('0.3', '1'), ('0.3', '1'), ('0.4', '1')]),
    'threshold-of-zero': year([(1, 1, 0, 0, 0), (1, 0, 0, 0, 0)], threshold='0'),
    'room-without-floor': year(DAY, [('1', '1'), ('0', '0')]),
    'rooms-a-hair-too-many': year(DAY, [('1.000001', '1')]),
    'refused-rooms-that-are-not-the-group': year(DAY, [('0.5', '1'), ('0.4', '1')]),
    'half-allowed': year([('0.5', 1, 0, 0, 100), ('0.5', 1, 0, 0, 400), ('0.5', 0, 0, 0, 0), (1, 1, 0, 0, 400)]),
    'refused-less-than-not-allowed': year([('-0.1', 1, 0, 0, 100)]),
    'refused-more-than-allowed': year([('1.1', 1, 0, 0, 100)]),
    'refused-half-a-day': year([(1, '0.5', 0, 0, 100)]),
    'refused-negative-light-0': year([(1, 1, -1, 0, 100)]),
    'refused-negative-light-1': year([(1, 1, 0, -1, 100)]),
    'refused-negative-light-2': year([(1, 1, 0, 0, -1)]),
    'refused-negative-threshold': year(DAY, threshold='-1'),
    'refused-negative-room': year(DAY, [('1.2', '1'), ('-0.2', '1')]),
    'refused-more-than-the-whole-room': year(DAY, [('1', '1.1')]),
    'refused-less-than-no-daylight': year(DAY, [('1', '-0.1')]),
}
