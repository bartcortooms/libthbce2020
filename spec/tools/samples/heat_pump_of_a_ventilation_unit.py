from samples import pick

AIR = ['-15', '-7', '2', '7', '20']


def unit(**changed):
    """One unit behind an exchanger, tested at 7 °C only. Invented, not a product."""
    given = {'theta_an': AIR, 'Q_souf': '150', 'Q_rep': '150', 'Q_recycl_souf': '0', 'Q_recycl_rep': '0', 'epsilon': '0.8', 'W_souf': '30', 'W_rep': '25', 'COP_20_7': '6.5', 'Pabs_20_7': '0.25',
             'COP_20_2': '0', 'Pabs_20_2': '0', 'COP_20_m7': '0', 'Pabs_20_m7': '0', 'theta_an_min': '-10'}
    return {**given, **{name: value if isinstance(value, list) else str(value) for name, value in changed.items()}}


AT_2 = {'COP_20_2': '7.2', 'Pabs_20_2': '0.24'}
AT_M7 = {'COP_20_m7': '8.4', 'Pabs_20_m7': '0.23'}
MIXES = {'Q_recycl_souf': '120', 'Q_recycl_rep': '180'}


def draw(rng):
    mixes = rng.random() < 0.3
    efficiency = '0' if mixes and rng.random() < 0.5 else pick(rng, 0.3, 0.95, 2)
    flow = rng.randint(80, 300)
    power = rng.uniform(0.15, 0.6) * flow / 150

    def test(air):
        """A COP well above what the exchanger alone gives."""
        heat = 1.35 * flow / 3600 * 1.006 * float(efficiency) * (20 - air)
        electricity = round(power * rng.uniform(0.9, 1.1), 3)
        return str(round(heat / electricity + rng.uniform(1.5, 4), 2)), str(electricity)
    tests = {}
    for name, air, chance in (('20_7', 7, 1), ('20_2', 2, 0.5), ('20_m7', -7, 0.5)):
        tests[f'COP_{name}'], tests[f'Pabs_{name}'] = test(air) if rng.random() < chance else ('0', '0')
    order = list(AIR)
    if rng.random() < 0.2:
        rng.shuffle(order)
    return unit(theta_an=order, Q_souf=flow, Q_rep=flow if rng.random() < 0.4 else round(flow * rng.uniform(0.85, 1.2)), epsilon=efficiency,
                Q_recycl_souf=rng.randint(20, 200) if mixes else 0, Q_recycl_rep=rng.randint(0, 200) if mixes else 0, W_souf=pick(rng, 0, 80), W_rep=pick(rng, 0, 80), theta_an_min=rng.choice(['-15', '-7', pick(rng, -20, 5)]), **tests)


# Cases chosen for a reason. The name says which.
NAMED = {
    'one-test': unit(),
    'test-at-2-too': unit(**AT_2),
    'test-at-minus-7-too': unit(**AT_M7),
    'all-three-tests': unit(**AT_2, **AT_M7),
    'rows-in-another-order': unit(**AT_2, **AT_M7, theta_an=['7', '20', '-7', '2', '-15']),
    'more-air-out-than-in': unit(Q_rep='190', **AT_2),
    'more-air-in-than-out': unit(Q_rep='130', epsilon='0.7', **AT_M7),
    'mixes-and-has-an-exchanger': unit(**MIXES, **AT_2, epsilon='0.5'),
    'mixes-without-an-exchanger': unit(**MIXES, epsilon='0', COP_20_7='3.4'),
    'mixes-on-the-supply-side-only': unit(Q_recycl_souf='120', epsilon='0', COP_20_7='3.4'),
    'mixes-on-the-extract-side-only': unit(Q_recycl_rep='120', epsilon='0', COP_20_7='3.4'),
    'fans-without-power': unit(W_souf='0', W_rep='0'),
    'perfect-exchanger': unit(epsilon='1', COP_20_7='7.5'),
    'unit-that-stops-at-minus-15': unit(theta_an_min='-15'),
    'unit-that-stops-at-2': unit(theta_an_min='2'),
    'refused-no-exchanger-and-no-mixing': unit(epsilon='0'),
    'refused-exchanger-gives-more-than-the-test': unit(COP_20_7='2'),
    'refused-exchanger-gives-more-than-the-test-at-2': unit(COP_20_2='2', Pabs_20_2='0.24'),
    'refused-exchanger-gives-more-than-the-test-at-minus-7': unit(COP_20_m7='2', Pabs_20_m7='0.24'),
    'refused-no-test-at-7': unit(COP_20_7='0', Pabs_20_7='0'),
    'refused-test-at-2-without-its-power': unit(COP_20_2='7.2'),
    'refused-test-at-minus-7-without-its-cop': unit(Pabs_20_m7='0.23'),
    'refused-a-row-is-missing': unit(theta_an=['-15', '-7', '2', '7']),
    'refused-a-row-twice': unit(theta_an=['-15', '-7', '2', '7', '7']),
    'refused-efficiency-above-1': unit(epsilon='1.1'),
    'refused-no-air-blown-in': unit(Q_souf='0'),
    'refused-negative-mixing': unit(Q_recycl_souf='-1'),
    'refused-negative-fan-power': unit(W_rep='-1'),
}
