from samples import pick

UNIT = ('P_relevage', 'Nb_echangeurs', 'Nb_relies', 'V_eg_recup')


def units(*rows):
    return {name: list(column) for name, column in zip(UNIT, zip(*rows))}


def draw(rng):
    return units(*((pick(rng, 20, 400, 0), str(rng.randint(1, 6)), str(rng.randint(1, 9)), '0' if rng.random() < 0.1 else pick(rng, 1, 400))
                   for _ in range(rng.randint(1, 3))))


# Cases chosen for a reason. The name says which.
NAMED = {
    'house-with-one-pump': units(('100', '1', '1', '32')),
    'four-showers': units(('100', '1', '4', '96')),
    'five-showers': units(('100', '1', '5', '96')),
    'longer-than-an-hour': units(('100', '1', '1', '600')),
    'two-kinds-of-units': units(('100', '10', '1', '32'), ('250', '2', '8', '180')),
    'hour-without-water': units(('100', '1', '1', '0')),
    'unit-without-pump': units(('0', '1', '2', '40'), ('80', '1', '1', '20')),
    'no-shower-and-no-water': units(('100', '1', '0', '0')),
    'no-exchanger': units(('100', '0', '1', '30')),
    'refused-negative-power': units(('-1', '1', '1', '32')),
    'refused-negative-number': units(('100', '-1', '1', '32')),
    'refused-negative-showers': units(('100', '1', '-1', '0')),
    'refused-negative-volume': units(('100', '1', '1', '-1')),
    'refused-water-without-shower': units(('100', '1', '0', '10')),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: Nb_relies > 0 -> Nb_relies >= 0': 'Refused either way: the volume is divided by the flow, which is 0 without a shower.',
}
