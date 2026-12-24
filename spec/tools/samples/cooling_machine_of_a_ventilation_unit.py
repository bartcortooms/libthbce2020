from samples import pick

AIR = ['5', '15', '25', '35', '45']


def unit(**changed):
    """One unit behind an exchanger, tested at 27 and 35 °C. Invented, not a product."""
    given = {'theta_an': AIR, 'Q_souf': '150', 'Q_rep': '150', 'Q_recycl_souf': '0', 'Q_recycl_rep': '0', 'epsilon': '0.8', 'W_souf': '30', 'W_rep': '25', 'EER_27_35': '4.5', 'Pabs_27_35': '0.25'}
    return {**given, **{name: value if isinstance(value, list) else str(value) for name, value in changed.items()}}


MIXES = {'Q_recycl_souf': '120', 'Q_recycl_rep': '180'}


def draw(rng):
    mixes = rng.random() < 0.4
    efficiency = '0' if mixes and rng.random() < 0.5 else pick(rng, 0.3, 1, 2)
    flow = rng.randint(80, 300)
    power = round(rng.uniform(0.15, 0.6) * flow / 150, 3)
    cold = 1.15 * flow / 3600 * 1.006 * float(efficiency) * 8
    order = list(AIR)
    if rng.random() < 0.2:
        rng.shuffle(order)
    return unit(theta_an=order, Q_souf=flow, Q_rep=flow if rng.random() < 0.4 else round(flow * rng.uniform(0.7, 1.2)), epsilon=efficiency, Q_recycl_souf=rng.randint(20, 200) if mixes else 0,
                Q_recycl_rep=rng.randint(0, 200) if mixes else 0, W_souf=pick(rng, 0, 80), W_rep=pick(rng, 0, 80), EER_27_35=round(cold / power + rng.uniform(1.5, 4), 2), Pabs_27_35=power)


# Cases chosen for a reason. The name says which.
NAMED = {
    'one-test': unit(),
    'rows-in-another-order': unit(theta_an=['25', '45', '5', '35', '15']),
    'more-air-out-than-in': unit(Q_rep='190'),
    'more-air-in-than-out': unit(Q_rep='110', epsilon='0.9'),
    'mixes-and-has-an-exchanger': unit(**MIXES, epsilon='0.5'),
    'mixes-without-an-exchanger': unit(**MIXES, epsilon='0', EER_27_35='3.1'),
    'mixes-on-the-supply-side-only': unit(Q_recycl_souf='120', epsilon='0', EER_27_35='3.1'),
    'mixes-on-the-extract-side-only': unit(Q_recycl_rep='120', epsilon='0', EER_27_35='3.1'),
    'fans-without-power': unit(W_souf='0', W_rep='0'),
    'perfect-exchanger': unit(epsilon='1'),
    'refused-no-exchanger-and-no-mixing': unit(epsilon='0'),
    'refused-exchanger-gives-more-than-the-test': unit(EER_27_35='1'),
    'refused-no-eer': unit(EER_27_35='0'),
    'refused-no-power': unit(Pabs_27_35='0'),
    'refused-a-row-is-missing': unit(theta_an=['5', '15', '25', '35']),
    'refused-a-row-twice': unit(theta_an=['5', '15', '25', '35', '35']),
    'refused-efficiency-above-1': unit(epsilon='1.1'),
    'refused-no-air-blown-in': unit(Q_souf='0'),
    'refused-no-air-drawn-out': unit(Q_rep='0'),
    'refused-negative-room-air-mixed-in': unit(Q_recycl_souf='-1'),
    'refused-negative-outdoor-air-mixed-in': unit(Q_recycl_rep='-1'),
    'refused-negative-supply-fan': unit(W_souf='-1'),
    'refused-negative-extract-fan': unit(W_rep='-1'),
    'refused-stale-air-made-far-too-hot-by-the-fan': unit(W_rep='3000'),
}
