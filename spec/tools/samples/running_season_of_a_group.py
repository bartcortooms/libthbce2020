KEYS = ('id_desservi_ch', 'id_desservi_fr', 'id_raccord_reseau', 'Aut_ch', 'Aut_fr')


def draw(rng):
    """The season of a generation covers that of the group, and can last longer because of other groups."""
    def bit(chance=0.5):
        return int(rng.random() < chance)

    cooled, heating, cooling = bit(0.7), bit(), bit()
    rows = []
    for _ in range(rng.choice([0, 1, 1, 2, 2, 3])):
        heats, cools = bit(0.6), bit(0.6)
        rows.append((heats, cools, bit(), max(heats * heating, bit(0.4)), max(cools * cooled * cooling, bit(0.4))))
    return group(f'{cooled}{heating}{cooling * cooled}', *rows)


def group(season, *rows):
    """season: has a cooling system, own heating season, own cooling season. Then for each generation: heats the group, cools it, always connected, its heating season, its cooling season."""
    lists = {key: [str(row[n]) for row in rows] for n, key in enumerate(KEYS)}
    return {**lists, 'i_clim': season[0], 'Aut_ch_pro': season[1], 'Aut_fr_pro': season[2]}


WINTER = group('010', '10010')

# Cases chosen for a reason. The name says which.
NAMED = {
    'electric-house-in-winter': WINTER,
    'electric-house-in-summer': group('000', '10000'),
    'one-group-always-connected-in-winter': group('010', '10110'),
    'one-group-always-connected-in-summer': group('000', '10100'),
    'kept-on-by-another-group': group('000', '10110'),
    'can-be-shut-off-while-another-group-heats': group('000', '10010'),
    'cooling-kept-on-by-another-group': group('100', '11101'),
    'cooling-shut-off-while-another-group-cools': group('100', '11001'),
    'boiler-always-connected-and-separate-cooler-in-summer': group('101', '10100', '01001'),
    'boiler-always-connected-and-separate-cooler-in-winter': group('110', '10110', '01000'),
    'cold-water-always-connected-and-electric-radiators': group('110', '01100', '10010'),
    'water-heater-always-connected-and-electric-radiators': group('010', '00100', '10010'),
    'uncooled-group-beside-a-cooled-one': group('000', '11101'),
    'two-boilers-one-kept-on': group('000', '10110', '10100'),
    'two-boilers-the-one-kept-on-can-be-shut-off': group('000', '10010', '10100'),
    'two-boilers-with-mixed-connections-in-winter': group('010', '10010', '10110'),
    'no-generation-in-winter': group('110'),
    'no-generation-in-summer': group('101'),
    'refused-half-heated': group('010', ['0.5', 0, 0, 1, 0]),
    'refused-half-cooled': group('110', [1, '0.5', 0, 1, 0]),
    'refused-half-connected': group('010', [1, 0, '0.5', 1, 0]),
    'refused-half-a-heating-season-of-a-generation': group('000', [1, 0, 0, '0.5', 0]),
    'refused-half-a-cooling-season-of-a-generation': group('100', [0, 1, 0, 0, '0.5']),
    'refused-half-a-cooling-system': {**WINTER, 'i_clim': '0.5'},
    'refused-half-a-heating-season': {**WINTER, 'Aut_ch_pro': '0.5'},
    'refused-half-a-cooling-season': {**WINTER, 'Aut_fr_pro': '0.5'},
    'refused-group-heats-and-its-generation-does-not': group('010', '10100'),
    'refused-group-cools-and-its-generation-does-not': group('101', '01100'),
}
