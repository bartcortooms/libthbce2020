from samples import pick


def draw(rng):
    usage, absorbed, cop, machines = rng.choice(['hot-water', 'heating']), rng.randint(500, 8000), float(pick(rng, 0.6, 4)), rng.choice([1, 1, 2, 3])
    full, kind = absorbed * cop * machines, rng.choice(['default', 'any', 'any', 'on-off'])
    return {'usage': usage, 'Aut_ch': '0' if rng.random() < 0.1 else '1', 'Q_req_inst': rng.choice(['0', str(round(full * rng.uniform(0, 0.5))), str(round(full * rng.uniform(0, 1.3)))]),
            'Q_req_ball': rng.choice(['0', str(round(full * rng.uniform(0, 0.6))), str(round(full * rng.uniform(0, 1.3)))]), 'R_puis_dispo': pick(rng, 0, 1, 2), 'R_dim': str(machines), 'COP_pc': str(cop), 'Pabs_pc': str(absorbed),
            'W_aux_0': str(round(absorbed * rng.uniform(0, 0.05))), 'D_eq': '0.5', 'D_fou0': '26', 'LRcontmin_util': {'default': '0.4', 'on-off': '1'}.get(kind) or pick(rng, 0.2, 0.9, 2), 'Ccp_util': pick(rng, 0.7, 1.4, 2) if kind == 'any' else '1'}


# Invented numbers, not those of a product. Two machines that each give 10000 W with 5000 W, and use 100 W at rest.
WATER = {'usage': 'hot-water', 'Aut_ch': '1', 'Q_req_inst': '0', 'Q_req_ball': '14000', 'R_puis_dispo': '1', 'R_dim': '2', 'COP_pc': '2', 'Pabs_pc': '5000', 'W_aux_0': '100', 'D_eq': '0.5', 'D_fou0': '26', 'LRcontmin_util': '0.4', 'Ccp_util': '1.1'}
ROOMS = {**WATER, 'usage': 'heating', 'Q_req_inst': '3000', 'Q_req_ball': '0', 'R_puis_dispo': '0.3'}
ON_OFF = {**WATER, 'LRcontmin_util': '1', 'Ccp_util': '1'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'load-just-above-the-minimum': {**WATER, 'Q_req_ball': '9000'},
    'hot-water-does-not-look-at-the-time-left': {**WATER, 'Q_req_ball': '30000', 'R_puis_dispo': '0.5'},
    'slows-down-with-a-lower-coefficient': {**WATER, 'Ccp_util': '0.9'},
    'switches-with-a-lower-coefficient': {**WATER, 'Ccp_util': '0.9', 'Q_req_ball': '4000'},
    'fills-the-tank': WATER,
    'first-the-hot-water-that-was-missing': {**WATER, 'Q_req_inst': '2500'},
    'too-small-for-both': {**WATER, 'Q_req_inst': '12000'},
    'too-small-for-the-hot-water-alone': {**WATER, 'Q_req_inst': '25000'},
    'exactly-full-load': {**WATER, 'Q_req_ball': '20000'},
    'exactly-the-minimum-load': {**WATER, 'Q_req_ball': '8000'},
    'cycles-below-the-minimum-load': {**WATER, 'Q_req_ball': '3000'},
    'nothing-asked': {**WATER, 'Q_req_ball': '0'},
    'nothing-asked-and-nothing-used-at-rest': {**WATER, 'Q_req_ball': '0', 'W_aux_0': '0'},
    'hot-water-has-the-whole-hour': {**WATER, 'R_puis_dispo': '0'},
    'hot-water-outside-the-season': {**WATER, 'Aut_ch': '0'},
    'on-off': ON_OFF,
    'on-off-at-full-load': {**ON_OFF, 'Q_req_ball': '20000'},
    'no-range-below-full-load': {**ON_OFF, 'Ccp_util': '1.2'},
    'rooms-in-the-time-that-is-left': ROOMS,
    'rooms-and-the-tank-in-the-time-that-is-left': {**ROOMS, 'Q_req_ball': '14000'},
    'rooms-with-no-time-left': {**ROOMS, 'R_puis_dispo': '0'},
    'rooms-that-need-nothing': {**ROOMS, 'Q_req_inst': '0'},
    'rooms-at-full-load': {**ROOMS, 'Q_req_inst': '30000', 'R_puis_dispo': '1'},
    'rooms-slow-down': {**ROOMS, 'Q_req_inst': '9000', 'R_puis_dispo': '1'},
    'rooms-outside-the-season': {**ROOMS, 'Aut_ch': '0'},
    'cop-below-1': {**WATER, 'COP_pc': '0.7', 'Q_req_ball': '5000'},
    'no-lost-time': {**WATER, 'Q_req_ball': '3000', 'D_eq': '0'},
    'refused-half-a-season': {**ROOMS, 'Aut_ch': '0.5'},
    'refused-negative-need': {**WATER, 'Q_req_inst': '-1'},
    'refused-negative-demand-of-the-tank': {**WATER, 'Q_req_ball': '-1'},
    'refused-no-heat-at-full-load': {**WATER, 'COP_pc': '0'},
    'refused-no-machine': {**WATER, 'R_dim': '0'},
    'refused-half-a-machine': {**WATER, 'R_dim': '1.5'},
    'refused-no-power-for-the-compressor': {**WATER, 'Pabs_pc': '100', 'Ccp_util': '0.3'},
    'refused-negative-power-at-rest': {**WATER, 'W_aux_0': '-1'},
    'refused-negative-lost-time': {**WATER, 'D_eq': '-0.5'},
    'refused-no-running-time': {**WATER, 'D_fou0': '0'},
    'minimum-load-of-1-with-another-coefficient': {**WATER, 'LRcontmin_util': '1', 'Ccp_util': '1.1'},
    'minimum-load-of-1-at-full-load': {**WATER, 'LRcontmin_util': '1', 'Ccp_util': '0.9', 'Q_req_ball': '90000'},
    'refused-minimum-load-of-0': {**WATER, 'LRcontmin_util': '0'},
    'refused-minimum-load-above-1': {**WATER, 'LRcontmin_util': '1.1'},
    'refused-no-efficiency-at-the-minimum-load': {**WATER, 'Ccp_util': '0'},
    'refused-less-power-at-the-minimum-load-than-at-rest': {**WATER, 'Ccp_util': '2', 'W_aux_0': '1001'},
    'refused-the-same-power-at-the-minimum-load-as-at-rest': {**WATER, 'Ccp_util': '2', 'W_aux_0': '1000'},
    'refused-negative-time-left': {**ROOMS, 'R_puis_dispo': '-0.1'},
    'refused-more-than-an-hour-left': {**ROOMS, 'R_puis_dispo': '1.1'},
}

AT_THE_LIMIT = {
    'regime: LR >= LRcontmin_util -> LR > LRcontmin_util': 'Both regimes give the same at the minimum load.',
    'domain: Pabs_pc > W_aux_0 -> Pabs_pc >= W_aux_0': 'Refused either way: the efficiency of the compressor divides by the difference.',
    'domain: LRcontmin_util > 0 -> LRcontmin_util >= 0': 'Refused either way: the last rule asks for more than 0 at the minimum load.',
    'domain: LRcontmin_util * Pabs_pc > Ccp_util * W_aux_0 -> LRcontmin_util * Pabs_pc >= Ccp_util * W_aux_0': 'Refused either way: the next formula divides by the difference.',
    'domain: COP_pc > 0 -> COP_pc >= 0': 'Refused either way: the load divides by the heat at full load.',
    'domain: Ccp_util > 0 -> Ccp_util >= 0': 'Refused either way: the formulas divide by the efficiency at the minimum load.',
}
