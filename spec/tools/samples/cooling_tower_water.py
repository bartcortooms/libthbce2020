from samples import pick


def tower(kind, theta, humidity, *heat, above='5', setpoint='20', cooling='5', heating='5'):
    """humidity in kg per kg of dry air. heat: what each machine gave to the water in the hour before, in W."""
    return {'id_tour': kind, 'theta_ext': str(theta), 'we': str(humidity), 'delta_theta_tour': str(above), 'theta_es_tour_consigne': str(setpoint),
            'delta_theta_Cond_FR': str(cooling), 'delta_theta_Evap_CH': str(heating), 'phi_rejet_gnr_previous': [str(h) for h in heat]}


def draw(rng):
    heat = [rng.choice([0, rng.randint(1000, 90000), rng.randint(1000, 90000)]) * (-1 if rng.random() < 0.1 else 1) for _ in range(rng.choice([1, 1, 2]))]
    theta = pick(rng, 5, 40)
    # Up to a little more vapour than the air can hold: the climate files round.
    humidity = f'{max(0, 0.0038 * 1.066 ** float(theta) * rng.uniform(0.1, 1.05)):.5f}'
    return tower(rng.choice(['wet', 'wet', 'dry']), theta, humidity, *heat, above=pick(rng, 0, 9), setpoint=pick(rng, 10, 32), cooling=rng.choice(['5', pick(rng, 0, 8)]), heating=rng.choice(['5', pick(rng, 0, 8)]))


# Cases chosen for a reason. The name says which.
NAMED = {
    'wet-tower-on-a-hot-afternoon': tower('wet', 34, '0.0120', 60000),
    'dry-tower-on-a-hot-afternoon': tower('dry', 34, '0.0120', 60000),
    'air-of-a-table-of-moist-air': tower('wet', 30, '0.0106', 60000),
    'set-temperature-holds': tower('wet', 18, '0.0080', 60000, setpoint=26),
    'dry-tower-at-the-set-temperature': tower('dry', 15, '0.0080', 60000, setpoint=26),
    'after-an-hour-of-rest': tower('wet', 28, '0.0110', 0),
    'machine-that-heated': tower('wet', 12, '0.0060', -20000, heating=3),
    'air-that-holds-more-than-it-can': tower('wet', 10, '0.0090', 20000, setpoint=5),
    'air-without-water': tower('wet', 35, 0, 20000, setpoint=5),
    'humidity-below-zero': tower('wet', -12, '-0.0010', 20000, setpoint=-40),
    'frost': tower('wet', -5, '0.0020', 20000, setpoint=-40),
    'no-difference-at-all': tower('wet', 25, '0.0100', 20000, above=0, cooling=0),
    'two-machines': tower('wet', 28, '0.0110', 20000, 0, above=4, cooling=6),
    'no-difference-in-heating': tower('wet', 12, '0.0060', -20000, heating=0),
    'no-machine': tower('dry', 28, '0.0110'),
    'refused-negative-approach': tower('wet', 28, '0.0110', 20000, above=-1),
    'refused-negative-difference': tower('wet', 28, '0.0110', 20000, cooling=-1),
    'refused-negative-difference-in-heating': tower('wet', 28, '0.0110', 20000, heating=-1),
    'refused-too-hot': tower('wet', 60, '0.0110', 20000),
    'refused-too-cold': tower('wet', -50, '0.0001', 20000),
    'refused-humidity-in-grams': tower('wet', 28, 11, 20000),
    'refused-humidity-at-the-limit': tower('wet', 28, '0.1', 20000),
    'refused-humidity-far-below-zero': tower('wet', 28, '-0.01', 20000),
}
