from samples import pick


def draw(rng):
    absorbed = rng.randint(400, 3000)
    full = round(absorbed * round(rng.uniform(0.9, 5), 1), 1)
    machines = rng.choice([1, 1, 1, 2, 3])
    kind = rng.choice(['default', 'default', 'any', 'on-off'])
    called = 0 if rng.random() < 0.05 else 1
    share = rng.choice(['1', '1', '1', pick(rng, 0.1, 0.9, 2)])
    demand = 0 if not called or rng.random() < 0.1 else round(full * machines * float(share) * rng.uniform(0, 1.3), 0)
    return {
        'id_fougen': rng.choice(['heating', 'hot-water', 'cooling', 'cooling']), 'air': rng.choice(['outdoor', 'waste-water', 'unheated-space', 'extract', 'extract']),
        'Q_req': str(demand), 'en_service': str(called), 'R_puis_dispo': share, 'R_dim': str(machines),
        'theta_amont': pick(rng, -12, 25), 'theta_aval': pick(rng, 20, 60),
        'Pabs_pc': str(absorbed), 'Pfou_pc_brut': str(full), 'Pfou_source_amont_maxi': str(round(full * rng.uniform(0.2, 1.4), 0)),
        'Lim_theta': rng.choice(['none', 'none', 'either', 'both']), 'theta_min_am': pick(rng, -15, 5), 'theta_max_av': pick(rng, 35, 60),
        'theta_max_am': pick(rng, 5, 40), 'theta_min_av': pick(rng, 5, 50),
        'W_aux_0': str(round(absorbed * rng.uniform(0, 0.05), 0)), 'D_eq': '0.5', 'D_fou0': rng.choice(['32', '19', '6', '2', '26']),
        'LRcontmin_util': {'default': '0.4', 'on-off': '1'}.get(kind) or pick(rng, 0.2, 0.9, 2),
        'Ccp_util': pick(rng, 0.7, 1.4, 2) if kind == 'any' else '1',
    }


# Invented numbers, not those of a product. The machine can give 6000 W with 2000 W, and uses 50 W at rest.
SLOWS = {
    'id_fougen': 'heating', 'air': 'outdoor', 'Q_req': '3600', 'en_service': '1', 'R_puis_dispo': '1', 'R_dim': '1', 'theta_amont': '2', 'theta_aval': '35',
    'Pabs_pc': '2000', 'Pfou_pc_brut': '6000', 'Pfou_source_amont_maxi': '0', 'Lim_theta': 'none', 'theta_min_am': '0', 'theta_max_av': '0', 'theta_max_am': '0', 'theta_min_av': '0',
    'W_aux_0': '50', 'D_eq': '0.5', 'D_fou0': '19', 'LRcontmin_util': '0.4', 'Ccp_util': '1.2',
}
CYCLES = {**SLOWS, 'Q_req': '1200'}
ON_OFF = {**SLOWS, 'LRcontmin_util': '1', 'Ccp_util': '1'}
WATER = {**ON_OFF, 'id_fougen': 'hot-water', 'Q_req': '600', 'theta_aval': '50', 'Pabs_pc': '500', 'Pfou_pc_brut': '1500', 'W_aux_0': '10', 'D_fou0': '26'}
EXTRACT = {**WATER, 'air': 'extract', 'theta_amont': '20', 'Pfou_source_amont_maxi': '900', 'Q_req': '2000'}
EITHER = {**SLOWS, 'Lim_theta': 'either', 'theta_min_am': '-7', 'theta_max_av': '40'}
BOTH = {**EITHER, 'Lim_theta': 'both'}
AFTER_WATER = {**SLOWS, 'R_puis_dispo': '0.75'}
OFF = {**SLOWS, 'en_service': '0', 'Q_req': '0'}
# A machine that cools a room: 4500 W with 1500 W, and 30 W at rest.
COOLS = {**SLOWS, 'id_fougen': 'cooling', 'Q_req': '3000', 'theta_amont': '32', 'theta_aval': '26', 'Pabs_pc': '1500', 'Pfou_pc_brut': '4500', 'W_aux_0': '30', 'D_fou0': '2'}
COOLS_EITHER = {**COOLS, 'Lim_theta': 'either', 'theta_max_am': '40', 'theta_min_av': '18'}
COOLS_BOTH = {**COOLS_EITHER, 'Lim_theta': 'both'}
COOLS_AFTER_WATER = {**COOLS, 'R_puis_dispo': '0.75', 'Q_req': '2000'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'slows-down': SLOWS,
    'cycles-below-the-minimum-load': CYCLES,
    'exactly-the-minimum-load': {**SLOWS, 'Q_req': '2400'},
    'exactly-full-load': {**SLOWS, 'Q_req': '6000'},
    'asked-for-more-than-it-can-give': {**SLOWS, 'Q_req': '7000'},
    'worse-at-part-load': {**SLOWS, 'Ccp_util': '0.8'},
    'much-worse-at-part-load': {**SLOWS, 'LRcontmin_util': '0.9', 'Ccp_util': '0.6', 'Q_req': '5500'},
    'on-off-at-half-load': {**ON_OFF, 'Q_req': '3000'},
    'on-off-at-little-load': {**ON_OFF, 'Q_req': '300'},
    'on-off-at-full-load': {**ON_OFF, 'Q_req': '6000'},
    'no-range-below-full-load-ignores-ccp': {**ON_OFF, 'Ccp_util': '1.2'},
    'no-demand': {**SLOWS, 'Q_req': '0'},
    'no-demand-and-nothing-used-at-rest': {**SLOWS, 'Q_req': '0', 'W_aux_0': '0'},
    'nothing-used-at-rest': {**SLOWS, 'W_aux_0': '0'},
    'switched-off': OFF,
    'three-equal-machines': {**SLOWS, 'R_dim': '3', 'Q_req': '9000'},
    'heavy-floor': {**CYCLES, 'D_fou0': '32'},
    'warm-air': {**CYCLES, 'D_fou0': '2'},
    'no-lost-time': {**CYCLES, 'D_eq': '0'},
    'water-heater': WATER,
    'water-heater-in-a-garage': {**WATER, 'air': 'unheated-space'},
    'water-heater-limited-by-the-air': EXTRACT,
    'water-heater-limited-by-its-waste-water': {**EXTRACT, 'air': 'waste-water'},
    'water-heater-with-enough-waste-water': {**EXTRACT, 'air': 'waste-water', 'Pfou_source_amont_maxi': '1700'},
    'water-heater-without-heat-in-its-waste-water': {**EXTRACT, 'air': 'waste-water', 'Pfou_source_amont_maxi': '0'},
    'slows-down-because-of-its-waste-water': {**SLOWS, 'id_fougen': 'hot-water', 'air': 'waste-water', 'Pfou_source_amont_maxi': '3600', 'Q_req': '2700'},
    'cycles-below-the-limit-of-its-waste-water': {**SLOWS, 'id_fougen': 'hot-water', 'air': 'waste-water', 'Pfou_source_amont_maxi': '3600', 'Q_req': '700'},
    'waste-water-with-hardly-any-heat': {**EXTRACT, 'air': 'waste-water', 'Pfou_source_amont_maxi': '5'},
    'water-heater-with-enough-air': {**EXTRACT, 'Pfou_source_amont_maxi': '1700'},
    'water-heater-that-asks-less-than-the-air-gives': {**EXTRACT, 'Q_req': '600'},
    'water-heater-without-air': {**EXTRACT, 'Pfou_source_amont_maxi': '0'},
    'slows-down-because-of-the-air': {**SLOWS, 'air': 'extract', 'Pfou_source_amont_maxi': '3600', 'Q_req': '5000'},
    'cycles-because-of-the-air': {**SLOWS, 'air': 'extract', 'Pfou_source_amont_maxi': '1200', 'Q_req': '5000'},
    'within-the-limits-of-use': EITHER,
    'air-too-cold': {**EITHER, 'theta_amont': '-8'},
    'water-too-hot': {**EITHER, 'theta_aval': '41'},
    'both-past-the-limits': {**EITHER, 'theta_amont': '-8', 'theta_aval': '41'},
    'air-exactly-at-its-limit': {**EITHER, 'theta_amont': '-7'},
    'water-exactly-at-its-limit': {**EITHER, 'theta_aval': '40'},
    'both-needed-and-only-the-air-too-cold': {**BOTH, 'theta_amont': '-8'},
    'both-needed-and-only-the-water-too-hot': {**BOTH, 'theta_aval': '41'},
    'both-needed-and-both-past-the-limits': {**BOTH, 'theta_amont': '-8', 'theta_aval': '41'},
    'both-needed-and-the-air-exactly-at-its-limit': {**BOTH, 'theta_amont': '-7', 'theta_aval': '41'},
    'both-needed-and-the-water-exactly-at-its-limit': {**BOTH, 'theta_amont': '-8', 'theta_aval': '40'},
    'no-limits-at-any-temperature': {**SLOWS, 'theta_amont': '-8', 'theta_aval': '41'},
    'heating-after-hot-water': AFTER_WATER,
    'heating-after-hot-water-all-the-time-left': {**AFTER_WATER, 'Q_req': '6000'},
    'heating-after-hot-water-cycles': {**AFTER_WATER, 'Q_req': '900'},
    'heating-after-hot-water-on-off': {**ON_OFF, 'R_puis_dispo': '0.75'},
    'heating-after-hot-water-without-demand': {**AFTER_WATER, 'Q_req': '0'},
    'heating-after-hot-water-limited-by-the-air': {**AFTER_WATER, 'air': 'extract', 'Pfou_source_amont_maxi': '3600', 'Q_req': '5000'},
    'cop-below-one': {**ON_OFF, 'Pfou_pc_brut': '1900', 'Q_req': '1900'},
    'cooling-slows-down': COOLS,
    'cooling-cycles-below-the-minimum-load': {**COOLS, 'Q_req': '900'},
    'cooling-at-full-load': {**COOLS, 'Q_req': '4500'},
    'cooling-asked-for-more-than-it-can-give': {**COOLS, 'Q_req': '5200'},
    'cooling-on-off': {**COOLS, 'LRcontmin_util': '1', 'Ccp_util': '1', 'Q_req': '1500'},
    'cooling-without-demand': {**COOLS, 'Q_req': '0'},
    'cooling-out-of-season': {**COOLS, 'en_service': '0', 'Q_req': '0'},
    'cooling-by-three-equal-machines': {**COOLS, 'R_dim': '3', 'Q_req': '6000'},
    'cooling-with-an-eer-below-one': {**COOLS, 'Pfou_pc_brut': '1400', 'Q_req': '1000'},
    'cooling-within-the-limits-of-use': COOLS_EITHER,
    'cooling-too-hot-outside': {**COOLS_EITHER, 'theta_amont': '41'},
    'cooling-room-too-cold': {**COOLS_EITHER, 'theta_aval': '17'},
    'cooling-exactly-at-both-limits': {**COOLS_EITHER, 'theta_amont': '40', 'theta_aval': '18'},
    'cooling-both-needed-and-only-too-hot-outside': {**COOLS_BOTH, 'theta_amont': '41'},
    'cooling-both-needed-and-only-the-room-too-cold': {**COOLS_BOTH, 'theta_aval': '17'},
    'cooling-both-needed-and-both-past-the-limits': {**COOLS_BOTH, 'theta_amont': '41', 'theta_aval': '17'},
    'cooling-ignores-the-limits-of-heating': {**COOLS_EITHER, 'theta_min_am': '40', 'theta_max_av': '20'},
    'heating-ignores-the-limits-of-cooling': {**EITHER, 'theta_max_am': '0', 'theta_min_av': '50'},
    'cooling-limited-by-the-stale-air': {**COOLS, 'air': 'extract', 'Pfou_source_amont_maxi': '2700'},
    'cooling-after-hot-water': COOLS_AFTER_WATER,
    'cooling-after-hot-water-all-the-time-left': {**COOLS_AFTER_WATER, 'Q_req': '2600'},
    'cooling-after-hot-water-without-demand': {**COOLS_AFTER_WATER, 'Q_req': '0'},
    'cooling-after-little-hot-water': {**COOLS_AFTER_WATER, 'R_puis_dispo': '0.99'},
    'cooling-after-hot-water-with-only-the-time-to-change-over': {**COOLS_AFTER_WATER, 'R_puis_dispo': '0.25'},
    'cooling-after-hot-water-with-no-time-left': {**COOLS_AFTER_WATER, 'R_puis_dispo': '0.1'},
    'highest-limits-of-cooling': {**COOLS, 'theta_max_am': '100', 'theta_min_av': '100'},
    'lowest-limits-of-cooling': {**COOLS, 'theta_max_am': '-50', 'theta_min_av': '-50'},
    'refused-no-time-at-all-for-cooling': {**COOLS, 'R_puis_dispo': '0'},
    'refused-limit-of-the-outdoor-air-too-high': {**COOLS, 'theta_max_am': '101'},
    'refused-limit-of-the-outdoor-air-too-low': {**COOLS, 'theta_max_am': '-51'},
    'refused-limit-of-what-is-cooled-too-high': {**COOLS, 'theta_min_av': '101'},
    'refused-limit-of-what-is-cooled-too-low': {**COOLS, 'theta_min_av': '-51'},
    'refused-negative-demand': {**SLOWS, 'Q_req': '-1'},
    'refused-half-called': {**SLOWS, 'en_service': '0.5', 'Q_req': '0'},
    'refused-demand-on-a-machine-that-is-off': {**OFF, 'Q_req': '100'},
    'refused-no-time-left': {**SLOWS, 'R_puis_dispo': '0'},
    'refused-more-than-an-hour': {**SLOWS, 'R_puis_dispo': '1.1'},
    'refused-no-machine': {**SLOWS, 'R_dim': '0'},
    'refused-half-a-machine': {**SLOWS, 'R_dim': '1.5'},
    'refused-no-heat-at-full-load': {**SLOWS, 'Pfou_pc_brut': '0'},
    'refused-negative-limit-of-the-air': {**SLOWS, 'Pfou_source_amont_maxi': '-1'},
    'lowest-limits-of-use': {**SLOWS, 'theta_min_am': '-50', 'theta_max_av': '-50'},
    'highest-limits-of-use': {**SLOWS, 'theta_min_am': '100', 'theta_max_av': '100'},
    'refused-limit-of-the-air-too-low': {**SLOWS, 'theta_min_am': '-51'},
    'refused-limit-of-the-air-too-high': {**SLOWS, 'theta_min_am': '101'},
    'refused-limit-of-the-water-too-low': {**SLOWS, 'theta_max_av': '-51'},
    'refused-limit-of-the-water-too-high': {**SLOWS, 'theta_max_av': '101'},
    'refused-negative-power-at-rest': {**SLOWS, 'W_aux_0': '-1'},
    'refused-no-power-for-the-compressor': {**SLOWS, 'Pabs_pc': '50', 'Ccp_util': '0.3'},
    'refused-negative-lost-time': {**SLOWS, 'D_eq': '-0.5'},
    'refused-no-running-time': {**SLOWS, 'D_fou0': '0'},
    'refused-minimum-load-of-0': {**SLOWS, 'LRcontmin_util': '0'},
    'refused-minimum-load-above-1': {**SLOWS, 'LRcontmin_util': '1.1'},
    'refused-no-heat-at-the-minimum-load': {**SLOWS, 'Ccp_util': '0'},
    'refused-less-power-at-the-minimum-load-than-at-rest': {**SLOWS, 'Ccp_util': '2', 'W_aux_0': '401'},
    'refused-the-same-power-at-the-minimum-load-as-at-rest': {**SLOWS, 'Ccp_util': '2', 'W_aux_0': '400'},
}

AT_THE_LIMIT = {
    'regime: LR_ref >= LRcontmin_util -> LR_ref > LRcontmin_util': 'Both regimes give the same at the minimum load.',
    'domain: Pabs_pc > W_aux_0 -> Pabs_pc >= W_aux_0': 'Refused either way: the COP of the compressor divides by the difference.',
    'domain: LRcontmin_util > 0 -> LRcontmin_util >= 0': 'Refused either way: the last rule asks for more than 0 at the minimum load.',
    'domain: LRcontmin_util * Pabs_pc > Ccp_util * W_aux_0 -> LRcontmin_util * Pabs_pc >= Ccp_util * W_aux_0': 'Refused either way: Eq. 1307 divides by the difference.',
}
