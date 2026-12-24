from samples import pick


def pumps(*flows, kind='constant-pressure', power='95', source='140'):
    """flows holds the nominal flow and the flow of the hour of each emitter, in m3/h. power in W and source in Wh."""
    return {'id_circ': kind, 'P_circ_nom': str(power), 'W_aux_am': str(source), 'q_nom_em': [str(one[0]) for one in flows], 'q_eff_em': [str(one[1]) for one in flows]}


def draw(rng):
    rest, full, flows = rng.random() < 0.15, rng.random() < 0.1, []
    for _ in range(rng.choice([1, 2, 2, 3])):
        nominal = round(rng.uniform(0.05, 2), 3)
        flows.append((nominal, nominal if full else (0 if rest or rng.random() < 0.2 else round(nominal * rng.uniform(0.01, 1), 3))))
    return pumps(*flows, kind=rng.choice(['constant-speed', 'constant-pressure', 'reduced-pressure', 'none']), power=pick(rng, 0, 400), source=rng.choice(['0', pick(rng, 5, 400)]))


# Cases chosen for a reason. The name says which.
NAMED = {
    'constant-speed': pumps((0.62, 0.4), (0.45, 0.09), kind='constant-speed'),
    'constant-pressure': pumps((0.62, 0.4), (0.45, 0.09)),
    'reduced-pressure': pumps((0.62, 0.4), (0.45, 0.09), kind='reduced-pressure'),
    'no-pump': pumps((0.62, 0.4), (0.45, 0.09), kind='none'),
    'constant-speed-at-rest': pumps((0.62, 0), (0.45, 0), kind='constant-speed'),
    'constant-pressure-at-rest': pumps((0.62, 0), (0.45, 0)),
    'reduced-pressure-at-rest': pumps((0.62, 0), (0.45, 0), kind='reduced-pressure'),
    'all-at-the-nominal-flow': pumps((0.62, 0.62), (0.45, 0.45), kind='reduced-pressure'),
    'one-emitter-rests': pumps((0.62, 0.4), (0.45, 0)),
    'without-pumps-of-the-source': pumps((0.62, 0.4), source='0'),
    'pump-without-power': pumps((0.62, 0.4), power='0'),
    'refused-negative-power': pumps((0.62, 0.4), power='-1'),
    'refused-negative-source': pumps((0.62, 0.4), source='-1'),
    'refused-no-emitters': pumps(),
    'refused-no-nominal-flow': pumps((0.62, 0.4), (0, 0)),
    'refused-negative-flow': pumps((0.62, 0.4), (0.45, '-0.1')),
    'refused-more-than-the-nominal-flow': pumps((0.62, 0.63)),
}
