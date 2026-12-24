from samples import pick


def building(homes=(), others=(), cep='70', area='100'):
    """homes: main rooms and number of homes. others: people in each zone that is not homes."""
    return {
        'pieces': [str(h[0]) for h in homes], 'n_logements': [str(h[1]) for h in homes], 'N_occ_zn': [str(n) for n in others], 'Cep_annuel_bat': cep, 'SREF_bat': area}


def draw(rng):
    homes = [(rooms, rng.choice([0, 1, rng.randint(1, 30)])) for rooms in sorted(rng.sample(range(1, 11), rng.randint(0, 4)))]
    others = [rng.choice(['0', str(rng.randint(1, 400)), pick(rng, 0, 90)]) for _ in range(rng.randint(0, 3))]
    return building(homes, others, pick(rng, 0, 200), pick(rng, 20, 9000))


# Cases chosen for a reason. The name says which.
NAMED = {
    'house-with-four-rooms': building([(4, 1)]),
    'one-room': building([(1, 1)], area='22.5'),
    'seven-rooms': building([(7, 1)], area='210'),
    'eight-rooms': building([(8, 1)], area='240'),
    'block-of-flats': building([(1, 4), (2, 10), (3, 12), (4, 6), (5, 2)], cep='78.4', area='2150'),
    'flats-above-an-office': building([(2, 6), (3, 6)], [18], cep='81', area='1130'),
    'two-other-zones': building([], [120, 35], cep='95.5', area='3200'),
    'people-need-not-be-whole': building([], ['12.4'], cep='90', area='310'),
    'zone-with-nobody': building([(3, 2)], [0], area='190'),
    'same-size-given-twice': building([(3, 2), (3, 1)], area='190'),
    'no-such-home': building([(3, 2), (5, 0)], area='130'),
    'nobody': building([(3, 0)], [0]),
    'empty-lists': building(),
    'no-energy': building([(4, 1)], cep='0'),
    'refused-no-room': building([(0, 1)]),
    'refused-half-a-room': building([('2.5', 1)]),
    'refused-half-a-home': building([(2, '1.5')]),
    'refused-negative-homes': building([(2, -1), (3, 4)]),
    'refused-negative-people': building([(2, 1)], [-1]),
    'refused-negative-cep': building([(2, 1)], cep='-1'),
    'refused-no-area': building([(2, 1)], area='0'),
}
