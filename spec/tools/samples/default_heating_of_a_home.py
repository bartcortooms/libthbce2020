from samples import pick


def home(*areas, **changes):
    """A house that is delivered without heating, with these floor areas, each under ceilings of one height."""
    return {'Usage_number': '1', 'heating_at_delivery': 'none-in-the-building', 'A_em': list(areas or ['100']), 'P_default': '5', **changes}


def draw(rng):
    n = rng.choice([1, 1, 1, 2, 2, 3]) if rng.random() < 0.97 else 0
    given = home(
        Usage_number=rng.choice(['1', '2']) if rng.random() < 0.9 else str(rng.randint(1, 28)),
        heating_at_delivery=rng.choice(['none-in-the-building', 'none-in-this-group']) if rng.random() < 0.92 else 'some-in-this-group',
        P_default=rng.choice([pick(rng, 0.5, 12), pick(rng, 0.5, 80), pick(rng, 1, 9, 2)]) if rng.random() < 0.97 else '0')
    given['A_em'] = [rng.choice([pick(rng, 5, 150), str(rng.randint(5, 900))]) if rng.random() < 0.98 else '0' for _ in range(n)]
    return given


# Cases chosen for a reason. The name says which.
NAMED = {
    'house': home(),
    'flats': home('640.5', Usage_number='2', P_default='38.5'),
    'living-room-under-a-high-ceiling': home('70', '30'),
    'three-heights': home('12.5', '50', '37.5', P_default='6.25'),
    'flat-in-a-building-with-heating-elsewhere': home('62', Usage_number='2', heating_at_delivery='none-in-this-group', P_default='2.5'),
    'very-little-power': home(P_default='0.001'),
    'refused-offices': home(Usage_number='3'),
    'refused-hotel-by-night': home(Usage_number='8'),
    'refused-group-with-heating': home(heating_at_delivery='some-in-this-group'),
    'refused-no-power': home(P_default='0'),
    'refused-negative-power': home(P_default='-5'),
    'refused-no-rooms': home(A_em=[]),
    'refused-rooms-without-floor': home('100', '0'),
    'refused-negative-floor': home('100', '-10'),
}
