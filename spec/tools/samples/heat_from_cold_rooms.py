from samples import pick

SIZES = ('kW-5', 'kW-10', 'kW-20', 'kW-45', 'kW-70', 'kW-100')


def case(size='kW-10', condenser=12000, demand=6000, bottom=20, hour=9, number=1):
    return {'Type_recuperation': size, 'P_condensation_constructeur': str(condenser), 'Rdim': str(number),
            'Q_req_ecs': str(demand), 'theta_aval': str(bottom), 'Hleg_deb': str(hour)}


def draw(rng):
    size = rng.choice(SIZES)
    power = float(size[3:]) * 1000
    condenser = pick(rng, 0.2 * power, 3 * power, 0) if rng.random() < 0.9 else '0'
    demand = rng.choice(('0', pick(rng, 10, 2000, 1), pick(rng, 1000, 60000, 0), pick(rng, 50000, 400000, 0)))
    bottom = pick(rng, 5, 57, 1)
    hour = rng.choice((rng.randrange(24), rng.choice((8, 10, 16, 18))))
    return case(size, condenser, demand, bottom, hour, rng.choice((1, 1, 2, 3)))


# Cases chosen for a reason. The name says which.
NAMED = {
    'morning-with-a-small-demand': case(),
    'demand-that-is-too-large': case(demand=30000),
    'before-the-first-hour': case(hour=6),
    'first-hour': case(hour=7),
    'last-hour-of-the-morning': case(hour=11),
    'noon': case(hour=12),
    'before-the-afternoon': case(hour=14),
    'first-hour-of-the-afternoon': case(hour=15),
    'from-19-to-20': case(hour=19),
    'from-20-to-21': case(hour=20),
    'from-21-to-22': case(hour=21),
    'midnight': case(hour=0),
    'no-demand': case(demand=0),
    'water-of-55-degrees': case(bottom=55),
    'water-just-below-55-degrees': case(bottom=54.5, demand=30000),
    'water-of-60-degrees': case(bottom=60),
    'warming-of-exactly-20-kelvin': case(bottom=35, demand=30000),
    'warm-water-with-the-flow-at-its-limit': case(bottom=45, demand=30000),
    'no-condenser-power': case(condenser=0),
    'small-pump-beyond-its-largest-flow': case('kW-5', 60000, 100000, 25),
    'small-pump-above-1000-kg-h': case('kW-5', 60000, 100000, 10),
    'middle-size': case('kW-20', 24000, 20000, 15),
    'middle-size-above-400-kg-h': case('kW-45', 50000, 60000, 30),
    'middle-size-beyond-its-largest-flow': case('kW-70', 120000, 200000, 40),
    'largest-size-with-a-small-flow': case('kW-100', 60000, 90000, 12),
    'largest-size-beyond-its-largest-flow': case('kW-100', 260000, 300000, 38),
    'three-machines': case('kW-10', 12000, 21000, 20, number=3),
    'refused-no-machine': case(number=0),
    'refused-half-a-machine': case(number=1.5),
    'refused-negative-demand': case(demand=-1),
    'refused-negative-condenser': case(condenser=-1),
    'refused-hour-24': case(hour=24),
    'refused-half-hour': case(hour=7.5),
}

AT_THE_LIMIT = {
    'marche: Puissance_condensation > 0 -> Puissance_condensation >= 0': 'Without a condenser the flow and the heat are 0 either way. Only an option of time-that-it-works sees it.',
}
