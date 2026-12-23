from samples import pick


def draw(rng):
    power = rng.choice(['4.5', '5', '6', '8', '10', pick(rng, 2, 40, 1)])
    stoves = rng.choice(['1', '1', '1', '2', '3', '4'])
    most = int(float(power) * float(stoves) * 1000)
    demand = rng.choice(['0', str(most), pick(rng, 1, most), pick(rng, 1, most), pick(rng, most // 2, 3 * most)])
    return {
        'Q_req': demand,
        'P_ngen': power,
        'eta_H_sys_n': rng.choice(['100', '78', '80', '87.5', pick(rng, 50, 95, 1)]),
        'P_aux_vent': rng.choice(['0', '0', '30', pick(rng, 5, 150)]),
        'R_dim': stoves,
    }


PELLETS = {'Q_req': '1800', 'P_ngen': '6', 'eta_H_sys_n': '90', 'P_aux_vent': '32', 'R_dim': '1'}
LOGS = {'Q_req': '3000', 'P_ngen': '7.5', 'eta_H_sys_n': '75', 'P_aux_vent': '0', 'R_dim': '1'}
TWO = {'Q_req': '10000', 'P_ngen': '6', 'eta_H_sys_n': '80', 'P_aux_vent': '20', 'R_dim': '2'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'pellet-stove-on-a-winter-day': PELLETS,
    'pellet-stove-that-is-too-weak': {**PELLETS, 'Q_req': '7500'},
    'pellet-stove-exactly-strong-enough': {**PELLETS, 'Q_req': '6000'},
    'pellet-stove-just-too-weak': {**PELLETS, 'Q_req': '6000.5'},
    'stove-without-demand': {**PELLETS, 'Q_req': '0'},
    'log-stove-without-electricity': LOGS,
    'stove-of-six-kilowatts-and-80-percent-at-full-load': {**PELLETS, 'Q_req': '6000', 'eta_H_sys_n': '80'},
    'stove-without-losses': {**PELLETS, 'eta_H_sys_n': '100'},
    'inefficient-insert': {**LOGS, 'eta_H_sys_n': '40'},
    'largest-power-of-the-table': {**PELLETS, 'P_ngen': '100', 'Q_req': '120000'},
    'two-equal-stoves': TWO,
    'two-equal-stoves-that-are-too-weak': {**TWO, 'Q_req': '15000'},
    'three-equal-stoves': {**TWO, 'Q_req': '9000', 'R_dim': '3'},
    'refused-stove-without-power': {**PELLETS, 'P_ngen': '0'},
    'refused-power-above-the-table': {**PELLETS, 'P_ngen': '100.5'},
    'refused-efficiency-of-zero': {**PELLETS, 'eta_H_sys_n': '0'},
    'refused-efficiency-above-100-percent': {**PELLETS, 'eta_H_sys_n': '100.5'},
    'refused-negative-demand': {**PELLETS, 'Q_req': '-1'},
    'refused-negative-auxiliaries': {**PELLETS, 'P_aux_vent': '-1'},
    'refused-no-stove': {**PELLETS, 'R_dim': '0'},
    'refused-half-a-stove': {**PELLETS, 'R_dim': '1.5'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: P_ngen > 0 -> P_ngen >= 0': 'Refused either way: the load is divided by it.',
    'domain: eta_H_sys_n > 0 -> eta_H_sys_n >= 0': 'Refused either way: the loss is divided by it.',
}
