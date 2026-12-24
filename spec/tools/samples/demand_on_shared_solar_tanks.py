from samples import pick


def homes(service, *sets):
    return {'service': service, 'Q_ds': [str(one[0]) for one in sets], 'A_ds': [str(one[1]) for one in sets], 'nb_sto': [str(one[2]) for one in sets]}


def draw(rng):
    quiet = rng.random() < 0.2
    sets = [('0' if quiet or rng.random() < 0.2 else pick(rng, 50, 20000, 0), pick(rng, 30, 1500, 0), rng.randint(1, 30)) for _ in range(rng.choice((1, 2, 2, 3, 4)))]
    return homes(rng.choice(('hot-water', 'heating')), *sets)


HOT, WARM = 'hot-water', 'heating'

# The numbers in the comments are worked out by hand from Eqs. 1983 to 1990.
NAMED = {
    # A quarter and three quarters of the demand, 500 and 750 Wh for one tank
    'two-sets-in-the-morning': homes(HOT, (1000, 120, 2), (3000, 180, 4)),
    # 0.4 and 0.6, by floor area
    'two-sets-at-night': homes(HOT, (0, 120, 2), (0, 180, 4)),
    'one-set-asks': homes(HOT, (0, 120, 2), (3000, 180, 4)),
    'one-set': homes(HOT, (4000, 300, 4)),
    'one-set-at-night': homes(HOT, (0, 300, 4)),
    'smallest-demand': homes(HOT, ('0.001', 120, 2), (0, 180, 4)),
    'three-sets': homes(HOT, (1000, 100, 1), (2000, 50, 4), (5000, 50, 10)),
    # 500 Wh for one heater, and not 1000 as Eq. 1990 prints
    'heating-of-two-sets': homes(WARM, (1000, 120, 2), (1000, 180, 2)),
    'heating-of-one-set': homes(WARM, (4000, 300, 4)),
    'heating-without-demand': homes(WARM, (0, 120, 2), (0, 180, 4)),
    'set-without-floor-area': homes(WARM, (0, 0, 2), (500, 180, 4)),
    'refused-no-set': homes(HOT),
    'refused-no-floor-area': homes(HOT, (100, 0, 2)),
    'refused-negative-floor-area': homes(HOT, (100, -1, 2), (100, 50, 2)),
    'refused-negative-demand': homes(HOT, (-1, 120, 2), (100, 180, 4)),
    'refused-negative-heating': homes(WARM, (-1, 120, 2), (100, 180, 4)),
    'refused-set-without-tanks': homes(HOT, (0, 120, 0), (100, 180, 4)),
    'refused-half-a-tank': homes(HOT, (100, 120, '1.5')),
}

AT_THE_LIMIT = {}
