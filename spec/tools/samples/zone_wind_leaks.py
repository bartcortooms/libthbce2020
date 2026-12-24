from samples import pick

SLEEPS = ('1', '2', '8', '9', '19', '20')


def zone(usage='1', groups=((90, 60, 20, 2, '0.4'),), **changed):
    """A zone. Each group has opaque walls, roof, windows in walls, windows in the roof (all m²) and a measured permeability."""
    walls, roof, windows, skylights, leak = zip(*groups)
    given = {'Usage_number': usage, 'i_hebergement': 1 if usage in SLEEPS else 0, 'logements_traversants_ete': 1, 'portes_detalonnees': 1,
             'h_zone': '5.5', 'h_plancher': '0.3', 'origine_Q_4Pa': 'measured', 'travaux_restants': 0, 'Q_4Pa_mesure': leak,
             'inclinaison_toit': ['above-80'] * len(groups),
             'A_gr_opv': walls, 'A_gr_ophh': roof, 'A_baies_v': windows, 'A_baies_h': skylights, **changed}
    return {name: [str(v) for v in value] if isinstance(value, (list, tuple)) else str(value) for name, value in given.items()}


def draw(rng):
    def area(high, none=0.2):
        return 0 if rng.random() < none else pick(rng, 1, high)
    one_leak = pick(rng, 0.1, 3, 2)
    shared = rng.random() < 0.5
    roof = 1 if rng.random() < 0.2 else 0.3
    groups = [(area(300), area(200, roof), area(80), area(10, max(roof, 0.6)), one_leak if shared else pick(rng, 0, 3, 2)) for _ in range(rng.randint(1, 4))]
    usage = rng.choice('12') if rng.random() < 0.4 else str(rng.randint(1, 28))
    return zone(usage, groups,
                logements_traversants_ete=rng.randint(0, 1), portes_detalonnees=rng.randint(0, 1),
                h_zone=pick(rng, 2.2, 5) if rng.random() < 0.4 else pick(rng, 5, 60), h_plancher=pick(rng, -4, 60) if rng.random() < 0.5 else pick(rng, 0, 12),
                origine_Q_4Pa=rng.choice(['measured', 'sampled', 'default']), travaux_restants=rng.randint(0, 1) if usage in ('1', '2') else 0)


OFFICES = ((120, 0, 60, 0, '1.2'), (80, 150, 40, 5, '1.2'))

# Cases chosen for a reason. The name says which.
NAMED = {
    'house': zone(),
    'house-with-default-value': zone(origine_Q_4Pa='default'),
    'house-from-a-sample': zone(origine_Q_4Pa='sampled'),
    'house-with-remaining-work': zone(travaux_restants=1),
    'sample-and-remaining-work': zone(origine_Q_4Pa='sampled', travaux_restants=1),
    'default-value-and-remaining-work': zone(origine_Q_4Pa='default', travaux_restants=1),
    'crossing-flats': zone('2', OFFICES, h_zone=15),
    'flats-without-gap-under-the-doors': zone('2', OFFICES, h_zone=15, portes_detalonnees=0),
    'flats-on-one-side': zone('2', OFFICES, h_zone=15, logements_traversants_ete=0),
    'offices-of-two-storeys': zone('3', OFFICES, h_zone=6),
    'offices-of-one-storey': zone('3', OFFICES, h_zone='2.7'),
    'zone-of-exactly-3-m': zone('3', OFFICES, h_zone=3),
    'hotel-that-air-cannot-cross': zone('8', OFFICES, h_zone=12),
    'offices-just-below-15-m': zone('3', OFFICES, h_zone=20, h_plancher='4.9'),
    'offices-at-exactly-15-m': zone('3', OFFICES, h_zone=20, h_plancher=5),
    'offices-just-above-15-m': zone('3', OFFICES, h_zone=20, h_plancher='5.1'),
    'offices-at-exactly-50-m': zone('3', OFFICES, h_zone=60, h_plancher=20),
    'offices-just-above-50-m': zone('3', OFFICES, h_zone=60, h_plancher='20.1'),
    'floor-below-ground': zone('3', OFFICES, h_zone=9, h_plancher=-3),
    'zone-without-roof': zone('3', ((120, 0, 60, 0, '1.2'), (80, 0, 40, 0, '1.2'))),
    'zone-without-facade': zone('3', ((0, 200, 0, 8, '1.7'),)),
    'group-without-envelope': zone('3', ((100, 80, 30, 0, '1.7'), (0, 0, 0, 0, '1.7'))),
    'groups-with-different-permeability': zone('3', ((100, 50, 20, 0, '0.8'), (60, 100, 20, 0, '2.4'))),
    'airtight': zone('3', ((100, 50, 20, 0, 0),)),
    **{f'use-{number}-with-default-value': zone(str(number), OFFICES, origine_Q_4Pa='default', h_zone=9) for number in range(2, 29)},
    'refused-remaining-work-in-offices': zone('3', OFFICES, travaux_restants=1),
    'refused-negative-area': zone('3', ((-1, 50, 20, 0, 1),)),
    'refused-negative-permeability': zone('3', ((100, 50, 20, 0, '-0.1'),)),
    'refused-negative-height': zone('3', OFFICES, h_zone=-1),
    'zone-of-height-zero': zone('3', OFFICES, h_zone=0),
}
