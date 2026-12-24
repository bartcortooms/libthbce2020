from samples import pick

UNIT = ('Nb_echangeurs', 'Nb_relies', 'Nb_non_relies', 'valeur_eps', 'eps_saisie', 'C_trans', 'L_evac_vc', 'L_evac_vnc')
SOURCES = ('certified', 'justified', 'declared', 'default')


def units(*rows):
    return {name: list(column) for name, column in zip(UNIT, zip(*rows))}


def draw(rng):
    rows = []
    for _ in range(rng.choice([1, 1, 2, 3])):
        pipe = rng.random() > 0.3
        rows.append((str(rng.choice([1, 1, 1, 2, 5])), str(rng.choice([1, 1, 2, 3, 0])), str(rng.choice([0, 0, 1, 2])), rng.choice(SOURCES),
                     pick(rng, 0.05, 0.8, 2), pick(rng, 0.7, 1, 2), pick(rng, 0, 15) if pipe else '0', pick(rng, 0, 15) if pipe else '0'))
    water = '0' if rng.random() < 0.08 else pick(rng, 1, rng.choice([80, 1500]))
    others = rng.random() < 0.3
    return {
        'T_position': rng.choice(['taps-and-heater', 'heater', 'taps', 'taps']), 'V_uw_em': water,
        'V_uw_gr': str(float(water) + rng.randint(1, 90)) if others else water, 'Nb_autres_emetteurs': str(rng.randint(1, 3)) if others else '0',
        'Rat_douches_bains': rng.choice(['80', '80', '50']), 'theta_cw': pick(rng, 4, 22), 'theta_ext': pick(rng, -15, 38), **units(*rows),
        'theta_2nd_e': rng.choice(['53', '53', pick(rng, 45, 65)]),
        'theta_ec_previous': pick(rng, 26, 40) if rng.random() < 0.4 else pick(rng, 45, 75),
    }


HOUSE = {
    'T_position': 'taps-and-heater', 'V_uw_em': '40', 'V_uw_gr': '40', 'Nb_autres_emetteurs': '0', 'Rat_douches_bains': '80', 'theta_cw': '10', 'theta_ext': '5',
    **units(('1', '1', '0', 'certified', '0.5', '0.9', '0', '0')), 'theta_2nd_e': '53', 'theta_ec_previous': '55',
}
TWO_SHOWERS = {**HOUSE, 'V_uw_em': '60', 'V_uw_gr': '60', **units(('1', '1', '1', 'certified', '0.5', '0.9', '2', '3'))}
FLATS = {**HOUSE, 'V_uw_em': '1000', 'V_uw_gr': '1000',
         **units(('10', '1', '0', 'justified', '0.5', '0.9', '1', '0'), ('4', '3', '2', 'declared', '0.3', '0.8', '6', '4'))}
# Volumes on the edge of a whole number of showers of 39.84 L, in a building where all hot water is for showers.
EDGE = {**HOUSE, 'Rat_douches_bains': '100', **units(('1', '1', '1', 'certified', '0.5', '0.9', '0', '0'))}


def source(name, eps):
    return units(('1', '1', '0', name, eps, '0.9', '0', '0'))


# Cases chosen for a reason. The name says which.
NAMED = {
    'house-with-one-shower-to-taps-and-heater': HOUSE,
    'house-with-one-shower-to-the-heater': {**HOUSE, 'T_position': 'heater'},
    'house-with-one-shower-to-the-taps': {**HOUSE, 'T_position': 'taps'},
    'one-of-two-showers-to-taps-and-heater': TWO_SHOWERS,
    'one-of-two-showers-to-the-heater': {**TWO_SHOWERS, 'T_position': 'heater'},
    'one-of-two-showers-to-the-taps': {**TWO_SHOWERS, 'T_position': 'taps'},
    'justified-efficiency': {**HOUSE, **source('justified', '0.5')},
    'declared-efficiency-above-the-limit': {**HOUSE, **source('declared', '0.5')},
    'declared-efficiency-below-the-limit': {**HOUSE, **source('declared', '0.1')},
    'default-efficiency': {**HOUSE, **source('default', '0')},
    'exchanger-that-recovers-nothing': {**HOUSE, 'T_position': 'taps', **source('certified', '0')},
    'two-kinds-of-units-to-taps-and-heater': FLATS,
    'two-kinds-of-units-to-the-heater': {**FLATS, 'T_position': 'heater'},
    'two-kinds-of-units-to-the-taps': {**FLATS, 'T_position': 'taps'},
    'second-emitter-in-the-group': {**HOUSE, 'V_uw_gr': '70', 'Nb_autres_emetteurs': '2'},
    'hour-without-water': {**HOUSE, 'V_uw_em': '0', 'V_uw_gr': '0'},
    'no-water-for-showers': {**HOUSE, 'Rat_douches_bains': '0'},
    'only-showers-without-exchanger': {**HOUSE, **units(('1', '0', '2', 'certified', '0.5', '0.9', '0', '0'))},
    'no-exchanger-of-one-kind': {**HOUSE, **units(('1', '1', '0', 'certified', '0.5', '0.9', '0', '0'), ('0', '1', '1', 'default', '0', '0', '0', '0'))},
    'exactly-one-shower-each': {**EDGE, 'V_uw_em': '79.68', 'V_uw_gr': '79.68'},
    'just-more-than-one-shower-each': {**EDGE, 'V_uw_em': '79.8', 'V_uw_gr': '79.8'},
    'exactly-two-showers-each': {**EDGE, 'V_uw_em': '159.36', 'V_uw_gr': '159.36'},
    'tank-below-40-degrees-to-the-taps': {**HOUSE, 'T_position': 'taps', 'theta_ec_previous': '32'},
    'tank-at-40-degrees-to-the-taps': {**HOUSE, 'T_position': 'taps', 'theta_ec_previous': '40'},
    'tank-below-40-degrees-to-the-heater': {**HOUSE, 'T_position': 'heater', 'theta_ec_previous': '32'},
    'tank-below-40-degrees-to-taps-and-heater': {**HOUSE, 'theta_ec_previous': '32'},
    'tank-just-below-40-degrees-to-the-taps': {**HOUSE, 'T_position': 'taps', 'theta_ec_previous': '39'},
    # Preheated by the full amount, the water would have 22 °C. Both tanks are colder.
    'very-cool-tank-to-the-taps': {**HOUSE, 'T_position': 'taps', 'theta_ec_previous': '15'},
    'tank-hardly-warmer-than-the-cold-water-to-the-taps': {**HOUSE, 'T_position': 'taps', 'theta_ec_previous': '10.5'},
    'cool-tank-and-perfect-exchanger-to-the-taps': {**HOUSE, 'T_position': 'taps', 'theta_ec_previous': '30', **units(('1', '1', '0', 'certified', '1', '1', '0', '0'))},
    'offices': {**HOUSE, 'Rat_douches_bains': '50'},
    'water-of-40-degrees-at-the-taps': {**HOUSE, 'theta_2nd_e': '40'},
    'tank-colder-than-the-preheated-water-to-the-heater': {**HOUSE, 'T_position': 'heater', 'theta_ec_previous': '15'},
    'drain-warmed-by-the-air': {**HOUSE, 'theta_ext': '39', **units(('1', '1', '0', 'certified', '0.5', '0.9', '0', '20'))},
    'long-drain-in-the-cold': {**HOUSE, 'theta_ext': '-10', **units(('1', '1', '0', 'certified', '0.5', '0.9', '0', '100'))},
    'perfect-exchanger': {**HOUSE, 'T_position': 'taps', **units(('1', '1', '0', 'certified', '1', '1', '0', '0'))},
    # 200 m outside: F_am = 0.4, so the water reaches the exchanger at 37 − 0.6 × (37 − 7) = 19 °C.
    'waste-water-as-cold-as-the-cold-water': {**HOUSE, 'theta_cw': '19', 'theta_ext': '7', **units(('1', '1', '0', 'certified', '0.5', '0.9', '0', '200'))},
    'drain-that-loses-the-whole-difference': {**HOUSE, **units(('1', '1', '0', 'certified', '0.5', '0.9', '625', '0'))},
    'refused-negative-volume': {**HOUSE, 'V_uw_em': '-1'},
    'refused-more-water-than-the-group': {**HOUSE, 'V_uw_gr': '39'},
    'refused-negative-number-elsewhere': {**HOUSE, 'Nb_autres_emetteurs': '-1'},
    'refused-share-above-100': {**HOUSE, 'Rat_douches_bains': '101'},
    'refused-negative-share': {**HOUSE, 'Rat_douches_bains': '-1'},
    'refused-negative-number-of-exchangers': {**HOUSE, **units(('-1', '1', '0', 'certified', '0.5', '0.9', '0', '0'))},
    'refused-efficiency-above-1': {**HOUSE, **source('certified', '1.1')},
    'refused-negative-efficiency': {**HOUSE, **source('certified', '-0.1')},
    'refused-transient-factor-above-1': {**HOUSE, **units(('1', '1', '0', 'certified', '0.5', '1.1', '0', '0'))},
    'refused-negative-transient-factor': {**HOUSE, **units(('1', '1', '0', 'certified', '0.5', '-0.1', '0', '0'))},
    'refused-negative-length': {**HOUSE, **units(('1', '1', '0', 'certified', '0.5', '0.9', '-1', '2'))},
    'refused-no-shower': {**HOUSE, **units(('1', '0', '0', 'certified', '0.5', '0.9', '0', '0'))},
    'refused-drain-that-loses-more-than-all': {**HOUSE, **units(('1', '1', '0', 'certified', '0.5', '0.9', '0', '400'))},
    'refused-waste-water-colder-than-the-cold-water': {**HOUSE, 'theta_cw': '20', 'theta_ext': '-10', **units(('1', '1', '0', 'certified', '0.5', '0.9', '0', '200'))},
    'refused-waste-water-heated-to-40-degrees': {**HOUSE, 'theta_ext': '47', **units(('1', '1', '0', 'certified', '0.5', '0.9', '0', '100'))},
    'refused-hot-water-as-cold-as-the-cold-water': {**HOUSE, 'theta_ec_previous': '10'},
    'refused-lukewarm-water-at-the-taps': {**HOUSE, 'theta_2nd_e': '39'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'debit_ef: theta_ec_previous > theta_uw -> theta_ec_previous >= theta_uw': 'No cold water is mixed in at 40 °C: the share is 0 either way.',
    'theta_ep_boucle: theta_ec_previous >= theta_uw -> theta_ec_previous > theta_uw': 'Both lines give the same at 40 °C: the root is then 40 less the preheated temperature.',
    'domain: Nb_total > 0 -> Nb_total >= 0': 'Refused either way: the water is divided by it.',
}
