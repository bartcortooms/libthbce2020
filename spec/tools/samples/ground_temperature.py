from samples import pick

SOILS = ['moist-soil', 'dry-sand', 'moist-sand', 'moist-clay', 'wet-clay']
DUCT = {'Z': '2', 'Type_sol': 'moist-soil', 'JH': '600', 'theta_AM': '11.5', 'dtheta_A': '8'}


def ground(**changed):
    return {**DUCT, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    return ground(Z=rng.choice(['0', '1.5', '2', pick(rng, 0, 6, 2), pick(rng, 0, 16)]), Type_sol=rng.choice(SOILS), JH=rng.randint(1, 8760),
                  theta_AM=pick(rng, 5, 17), dtheta_A=rng.choice(['0', *(pick(rng, 4, 11) for _ in range(6))]))


NAMED = {
    'winter-at-two-metres': ground(),
    **{f'summer-in-{soil}': ground(Type_sol=soil, JH=4700) for soil in SOILS},
    'at-the-surface': ground(Z=0, JH=1594),
    'one-and-a-half-metres': ground(Z='1.5', JH=3000),
    'five-metres': ground(Z=5, JH=3000),
    'just-above-the-depth-without-seasons': ground(Z='13.7', JH=3000),
    'below-the-depth-without-seasons': ground(Z=14, JH=3000),
    'twenty-metres': ground(Z=20, JH=3000),
    'first-hour': ground(JH=1),
    'last-hour': ground(JH=8760),
    'no-seasons': ground(dtheta_A=0, Type_sol='dry-sand'),
    'mean-below-zero': ground(theta_AM=-2, Type_sol='wet-clay'),
    'refused-negative-depth': ground(Z='-0.1'),
    'refused-hour-0': ground(JH=0),
    'refused-hour-8761': ground(JH=8761),
    'refused-half-an-hour': ground(JH='600.5'),
    'refused-negative-swing': ground(dtheta_A='-0.1'),
}
