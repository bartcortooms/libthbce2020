from samples import pick

HOUSE = {
    'id_fougen': 'heating', 'services': 'heating-and-hot-water', 'Q_req': '9000', 'en_service': '1', 'R_puis_dispo': '1', 'Aut_ch': '1', 'R_dim': '1', 'theta_amont': '2', 'theta_aval': '40', 'theta_amb': '15',
    'GUE_pc': '1.2', 'Pgazcons_pc': '15000', 'Paux_pc': '750', 'Pfou_pc_brut': '18000', 'GUE_pivot': '1.25',
    'Lim_Theta': 'none', 'Theta_min_am': '0', 'Theta_max_av': '0', 'Theta_max_am': '0', 'Theta_min_av': '0',
    'LRcontmin_util': '0.6', 'Ccp_util': '0.9', 'Paux0': '30', 'Pertes40': '900', 'Rdtcomb': '0.8', 'D_eq': '0.5', 'D_fou0': '19',
}
COOLING = {**HOUSE, 'id_fougen': 'cooling', 'Q_req': '4000', 'theta_amont': '31', 'theta_aval': '10', 'theta_amb': '26',
           'GUE_pc': '0.6', 'Pfou_pc_brut': '9000', 'GUE_pivot': '0.56', 'D_fou0': '6'}
HOT_WATER = {**HOUSE, 'id_fougen': 'hot-water', 'Q_req': '3000', 'theta_aval': '55', 'GUE_pc': '1', 'Pfou_pc_brut': '15000', 'GUE_pivot': '0.9',
             'LRcontmin_util': '0.65', 'Ccp_util': '0.75', 'D_eq': '2.1', 'D_fou0': '26'}
ON_OFF = {**HOUSE, 'LRcontmin_util': '1', 'Ccp_util': '1'}
LIMITS = {**HOUSE, 'Theta_min_am': '-7', 'Theta_max_av': '50'}
COOLING_LIMITS = {**COOLING, 'Theta_max_am': '40', 'Theta_min_av': '7'}


def draw(rng):
    use = rng.choice(['heating', 'cooling', 'hot-water'])
    gue, gas = pick(rng, 0.45, 1.8, 2), pick(rng, 5000, 40000, 0)
    full = round(float(gue) * float(gas), 2)
    machines, free = rng.choice([1, 1, 1, 2, 5]), rng.choice(['1', '1', '1', pick(rng, 0.05, 1, 2)])
    called = rng.choice(['1'] * 9 + ['0'])
    asked = pick(rng, 0, 1.25 * full * machines * float(free), 0) if called == '1' and rng.random() < 0.9 else '0'
    lowest = rng.choice(['1', pick(rng, 0.2, 0.95, 2), pick(rng, 0.2, 0.95, 2)])
    return {
        'id_fougen': use, 'services': rng.choice(['hot-water-only', 'heating-and-hot-water', 'heating-and-hot-water']), 'Q_req': asked, 'en_service': called, 'R_puis_dispo': free, 'Aut_ch': rng.choice(['0', '1']), 'R_dim': str(machines), 'theta_amont': pick(rng, -15, 45), 'theta_aval': pick(rng, 4, 65),
        'theta_amb': pick(rng, -10, 30), 'GUE_pc': gue, 'Pgazcons_pc': gas, 'Paux_pc': pick(rng, 100, 1500, 0), 'Pfou_pc_brut': str(full),
        'GUE_pivot': pick(rng, 0.5, 1.6, 2), 'Lim_Theta': rng.choice(['none', 'none', 'either', 'both']), 'Theta_min_am': pick(rng, -20, 10), 'Theta_max_av': pick(rng, 35, 65),
        'Theta_max_am': pick(rng, 25, 45), 'Theta_min_av': pick(rng, 4, 15), 'LRcontmin_util': lowest, 'Ccp_util': '1' if lowest == '1' else pick(rng, 0.7, 1.2, 2),
        'Paux0': pick(rng, 0, 300, 0), 'Pertes40': pick(rng, 200, 5500, 0), 'Rdtcomb': pick(rng, 0.7, 1.05, 2), 'D_eq': rng.choice(['0.5', '1.3', '1.5', '2.1', '2.9']),
        'D_fou0': rng.choice(['32', '19', '6', '2', '26']),
    }


NAMED = {
    'heating-below-the-lowest-load': HOUSE,
    'heating-without-stops': {**HOUSE, 'Q_req': '14000'},
    'heating-at-the-lowest-load': {**HOUSE, 'Q_req': '10800'},
    'heating-just-below-the-lowest-load': {**HOUSE, 'Q_req': '10799'},
    'heating-at-full-load': {**HOUSE, 'Q_req': '18000'},
    'heating-asked-for-too-much': {**HOUSE, 'Q_req': '21000'},
    'heating-asked-for-almost-nothing': {**HOUSE, 'Q_req': '10'},
    'heating-at-rest': {**HOUSE, 'Q_req': '0'},
    'heating-in-frost': {**HOUSE, 'Q_req': '9000', 'GUE_pc': '0.8', 'Pfou_pc_brut': '12000'},
    'on-off-half-load': ON_OFF,
    'on-off-full-load': {**ON_OFF, 'Q_req': '18000'},
    'on-off-at-rest': {**ON_OFF, 'Q_req': '0'},
    'better-at-part-load': {**HOUSE, 'Q_req': '12000', 'Ccp_util': '1.1'},
    'hot-water': HOT_WATER,
    'hot-water-full-load': {**HOT_WATER, 'Q_req': '15000'},
    'hot-water-outside-the-heating-season': {**HOT_WATER, 'Aut_ch': '0'},
    'hot-water-at-rest': {**HOT_WATER, 'Q_req': '0'},
    'hot-water-at-rest-outside-the-heating-season': {**HOT_WATER, 'Q_req': '0', 'Aut_ch': '0'},
    'hot-water-of-a-machine-for-that-alone': {**HOT_WATER, 'services': 'hot-water-only'},
    'hot-water-at-rest-of-a-machine-for-that-alone': {**HOT_WATER, 'Q_req': '0', 'services': 'hot-water-only'},
    'hot-water-alone-outside-the-heating-season': {**HOT_WATER, 'services': 'hot-water-only', 'Aut_ch': '0'},
    'hot-water-without-stops': {**HOT_WATER, 'Q_req': '12000'},
    'hot-water-on-off': {**HOT_WATER, 'LRcontmin_util': '1', 'Ccp_util': '1'},
    'hot-water-more-electricity-at-rest': {**HOT_WATER, 'Paux0': '900'},
    'cooling': COOLING,
    'cooling-without-stops': {**COOLING, 'Q_req': '7000'},
    'cooling-at-rest': {**COOLING, 'Q_req': '0'},
    'switched-off-in-summer': {**HOUSE, 'Q_req': '0', 'en_service': '0'},
    'three-machines': {**HOUSE, 'Q_req': '27000', 'R_dim': '3'},
    'after-hot-water': {**HOUSE, 'R_puis_dispo': '0.4'},
    'after-hot-water-little-demand': {**HOUSE, 'Q_req': '2000', 'R_puis_dispo': '0.4'},
    'after-hot-water-at-rest': {**HOUSE, 'Q_req': '0', 'R_puis_dispo': '0.4'},
    'cooling-after-hot-water': {**COOLING, 'R_puis_dispo': '0.7'},
    'within-its-limits': {**LIMITS, 'Lim_Theta': 'either'},
    'exactly-at-its-limits': {**LIMITS, 'Lim_Theta': 'either', 'theta_amont': '-7', 'theta_aval': '50'},
    'source-too-cold': {**LIMITS, 'Lim_Theta': 'either', 'theta_amont': '-8'},
    'water-too-hot': {**LIMITS, 'Lim_Theta': 'either', 'theta_aval': '51'},
    'one-of-two-limits-passed': {**LIMITS, 'Lim_Theta': 'both', 'theta_amont': '-8'},
    'both-limits-passed': {**LIMITS, 'Lim_Theta': 'both', 'theta_amont': '-8', 'theta_aval': '51'},
    'cooling-exactly-at-its-limits': {**COOLING_LIMITS, 'Lim_Theta': 'either', 'theta_amont': '40', 'theta_aval': '7'},
    'too-hot-to-cool': {**COOLING_LIMITS, 'Lim_Theta': 'either', 'theta_amont': '41'},
    'water-too-cold-to-cool': {**COOLING_LIMITS, 'Lim_Theta': 'either', 'theta_aval': '6'},
    'cooling-one-of-two-limits-passed': {**COOLING_LIMITS, 'Lim_Theta': 'both', 'theta_aval': '6'},
    'cooling-both-limits-passed': {**COOLING_LIMITS, 'Lim_Theta': 'both', 'theta_amont': '41', 'theta_aval': '6'},
    'more-electricity-at-rest-than-at-work': {**HOUSE, 'Paux0': '900'},
    'more-electricity-at-rest-without-stops': {**HOUSE, 'Q_req': '14000', 'Paux0': '900'},
    'refused-half-an-indicator': {**HOUSE, 'Aut_ch': '0.5'},
    'no-electricity': {**HOUSE, 'Paux_pc': '0', 'Paux0': '0'},
    'no-losses-and-no-lost-time': {**HOUSE, 'Pertes40': '0', 'D_eq': '0'},
    'air-as-hot-as-the-machine': {**HOUSE, 'theta_amb': '60'},
    'refused-negative-demand': {**HOUSE, 'Q_req': '-1'},
    'refused-demand-while-switched-off': {**HOUSE, 'en_service': '0'},
    'refused-half-in-service': {**HOUSE, 'en_service': '0.5'},
    'refused-no-time-left': {**HOUSE, 'R_puis_dispo': '0'},
    'refused-more-than-an-hour': {**HOUSE, 'R_puis_dispo': '1.1'},
    'refused-no-machine': {**HOUSE, 'R_dim': '0'},
    'refused-half-a-machine': {**HOUSE, 'R_dim': '1.5'},
    'refused-no-gas': {**HOUSE, 'Pgazcons_pc': '0', 'Pfou_pc_brut': '0'},
    'refused-gue-of-0': {**HOUSE, 'GUE_pc': '0', 'Pfou_pc_brut': '0'},
    'refused-gue-of-0-at-the-pivot': {**HOUSE, 'GUE_pivot': '0'},
    'refused-heat-of-another-hour': {**HOUSE, 'Pfou_pc_brut': '18100'},
    'refused-negative-electricity': {**HOUSE, 'Paux_pc': '-1'},
    'refused-negative-electricity-at-rest': {**HOUSE, 'Paux0': '-1'},
    'refused-lowest-load-of-0': {**HOUSE, 'LRcontmin_util': '0'},
    'refused-lowest-load-above-1': {**HOUSE, 'LRcontmin_util': '1.1'},
    'refused-ccp-of-0': {**HOUSE, 'Ccp_util': '0'},
    'refused-ccp-of-0-away-from-the-pivot': {**HOUSE, 'Ccp_util': '0', 'GUE_pc': '1.3', 'Pfou_pc_brut': '19500'},
    'refused-slope-that-reaches-0': {**HOUSE, 'GUE_pc': '0.4', 'Pfou_pc_brut': '6000', 'Ccp_util': '0.6'},
    'refused-negative-losses': {**HOUSE, 'Pertes40': '-1'},
    'refused-efficiency-of-0': {**HOUSE, 'Rdtcomb': '0'},
    'refused-air-hotter-than-the-machine': {**HOUSE, 'theta_amb': '61'},
    'refused-negative-lost-time': {**HOUSE, 'D_eq': '-1'},
    'refused-no-running-time': {**HOUSE, 'D_fou0': '0'},
}

DIVIDES = 'refused either way: an equation divides by it'
AT_THE_LIMIT = {
    'regime: LRcontmin_util < 1 -> LRcontmin_util <= 1': 'the lowest load is then full load, where both regimes give the same gas',
    'regime: Pfou_LR >= Pfou_pc_brut * LRcontmin_util -> Pfou_LR > Pfou_pc_brut * LRcontmin_util': 'the two regimes meet at the lowest load without stops',
    'domain: R_puis_dispo > 0 -> R_puis_dispo >= 0': DIVIDES,
    'domain: GUE_pc > 0 -> GUE_pc >= 0': DIVIDES,
    'domain: Pgazcons_pc > 0 -> Pgazcons_pc >= 0': DIVIDES,
    'domain: abs(Pfou_pc_brut - GUE_pc * Pgazcons_pc) <= Pfou_pc_brut / 10 ** 9 -> abs(Pfou_pc_brut - GUE_pc * Pgazcons_pc) < Pfou_pc_brut / 10 ** 9': 'the margin is for rounding, and its exact end has no meaning',
    'domain: LRcontmin_util > 0 -> LRcontmin_util >= 0': DIVIDES,
    'domain: CCP_contmin > 0 -> CCP_contmin >= 0': DIVIDES,
    'domain: Rdtcomb > 0 -> Rdtcomb >= 0': DIVIDES,
    'domain: D_fou0 > 0 -> D_fou0 >= 0': DIVIDES,
}
