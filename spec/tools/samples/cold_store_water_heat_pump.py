from samples import pick


def draw(rng):
    usage, absorbed, cop, machines = rng.choice(['hot-water', 'heating']), rng.randint(300, 4000), float(pick(rng, 1.5, 7)), rng.choice([1, 1, 2, 3])
    taken, share, kind = absorbed * (cop - 1) * machines, '1' if usage == 'hot-water' or rng.random() < 0.3 else pick(rng, 0.05, 1, 2), rng.choice(['default', 'any', 'any', 'on-off'])
    room = taken * cop / (cop - 1)
    return {'usage': usage, 'Aut_ch': '0' if rng.random() < 0.06 else '1', 'Q_req_ball': '0' if rng.random() < 0.07 else str(round(taken * rng.uniform(0, 1.4))),
            'Q_fou_ball_max': rng.choice(['0', str(round(room * rng.random())), str(round(room * 2)), str(round(room * 3))]) if rng.random() < 0.7 else str(round(room * 2)),
            'Q_rest_ch_avant': rng.choice(['0', str(round(room * rng.random()))]), 'R_puis_dispo': share, 'R_dim': str(machines), 'COP_pc': str(cop), 'Pabs_pc': str(absorbed),
            'W_aux_0': str(round(absorbed * rng.uniform(0, 0.05))), 'D_eq': '0.5', 'D_fou0': '26' if usage == 'hot-water' else rng.choice(['32', '19', '6', '2']), 'LRcontmin_util': {'default': '0.4', 'on-off': '1'}.get(kind) or pick(rng, 0.2, 0.9, 2),
            'Ccp_util': pick(rng, 0.7, 1.4, 2) if kind == 'any' else '1', 'P_circu': rng.choice(['0', pick(rng, 10, 90, 0)])}


# Invented numbers, not those of a product. Two machines that each take 4000 W and give 5000 W with 1000 W, and use 20 W at rest.
WATER = {'usage': 'hot-water', 'Aut_ch': '1', 'Q_req_ball': '6000', 'Q_fou_ball_max': '20000', 'Q_rest_ch_avant': '0', 'R_puis_dispo': '1', 'R_dim': '2', 'COP_pc': '5', 'Pabs_pc': '1000',
         'W_aux_0': '20', 'D_eq': '0.5', 'D_fou0': '26', 'LRcontmin_util': '0.4', 'Ccp_util': '1.1', 'P_circu': '40'}
ROOMS = {**WATER, 'usage': 'heating', 'Q_rest_ch_avant': '3000', 'R_puis_dispo': '0.5', 'D_fou0': '19'}
ON_OFF = {**WATER, 'LRcontmin_util': '1', 'Ccp_util': '1'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'slows-down': WATER,
    'cycles-below-the-minimum-load': {**WATER, 'Q_req_ball': '2000'},
    'exactly-the-minimum-load': {**WATER, 'Q_req_ball': '3200'},
    'full-load': {**WATER, 'Q_req_ball': '9000'},
    'exactly-full-load': {**WATER, 'Q_req_ball': '8000'},
    'little-room-at-the-top': {**WATER, 'Q_fou_ball_max': '5000'},
    'no-room-at-the-top': {**WATER, 'Q_fou_ball_max': '0'},
    'no-room-at-the-top-whatever-the-rooms-ask': {**WATER, 'Q_fou_ball_max': '0', 'Q_rest_ch_avant': '3000'},
    'hot-water-has-the-whole-hour': {**WATER, 'R_puis_dispo': '0'},
    'nothing-to-take': {**WATER, 'Q_req_ball': '0'},
    'on-off': ON_OFF,
    'on-off-at-little-load': {**ON_OFF, 'Q_req_ball': '400'},
    'on-off-at-full-load': {**ON_OFF, 'Q_req_ball': '8000'},
    'no-range-below-full-load': {**ON_OFF, 'Ccp_util': '1.2'},
    'nothing-used-at-rest': {**WATER, 'W_aux_0': '0', 'Q_req_ball': '0'},
    'outside-the-season': {**WATER, 'Aut_ch': '0'},
    'rooms-after-hot-water': ROOMS,
    'rooms-with-little-time-left': {**ROOMS, 'R_puis_dispo': '0.1'},
    'rooms-with-no-time-left': {**ROOMS, 'R_puis_dispo': '0'},
    'rooms-that-need-no-more': {**ROOMS, 'Q_rest_ch_avant': '0'},
    'rooms-take-all': {**ROOMS, 'Q_rest_ch_avant': '9000'},
    'rooms-take-all-from-a-full-tank': {**ROOMS, 'Q_rest_ch_avant': '2500', 'Q_fou_ball_max': '0'},
    'no-rooms-and-a-full-tank': {**ROOMS, 'Q_rest_ch_avant': '0', 'Q_fou_ball_max': '0'},
    'rooms-and-a-bottom-that-is-cold-enough': {**ROOMS, 'Q_req_ball': '0'},
    'rooms-outside-the-season': {**ROOMS, 'Aut_ch': '0'},
    'worse-at-part-load': {**WATER, 'Ccp_util': '0.8'},
    'no-lost-time': {**WATER, 'Q_req_ball': '2000', 'D_eq': '0'},
    'pump-of-the-tank-not-counted-apart': {**WATER, 'P_circu': '0'},
    'one-machine': {**WATER, 'R_dim': '1', 'Q_req_ball': '3000'},
    'refused-half-a-season': {**WATER, 'Aut_ch': '0.5'},
    'refused-negative-demand': {**WATER, 'Q_req_ball': '-1'},
    'refused-negative-room': {**WATER, 'Q_fou_ball_max': '-1'},
    'refused-negative-need-of-the-rooms': {**ROOMS, 'Q_rest_ch_avant': '-1'},
    'refused-heat-from-electricity-alone': {**WATER, 'COP_pc': '1'},
    'refused-cop-below-1': {**WATER, 'COP_pc': '0.9'},
    'refused-pump-that-makes-electricity': {**WATER, 'P_circu': '-1'},
    'refused-no-machine': {**WATER, 'R_dim': '0'},
    'refused-half-a-machine': {**WATER, 'R_dim': '1.5'},
    'refused-no-power-for-the-compressor': {**WATER, 'Pabs_pc': '20', 'Ccp_util': '0.3'},
    'refused-negative-power-at-rest': {**WATER, 'W_aux_0': '-1'},
    'refused-negative-lost-time': {**WATER, 'D_eq': '-0.5'},
    'refused-no-running-time': {**WATER, 'D_fou0': '0'},
    'minimum-load-of-1-with-another-coefficient': {**WATER, 'LRcontmin_util': '1', 'Ccp_util': '1.1'},
    'minimum-load-of-1-at-full-load': {**WATER, 'LRcontmin_util': '1', 'Ccp_util': '0.9', 'Q_req_ball': '90000'},
    'refused-minimum-load-of-0': {**WATER, 'LRcontmin_util': '0'},
    'refused-minimum-load-above-1': {**WATER, 'LRcontmin_util': '1.1'},
    'refused-no-efficiency-at-the-minimum-load': {**WATER, 'Ccp_util': '0'},
    'refused-less-power-at-the-minimum-load-than-at-rest': {**WATER, 'Ccp_util': '2', 'W_aux_0': '201'},
    'refused-the-same-power-at-the-minimum-load-as-at-rest': {**WATER, 'Ccp_util': '2', 'W_aux_0': '200'},
    'refused-negative-time-left': {**ROOMS, 'R_puis_dispo': '-0.1'},
    'refused-more-than-an-hour-left': {**ROOMS, 'R_puis_dispo': '1.1'},
}

AT_THE_LIMIT = {
    'regime: LR >= LRcontmin_util -> LR > LRcontmin_util': 'Both regimes give the same at the minimum load.',
    'domain: Pabs_pc > W_aux_0 -> Pabs_pc >= W_aux_0': 'Refused either way: the efficiency of the compressor divides by the difference.',
    'domain: LRcontmin_util > 0 -> LRcontmin_util >= 0': 'Refused either way: the last rule asks for more than 0 at the minimum load.',
    'domain: LRcontmin_util * Pabs_pc > Ccp_util * W_aux_0 -> LRcontmin_util * Pabs_pc >= Ccp_util * W_aux_0': 'Refused either way: the next formula divides by the difference.',
    'marche: Q_req_ball > 0 -> Q_req_ball >= 0': 'Without heat to take the machine takes 0 W either way.',
    'marche: Q_fou_ball_max + Q_direct > 0 -> Q_fou_ball_max + Q_direct >= 0': 'Without a place for the heat the limit is 0 W either way.',
    'marche: R_dispo > 0 -> R_dispo >= 0': 'Without time left the machine takes 0 W either way.',
    'domain: COP_pc > 1 -> COP_pc >= 1': 'Refused either way: the load divides by the heat taken at full load.',
    'domain: Ccp_util > 0 -> Ccp_util >= 0': 'Refused either way: the formulas divide by the efficiency at the minimum load.',
}
