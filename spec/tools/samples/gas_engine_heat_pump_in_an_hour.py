from samples import pick

HOUSE = {
    'id_fonction': 'heating', 'source': 'outdoor-air', 'Pfou_source_amont_maxi': '0', 'Q_req': '3000', 'en_service': '1', 'R_dim': '1', 'GUE_pc': '1.2', 'Pfou_pc': '18000', 'Paux_uext_pc': '600', 'eta_th_ecs': '0',
    'Paux_uint_pc': '900', 'LRcontmin_util': '0.4', 'Ccp_util': '1.1', 'Paux0': '120', 'theta_aval_ecs': '50', 'theta_ECS_max': '75', 'theta_aval_ecs_nom': '55', 'P_pompe_ecs': '0',
}
WARM_TANK = {**HOUSE, 'Q_req': '12000', 'eta_th_ecs': '0.12', 'P_pompe_ecs': '40'}
COOLING = {**HOUSE, 'id_fonction': 'cooling', 'Q_req': '4000', 'GUE_pc': '0.8', 'Pfou_pc': '16000'}
HOTEL = {**COOLING, 'Q_req': '12000', 'eta_th_ecs': '0.4', 'P_pompe_ecs': '40'}
WASTE_WATER = {**HOUSE, 'id_fonction': 'hot-water', 'source': 'waste-water', 'GUE_pc': '1.5', 'Pfou_pc': '30000', 'Paux_uint_pc': '0', 'Q_req': '20000', 'Pfou_source_amont_maxi': '40000'}
ON_OFF = {**HOUSE, 'LRcontmin_util': '1', 'Ccp_util': '1'}


def draw(rng):
    full, machines, called = pick(rng, 5000, 80000, 0), rng.choice([1, 1, 1, 2, 5]), rng.choice(['1'] * 9 + ['0'])
    lowest = rng.choice(['1', pick(rng, 0.2, 0.95, 2), pick(rng, 0.2, 0.95, 2)])
    use = rng.choice(['heating', 'cooling', 'hot-water'])
    water = use == 'hot-water'
    warm = not water and rng.random() < 0.6
    return {
        'id_fonction': use, 'source': 'waste-water' if water else 'outdoor-air',
        'Pfou_source_amont_maxi': (pick(rng, 0, 1.5 * float(full), 0) if rng.random() < 0.9 else '0') if water else '0',
        'Q_req': pick(rng, 0, 1.25 * float(full) * machines, 0) if called == '1' and rng.random() < 0.9 else '0',
        'en_service': called, 'R_dim': str(machines), 'GUE_pc': pick(rng, 0.45, 1.8, 2), 'Pfou_pc': full, 'Paux_uext_pc': pick(rng, 100, 1500, 0),
        'eta_th_ecs': pick(rng, 0.02, 0.5, 2) if warm else '0', 'Paux_uint_pc': pick(rng, 0, 3000, 0), 'LRcontmin_util': lowest,
        'Ccp_util': '1' if lowest == '1' else pick(rng, 0.7, 1.3, 2), 'Paux0': pick(rng, 0, 300, 0), 'theta_aval_ecs': pick(rng, 20, 78),
        'theta_ECS_max': rng.choice(['75', '75', '80']), 'theta_aval_ecs_nom': rng.choice(['55', '55', '50']), 'P_pompe_ecs': pick(rng, 0, 200, 0) if warm else '0',
    }


NAMED = {
    'heating-below-the-lowest-load': HOUSE,
    'heating-at-half-the-lowest-load': {**HOUSE, 'Q_req': '3600'},
    'heating-without-stops': {**HOUSE, 'Q_req': '12000'},
    'heating-at-the-lowest-load': {**HOUSE, 'Q_req': '7200'},
    'heating-just-below-the-lowest-load': {**HOUSE, 'Q_req': '7199'},
    'heating-at-full-load': {**HOUSE, 'Q_req': '18000'},
    'heating-asked-for-too-much': {**HOUSE, 'Q_req': '21000'},
    'heating-asked-for-almost-nothing': {**HOUSE, 'Q_req': '10'},
    'heating-at-rest': {**HOUSE, 'Q_req': '0'},
    'heating-in-frost': {**HOUSE, 'Q_req': '9000', 'GUE_pc': '0.7', 'Pfou_pc': '11000'},
    'worse-at-part-load': {**HOUSE, 'Q_req': '12000', 'Ccp_util': '0.9'},
    'on-off-half-load': {**ON_OFF, 'Q_req': '9000'},
    'on-off-full-load': {**ON_OFF, 'Q_req': '18000'},
    'on-off-at-rest': {**ON_OFF, 'Q_req': '0'},
    'on-off-with-a-ccp': {**ON_OFF, 'Q_req': '9000', 'Ccp_util': '0.9'},
    'cooling': COOLING,
    'cooling-without-stops': {**COOLING, 'Q_req': '10000'},
    'cooling-at-full-load': {**COOLING, 'Q_req': '16000'},
    'cooling-at-rest': {**COOLING, 'Q_req': '0'},
    'switched-off-in-summer': {**HOUSE, 'Q_req': '0', 'en_service': '0'},
    'three-machines': {**HOUSE, 'Q_req': '27000', 'R_dim': '3'},
    'heat-for-hot-water': WARM_TANK,
    'heat-for-hot-water-with-stops': {**WARM_TANK, 'Q_req': '3000'},
    'heat-for-hot-water-at-rest': {**WARM_TANK, 'Q_req': '0'},
    'heat-for-hot-water-three-machines': {**WARM_TANK, 'Q_req': '27000', 'R_dim': '3'},
    **{f'heat-for-hot-water-at-{t}-degrees': {**WARM_TANK, 'theta_aval_ecs': str(t)} for t in (55, 60, 70, 71, 75, 80)},
    'heat-for-hot-water-while-cooling': HOTEL,
    'heat-for-hot-water-while-cooling-with-stops': {**HOTEL, 'Q_req': '3000'},
    'more-heat-for-hot-water-than-the-source-gives': {**WARM_TANK, 'GUE_pc': '0.9', 'Pfou_pc': '15000'},
    'close-limits-for-hot-water': {**WARM_TANK, 'theta_aval_ecs_nom': '73', 'theta_aval_ecs': '71'},
    'all-the-gas-for-hot-water': {**WARM_TANK, 'eta_th_ecs': '1'},
    'no-pump': {**WARM_TANK, 'P_pompe_ecs': '0'},
    'a-pump-that-never-runs': {**HOUSE, 'P_pompe_ecs': '40'},
    'more-electricity-at-rest-than-at-work': {**HOUSE, 'Q_req': '12000', 'Paux0': '2000'},
    'more-electricity-at-rest-and-nothing-asked': {**HOUSE, 'Q_req': '0', 'Paux0': '2000'},
    'more-electricity-at-rest-with-stops': {**HOUSE, 'Paux0': '2000'},
    'no-electricity': {**HOUSE, 'Paux_uext_pc': '0', 'Paux_uint_pc': '0', 'Paux0': '0'},
    'waste-water-enough': WASTE_WATER,
    'waste-water-is-the-limit': {**WASTE_WATER, 'Pfou_source_amont_maxi': '15000'},
    'waste-water-is-the-limit-below-the-lowest-load': {**WASTE_WATER, 'Pfou_source_amont_maxi': '6000'},
    'waste-water-holds-what-is-asked': {**WASTE_WATER, 'Pfou_source_amont_maxi': '20000'},
    'waste-water-without-heat': {**WASTE_WATER, 'Pfou_source_amont_maxi': '0'},
    'waste-water-and-nothing-asked': {**WASTE_WATER, 'Q_req': '0'},
    'waste-water-and-too-much-asked': {**WASTE_WATER, 'Q_req': '35000'},
    'waste-water-for-three-machines': {**WASTE_WATER, 'Q_req': '60000', 'R_dim': '3', 'Pfou_source_amont_maxi': '15000'},
    'refused-negative-heat-in-the-waste-water': {**WASTE_WATER, 'Pfou_source_amont_maxi': '-1'},
    'refused-hot-water-on-outdoor-air': {**WASTE_WATER, 'source': 'outdoor-air'},
    'refused-heating-on-waste-water': {**HOUSE, 'source': 'waste-water', 'Pfou_source_amont_maxi': '40000'},
    'refused-negative-demand': {**HOUSE, 'Q_req': '-1'},
    'refused-demand-while-switched-off': {**HOUSE, 'en_service': '0'},
    'refused-half-in-service': {**HOUSE, 'en_service': '0.5'},
    'refused-no-machine': {**HOUSE, 'R_dim': '0'},
    'refused-half-a-machine': {**HOUSE, 'R_dim': '1.5'},
    'refused-gue-of-0': {**HOUSE, 'GUE_pc': '0'},
    'refused-no-heat': {**HOUSE, 'Pfou_pc': '0'},
    'refused-lowest-load-of-0': {**HOUSE, 'LRcontmin_util': '0'},
    'refused-lowest-load-above-1': {**HOUSE, 'LRcontmin_util': '1.1'},
    'refused-ccp-of-0': {**HOUSE, 'Ccp_util': '0'},
    **{f'refused-negative-{name.replace("_", "-").lower()}': {**HOUSE, name: '-1'} for name in ('Paux_uext_pc', 'Paux_uint_pc', 'Paux0', 'P_pompe_ecs')},
    'refused-negative-hot-water': {**HOUSE, 'eta_th_ecs': '-0.1'},
    'refused-more-hot-water-than-gas': {**HOUSE, 'eta_th_ecs': '1.1'},
    'refused-no-difference-for-hot-water': {**WARM_TANK, 'theta_aval_ecs_nom': '75'},
}

DIVIDES = 'refused either way: an equation divides by it'
AT_THE_LIMIT = {
    'regime: Pfou_LR >= Pfou_LRcontmin -> Pfou_LR > Pfou_LRcontmin': 'the two regimes meet at the lowest load without stops',
    'domain: GUE_pc > 0 -> GUE_pc >= 0': DIVIDES,
    'domain: Pfou_pc > 0 -> Pfou_pc >= 0': DIVIDES,
    'domain: LRcontmin_util > 0 -> LRcontmin_util >= 0': DIVIDES,
    'domain: Ccp_util > 0 -> Ccp_util >= 0': DIVIDES,
    'domain: theta_aval_ecs_nom < theta_ECS_max -> theta_aval_ecs_nom <= theta_ECS_max': DIVIDES,
}
