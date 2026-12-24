from samples import pick


def loop(heat, *sets):
    return {'V_z_base': [one[0] for one in sets], 'nb_sto': [one[1] for one in sets], 'theta_b_moy_ech_sto': [one[2] for one in sets], 'Q_sol': heat}


def draw(rng):
    heat = rng.choice(['0', pick(rng, 100, 40000, 0), pick(rng, 100, 40000, 0), pick(rng, -500, 0, 0)])
    sets = [(rng.choice(['25', '37.5', '50', pick(rng, 15, 80)]), str(rng.randint(1, 40)), pick(rng, 5, 75)) for _ in range(rng.choice([1, 2, 2, 3, 4]))]
    return loop(heat, *sets)


# Two sets: 3 tanks with 25 L and 5 tanks with 45 L in the lowest zone are 75 + 225 = 300 L.
NAMED = {
    'one-tank': loop('1800', ('50', '1', '32')),
    'one-set': loop('24000', ('50', '12', '32')),
    'two-sets': loop('6000', ('25', '3', '20'), ('45', '5', '40')),
    'two-sets-before-the-loop': loop('0', ('25', '3', '20'), ('45', '5', '40')),
    'same-tanks-at-different-temperatures': loop('4000', ('50', '4', '15'), ('50', '4', '65')),
    'loop-that-cools-the-tanks': loop('-300', ('25', '3', '60'), ('45', '5', '70')),
    'three-sets': loop('10000', ('25', '10', '18'), ('37.5', '6', '27.5'), ('50', '1', '61')),
    'refused-no-set': loop('0'),
    'refused-set-without-tanks': loop('6000', ('25', '0', '20'), ('45', '5', '40')),
    'refused-one-tank-and-a-half': loop('6000', ('25', '1.5', '20')),
    'refused-empty-zone': loop('6000', ('0', '3', '20'), ('45', '5', '40')),
}

AT_THE_LIMIT = {}
