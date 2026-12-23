from samples import pick


def draw(rng):
    power = rng.choice(['500', '1000', '1200', '1500', '2000', '2400', '6000', '9000', pick(rng, 300, 9000, 0)])
    demand = rng.choice(['0', power, pick(rng, 1, 1500), pick(rng, 500, 12000), pick(rng, 500, 12000)])
    return {'id_fougen': rng.choice(['heating', 'hot-water']), 'Q_req': demand, 'P_ngen': power}


RADIATORS = {'id_fougen': 'heating', 'Q_req': '1830.5', 'P_ngen': '6000'}
TANK = {'id_fougen': 'hot-water', 'Q_req': '900', 'P_ngen': '2400'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'radiators-on-a-winter-day': RADIATORS,
    'radiators-that-are-too-weak': {**RADIATORS, 'Q_req': '7500'},
    'radiators-exactly-strong-enough': {**RADIATORS, 'Q_req': '6000'},
    'radiators-just-too-weak': {**RADIATORS, 'Q_req': '6000.5'},
    'radiators-without-demand': {**RADIATORS, 'Q_req': '0'},
    'tank-element': TANK,
    'tank-element-that-is-too-weak': {**TANK, 'Q_req': '3000'},
    'tank-element-exactly-strong-enough': {**TANK, 'Q_req': '2400'},
    'tank-element-without-demand': {**TANK, 'Q_req': '0'},
    'weak-backup-of-a-heat-pump': {**TANK, 'P_ngen': '300', 'Q_req': '1200'},
    'power-below-one-watt': {**RADIATORS, 'P_ngen': '0.5', 'Q_req': '2'},
    'refused-heater-without-power': {**RADIATORS, 'P_ngen': '0'},
    'refused-heater-without-power-or-demand': {**TANK, 'P_ngen': '0', 'Q_req': '0'},
    'refused-negative-power': {**RADIATORS, 'P_ngen': '-1000'},
    'refused-negative-demand': {**RADIATORS, 'Q_req': '-1'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: P_ngen > 0 -> P_ngen >= 0': 'Refused either way: the load is divided by it.',
}
