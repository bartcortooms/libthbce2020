from samples import pick

VOLUMES = ['V_1', 'V_2', 'V_3', 'V_4']
VOLUMES_CENTRAL = ['V_1_centr', 'V_2_centr', 'V_3_centr', 'V_4_centr']
DRAWN = ['theta_b1_drawn', 'theta_b2_drawn', 'theta_b3_drawn', 'theta_b4_drawn']
CENTRAL = ['theta_b1_centr_1', 'theta_b2_centr_1', 'theta_b3_centr_1', 'theta_b4_centr_1']


def building(centre, cold, loop, pipes, *sets, zone='500'):
    """centre: the four temperatures of the central tank, from the bottom. pipes: loss inside, loss outside, heater. sets: volumes of a lower and an upper zone, number, four temperatures.
    A volume can also be a list of four."""
    return {
        **dict(zip(VOLUMES_CENTRAL, zone if isinstance(zone, list) else [zone] * 4)), 'theta_cw': cold, 'theta_moy_prim_e': loop,
        'phi_pertes_vc_prim_e': [p[0] for p in pipes], 'phi_pertes_hvc_prim_e': [p[1] for p in pipes], 'Is_rechauf_bcl_e': [p[2] for p in pipes],
        **{name: [(s[0] if z < 2 else s[1]) if isinstance(s[0], str) else s[0][z] for s in sets] for z, name in enumerate(VOLUMES)},
        'nb_sto': [s[2] for s in sets],
        **{name: [s[3][z] for s in sets] for z, name in enumerate(DRAWN)}, **dict(zip(CENTRAL, centre)),
    }


def draw(rng):
    cold = pick(rng, 5, 20)
    centre = sorted((pick(rng, 5, 75) for _ in range(4)), key=float) if rng.random() < 0.8 else [pick(rng, 5, 25)] * 4
    loop = str(round(float(centre[3]) - 2.5, 4))
    pipes = [(rng.choice([pick(rng, -300, 0, 0), pick(rng, 0, 1500, 0)]), rng.choice(['0', pick(rng, 0, 900, 0), pick(rng, -100, 0, 0)]), rng.choice(['0', '0', '0', '1']))
             for _ in range(rng.choice([1, 1, 2]))]
    sets = []
    for _ in range(rng.choice([1, 2, 2, 3])):
        base, upper = rng.choice([('25', '25'), ('37.5', '37.5'), (pick(rng, 10, 60), pick(rng, 10, 60)), ([pick(rng, 10, 60) for _ in range(4)], None)])
        sets.append((base, upper, str(rng.randint(1, 30)), sorted((pick(rng, 8, 60) for _ in range(4)), key=float)))
    return building(centre, cold, loop, pipes, *sets, zone=pick(rng, 50, 1200, 0) if rng.random() < 0.8 else [pick(rng, 50, 1200, 0) for _ in range(4)])


# Zones of 500 L hold 581.5 Wh for each kelvin. A tank with four zones of 25 L takes 116.3 Wh for each kelvin.
CENTRE = ['20', '30', '40', '45']
LOOP = [('300', '200', '0')]
FLATS = ('25', '25', '10', ['15', '20', '40', '50'])
LARGE = ('40', '20', '4', ['12', '16', '35', '54'])

NAMED = {
    'ten-flats': building(CENTRE, '10', '42.5', LOOP, FLATS),
    'two-sets': building(CENTRE, '10', '42.5', LOOP, FLATS, LARGE),
    'two-loops': building(CENTRE, '10', '42.5', [('300', '200', '0'), ('150', '50', '0')], FLATS, LARGE),
    'loop-with-a-heater': building(CENTRE, '10', '42.5', [('300', '200', '1'), ('150', '50', '0')], FLATS, LARGE),
    'little-heat-is-shared': building(['12', '12', '14', '30'], '10', '27.5', LOOP, FLATS, ('40', '20', '4', ['12', '12', '18', '30']), zone='100'),
    'one-set-needs-less-than-its-share': building(['14', '18', '30', '45'], '10', '42.5', LOOP, ('25', '25', '10', ['40', '42', '43', '44']), FLATS, zone='200'),
    'tank-exactly-as-warm-as-the-loop': building(CENTRE, '10', '42.5', LOOP, ('25', '25', '10', ['30', '40', '48', '52'])),
    'tank-warmer-than-the-loop': building(CENTRE, '10', '42.5', LOOP, ('25', '25', '10', ['40', '42', '54', '55'])),
    'loop-hotter-than-the-backup': building(['50', '60', '66', '70'], '10', '67.5', LOOP, ('25', '25', '10', ['15', '30', '55', '55'])),
    'losses-equal-to-what-the-tank-holds': building(['10', '10', '12', '14'], '10', '11.5', [('300', '397.8', '0')], FLATS, zone='100'),
    'losses-larger-than-what-the-tank-holds': building(['10', '10', '12', '14'], '10', '11.5', [('0', '900', '0')], ('25', '25', '10', ['8', '9', '10', '11']), zone='100'),
    'central-tank-as-cold-as-the-mains': building(['12'] * 4, '12', '9.5', [('-40', '10', '0')], FLATS),
    'cool-loop-takes-in-more-than-the-flats-take': building(['14', '15', '16', '17'], '12', '14.5', [('-200', '20', '0')], ('25', '25', '1', ['14', '14.2', '14.5', '14.7'])),
    'cool-loop-takes-in-less-than-the-flats-take': building(['14', '15', '16', '17'], '12', '14.5', [('-200', '20', '0')], ('25', '25', '10', ['10', '11', '12', '13'])),
    'one-zone-colder-than-the-mains': building(['8', '20', '30', '40'], '12', '37.5', LOOP, FLATS),
    'refused-no-set': building(CENTRE, '10', '42.5', LOOP),
    'refused-no-loop': building(CENTRE, '10', '42.5', [], FLATS),
    'refused-set-without-tanks': building(CENTRE, '10', '42.5', LOOP, ('25', '25', '0', FLATS[3]), LARGE),
    'refused-one-tank-and-a-half': building(CENTRE, '10', '42.5', LOOP, ('25', '25', '1.5', FLATS[3])),
    'four-different-zones': building(CENTRE, '10', '42.5', LOOP, (['30', '20', '25', '15'], None, '10', FLATS[3]), LARGE, zone=['400', '500', '600', '300']),
    'refused-empty-lowest-zone': building(CENTRE, '10', '42.5', LOOP, (['0', '25', '25', '25'], None, '10', FLATS[3]), LARGE),
    'refused-empty-zone-2': building(CENTRE, '10', '42.5', LOOP, (['25', '0', '25', '25'], None, '10', FLATS[3])),
    'refused-empty-zone-3': building(CENTRE, '10', '42.5', LOOP, (['25', '25', '0', '25'], None, '10', FLATS[3])),
    'refused-empty-zone-4': building(CENTRE, '10', '42.5', LOOP, (['25', '25', '25', '0'], None, '10', FLATS[3])),
    'refused-empty-central-zone-1': building(CENTRE, '10', '42.5', LOOP, FLATS, zone=['0', '500', '500', '500']),
    'refused-empty-central-zone-2': building(CENTRE, '10', '42.5', LOOP, FLATS, zone=['500', '0', '500', '500']),
    'refused-empty-central-zone-3': building(CENTRE, '10', '42.5', LOOP, FLATS, zone=['500', '500', '0', '500']),
    'refused-empty-central-zone-4': building(CENTRE, '10', '42.5', LOOP, FLATS, zone=['500', '500', '500', '0']),
    'refused-half-a-heater': building(CENTRE, '10', '42.5', [('300', '200', '0.5')], FLATS),
}

AT_THE_LIMIT = {}
