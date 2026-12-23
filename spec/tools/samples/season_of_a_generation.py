KEYS = ('id_desservi_ch', 'id_desservi_fr', 'i_clim', 'Aut_ch_pro', 'Aut_fr_pro')


def draw(rng):
    """Each indicator has its own chance of being 1, so that days with no season at all also come up in long lists."""
    number = rng.choice([1, 1, 2, 3, 4])
    chances = {key: rng.choice([0.2, 0.5, 0.8, 1]) for key in KEYS}
    return {key: ['1' if rng.random() < chances[key] else '0' for _ in range(number)] for key in KEYS}


def groups(*rows):
    """One word per group: heated, cooled, has a cooling system, own heating season, own cooling season."""
    return {key: [row[n] for row in rows] for n, key in enumerate(KEYS)}


WINTER = groups('10010')

# Cases chosen for a reason. The name says which.
NAMED = {
    'heater-of-a-house-in-winter': WINTER,
    'heater-of-a-house-in-summer': groups('10000'),
    'reversible-heat-pump-in-winter': groups('11110'),
    'reversible-heat-pump-in-summer': groups('11101'),
    'heating-and-cooling-allowed-together': groups('11111'),
    'cooler-of-a-house-in-summer': groups('01101'),
    'water-heater-in-winter': groups('00110'),
    'water-heater-in-summer': groups('00101'),
    'one-of-two-groups-still-heats': groups('10000', '10010'),
    'both-groups-have-stopped': groups('10000', '10000'),
    'season-of-a-group-that-it-does-not-heat': groups('10000', '00010'),
    'one-of-two-groups-is-cooled': groups('11101', '11000'),
    'uncooled-group-does-not-count': groups('11001', '11100'),
    'season-of-a-group-that-it-does-not-cool': groups('11100', '10101'),
    'one-group-heats-and-another-cools': groups('11110', '11101'),
    'refused-no-group': groups(),
    'refused-half-heated': {**WINTER, 'id_desservi_ch': ['0.5']},
    'refused-half-cooled': {**WINTER, 'id_desservi_fr': ['0.5']},
    'refused-half-a-cooling-system': {**WINTER, 'i_clim': ['0.5']},
    'refused-half-a-heating-season': {**WINTER, 'Aut_ch_pro': ['0.5']},
    'refused-half-a-cooling-season': {**WINTER, 'Aut_fr_pro': ['0.5']},
    'refused-season-number-instead-of-an-indicator': {**WINTER, 'Aut_ch_pro': ['3']},
}
