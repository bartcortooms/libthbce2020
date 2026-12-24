from samples import pick


def draw(rng):
    service = rng.choice(['hot-water', 'cooling', 'heating'])
    absorbed = rng.randint(200, 1500)
    full = round(absorbed * round(rng.uniform(1.5, 5), 1), 1)
    machines = rng.choice([1, 1, 1, 2, 3])
    kind = rng.choice(['default', 'any', 'any', 'on-off'])
    called = 0 if rng.random() < 0.05 else 1
    share = rng.choice(['1', '1', pick(rng, 0.1, 0.9, 2), pick(rng, 0.1, 0.9, 2), '0'])
    asked = 0 if rng.random() < 0.1 else round(full * machines * rng.uniform(0, 1.2))
    demand = asked if called else 0
    wanted = 1 if asked and (called or rng.random() < 0.7) else 0
    return {
        'id_fonction': service, 'Q_req': str(demand), 'en_service': str(called), 'i_ecs_seule': rng.choice(['0', '1']), 'R_puis_dispo': share if called else '0', 'i_a_refroidi': str(wanted), 'Q_dem': str(asked), 'R_dim': str(machines),
        'phi_rejet_exp_ECS_h': rng.choice(['0', str(rng.randint(50, 1500))]), 'Qv_air_exterieur_add': str(rng.randint(0, 400)),
        'theta_amont': pick(rng, -5, 35), 'theta_aval': pick(rng, 5, 60),
        'Pabs_pc': str(absorbed), 'Pfou_pc_brut': str(full),
        'Lim_theta': rng.choice(['none', 'none', 'either', 'both']), 'theta_lim_am': pick(rng, -5, 35), 'theta_lim_av': pick(rng, 5, 60),
        'W_aux_0': str(round(absorbed * rng.uniform(0, 0.05), 0)), 'D_eq': '0.5', 'D_fou0': rng.choice(['32', '19', '6', '2', '26']),
        'LRcontmin_util': {'default': '0.4', 'on-off': '1'}.get(kind) or pick(rng, 0.2, 0.9, 2),
        'Ccp_util': pick(rng, 0.7, 1.4, 2) if kind == 'any' else '1',
    }


# Invented numbers, not those of a product. For heating the unit gives 2400 W with 800 W, and uses 20 W at rest.
HEATS = {
    'id_fonction': 'heating', 'Q_req': '1500', 'en_service': '1', 'i_ecs_seule': '0', 'R_puis_dispo': '1', 'R_dim': '1', 'phi_rejet_exp_ECS_h': '0', 'Qv_air_exterieur_add': '0',
    'theta_amont': '6', 'theta_aval': '30', 'Pabs_pc': '800', 'Pfou_pc_brut': '2400', 'Lim_theta': 'none', 'theta_lim_am': '0', 'theta_lim_av': '0',
    'i_a_refroidi': '0', 'Q_dem': '0', 'W_aux_0': '20', 'D_eq': '0.5', 'D_fou0': '2', 'LRcontmin_util': '0.4', 'Ccp_util': '1.2',
}
HEATS_AFTER_WATER = {**HEATS, 'R_puis_dispo': '0.5'}
WATER = {**HEATS, 'id_fonction': 'hot-water', 'Q_req': '900', 'Qv_air_exterieur_add': '180', 'theta_aval': '48', 'Pabs_pc': '500', 'Pfou_pc_brut': '1500', 'D_fou0': '26', 'Ccp_util': '1.1'}
WATER_ALONE = {**WATER, 'i_ecs_seule': '1'}
COOLS = {**HEATS, 'id_fonction': 'cooling', 'Q_req': '1600', 'theta_amont': '32', 'theta_aval': '18', 'Pabs_pc': '700', 'Pfou_pc_brut': '2100'}
COOLS_AFTER_WATER = {**COOLS, 'R_puis_dispo': '0.4', 'phi_rejet_exp_ECS_h': '700'}
ON_OFF = {'LRcontmin_util': '1', 'Ccp_util': '1'}
LIMITS = {'Lim_theta': 'either', 'theta_lim_am': '-7', 'theta_lim_av': '40'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'heats': HEATS,
    'heats-below-the-minimum-load': {**HEATS, 'Q_req': '500'},
    'heats-at-exactly-the-minimum-load': {**HEATS, 'Q_req': '960'},
    'heats-at-full-load': {**HEATS, 'Q_req': '2400'},
    'asked-for-too-much-heat': {**HEATS, 'Q_req': '3000'},
    'heats-on-and-off': {**HEATS, **ON_OFF},
    'heats-on-and-off-at-full-load': {**HEATS, **ON_OFF, 'Q_req': '2400'},
    'heats-after-hot-water': HEATS_AFTER_WATER,
    'no-time-left-to-heat': {**HEATS, 'R_puis_dispo': '0'},
    'no-demand-for-heat': {**HEATS_AFTER_WATER, 'Q_req': '0'},
    'not-called-for-heating': {**HEATS, 'Q_req': '0', 'en_service': '0'},
    'too-cold-outside': {**HEATS, **LIMITS, 'theta_amont': '-7.1'},
    'exactly-as-cold-as-allowed': {**HEATS, **LIMITS, 'theta_amont': '-7'},
    'too-warm-inside': {**HEATS, **LIMITS, 'theta_aval': '40.1'},
    'exactly-as-warm-as-allowed': {**HEATS, **LIMITS, 'theta_aval': '40'},
    'one-of-two-limits': {**HEATS, **LIMITS, 'Lim_theta': 'both', 'theta_amont': '-8'},
    'both-limits': {**HEATS, **LIMITS, 'Lim_theta': 'both', 'theta_amont': '-8', 'theta_aval': '41'},
    'hot-water-in-a-season': WATER,
    'hot-water-alone': WATER_ALONE,
    'hot-water-at-full-load': {**WATER, 'Q_req': '1500'},
    'no-hot-water-in-a-season': {**WATER, 'Q_req': '0'},
    'no-hot-water-in-mid-season': {**WATER_ALONE, 'Q_req': '0'},
    'little-hot-water': {**WATER, 'Q_req': '200'},
    'hot-water-with-a-poor-machine': {**WATER, 'Pfou_pc_brut': '250', 'Q_req': '240', 'Ccp_util': '1'},
    'two-units-for-hot-water': {**WATER, 'R_dim': '2'},
    'cools': COOLS,
    'cools-after-hot-water': COOLS_AFTER_WATER,
    'hot-water-gives-all-the-cold': {**COOLS_AFTER_WATER, 'Q_req': '600'},
    'hot-water-gives-exactly-the-cold': {**COOLS_AFTER_WATER, 'Q_req': '700'},
    'two-units-that-cool-after-hot-water': {**COOLS_AFTER_WATER, 'R_dim': '2', 'Q_req': '3000'},
    'hour-full-of-hot-water': {**COOLS_AFTER_WATER, 'R_puis_dispo': '0', 'en_service': '0', 'Q_req': '0', 'i_a_refroidi': '1', 'Q_dem': '1600'},
    'hour-full-of-hot-water-with-little-demand': {**COOLS_AFTER_WATER, 'R_puis_dispo': '0', 'en_service': '0', 'Q_req': '0', 'i_a_refroidi': '1', 'Q_dem': '500'},
    'demand-for-cold-out-of-season': {**COOLS_AFTER_WATER, 'en_service': '0', 'Q_req': '0', 'Q_dem': '500'},
    'called-with-its-demand': {**COOLS_AFTER_WATER, 'i_a_refroidi': '1', 'Q_dem': '1600'},
    'refused-two-demands-for-cold': {**COOLS, 'i_a_refroidi': '1', 'Q_dem': '1500'},
    'refused-half-a-demand': {**COOLS, 'i_a_refroidi': '0.5', 'Q_dem': '1600'},
    'refused-demand-for-cold-below-zero': {**COOLS, 'Q_dem': '-1'},
    'too-hot-outside-to-cool': {**COOLS, **LIMITS, 'theta_lim_am': '40', 'theta_lim_av': '12', 'theta_amont': '40.5'},
    'exactly-as-hot-as-allowed': {**COOLS, **LIMITS, 'theta_lim_am': '40', 'theta_lim_av': '12', 'theta_amont': '40'},
    'too-cold-inside-to-cool': {**COOLS, **LIMITS, 'theta_lim_am': '40', 'theta_lim_av': '12', 'theta_aval': '11.9'},
    'exactly-as-cold-inside-as-allowed': {**COOLS, **LIMITS, 'theta_lim_am': '40', 'theta_lim_av': '12', 'theta_aval': '12'},
    'lowest-limits-that-can-be-entered': {**HEATS, 'Lim_theta': 'both', 'theta_lim_am': '-50', 'theta_lim_av': '-50'},
    'highest-limits-that-can-be-entered': {**HEATS, 'Lim_theta': 'both', 'theta_lim_am': '100', 'theta_lim_av': '100'},
    'refused-compressor-that-uses-nothing-after-hot-water': {**HEATS_AFTER_WATER, 'W_aux_0': '800', 'LRcontmin_util': '0.9', 'Ccp_util': '0.8'},
    'refused-all-of-the-minimum-load-is-rest': {**HEATS_AFTER_WATER, 'W_aux_0': '320', 'LRcontmin_util': '0.4', 'Ccp_util': '1'},
    'nothing-used-at-rest': {**HEATS, 'W_aux_0': '0'},
    'starts-cost-nothing': {**HEATS, 'Q_req': '500', 'D_eq': '0'},
    'refused-below-zero': {**HEATS, 'Q_req': '-1'},
    'refused-half-a-call': {**HEATS, 'en_service': '0.5'},
    'refused-asked-but-not-called': {**HEATS, 'en_service': '0'},
    'refused-half-alone': {**WATER, 'i_ecs_seule': '0.5'},
    'refused-more-than-an-hour': {**HEATS, 'R_puis_dispo': '1.1'},
    'refused-time-below-zero': {**HEATS, 'R_puis_dispo': '-0.1'},
    'refused-half-a-unit': {**HEATS, 'R_dim': '1.5'},
    'refused-no-unit': {**HEATS, 'R_dim': '0'},
    'refused-cold-below-zero': {**COOLS, 'phi_rejet_exp_ECS_h': '-1'},
    'refused-air-below-zero': {**WATER, 'Qv_air_exterieur_add': '-1'},
    'refused-limit-too-low': {**HEATS, 'theta_lim_am': '-51'},
    'refused-limit-too-high': {**HEATS, 'theta_lim_av': '101'},
    'refused-no-heat-at-full-load': {**HEATS, 'Pfou_pc_brut': '0'},
    'refused-power-at-rest-below-zero': {**HEATS, 'W_aux_0': '-1'},
    'refused-no-power-for-the-compressor': {**HEATS, 'W_aux_0': '800'},
    'refused-time-of-a-start-below-zero': {**HEATS, 'D_eq': '-0.5'},
    'refused-no-running-time': {**HEATS, 'D_fou0': '0'},
    'refused-no-minimum-load': {**HEATS, 'LRcontmin_util': '0'},
    'refused-minimum-load-above-full-load': {**HEATS, 'LRcontmin_util': '1.1'},
    'refused-ccp-for-a-unit-that-goes-on-and-off': {**HEATS, 'LRcontmin_util': '1'},
    'refused-no-ccp': {**HEATS, 'Ccp_util': '0'},
    'refused-less-at-the-minimum-load-than-at-rest': {**HEATS, 'W_aux_0': '300', 'LRcontmin_util': '0.4', 'Ccp_util': '1.2'},
}

AT_THE_LIMIT = {
    'regime: LR >= LRcontmin_util -> LR > LRcontmin_util': 'Both regimes give the same at the minimum load.',
    'domain: Pfou_pc_brut > 0 -> Pfou_pc_brut >= 0': 'Refused either way: the load divides by it.',
    'domain: LRcontmin_util > 0 -> LRcontmin_util >= 0': 'Refused either way: the load for cycles divides by it.',
    'domain: Ccp_util > 0 -> Ccp_util >= 0': 'Refused either way: the power at the minimum load divides by it.',
}
