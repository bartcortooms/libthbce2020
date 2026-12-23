from samples import pick

LOADS = ['0.05', '0.1', '0.25', '0.5', '0.75', '1']


def draw(rng):
    case = rng.choice(['aucun', 'europeen', 'courbe', 'courbe'])
    nominal = pick(rng, 800, 6000, 0)
    known = rng.choice(['yes', 'yes', 'no'])
    panels, peak = rng.choice(['6', '8', '14']), pick(rng, 200, 420, 0)
    size = float(nominal) if known == 'yes' else 0.8 * float(panels) * float(peak)
    curve = {'X_i': LOADS, 'eta_i': [pick(rng, 0.6, 0.88, 3), pick(rng, 0.8, 0.93, 3)] + [pick(rng, 0.92, 0.975, 3) for _ in range(4)]}
    if rng.random() < 0.4:
        curve = {'X_i': [*LOADS, rng.choice(['0.3', '1.1'])], 'eta_i': [*curve['eta_i'], pick(rng, 0.92, 0.975, 3)]}
    return {'P_PV': rng.choice(['0', str(round(size * rng.uniform(0, 0.2), 1)), str(round(size * rng.uniform(0.2, 1), 1)), str(round(size * rng.uniform(0.9, 1.1), 1)), str(round(size * rng.uniform(1.1, 1.25), 1))]),
            'N': panels, 'Pc': peak, 'P_ACNOM_connue': known, 'P_ACNOM_saisie': nominal, 'cas_rendement': case,
            'eta_EU': pick(rng, 0.85, 0.98, 3), **(curve if case == 'courbe' else {'X_i': [], 'eta_i': []})}


PLAIN = {'P_PV': '1500', 'N': '8', 'Pc': '400', 'P_ACNOM_connue': 'yes', 'P_ACNOM_saisie': '3000', 'cas_rendement': 'aucun', 'eta_EU': '0', 'X_i': [], 'eta_i': []}
EUROPEAN = {**PLAIN, 'cas_rendement': 'europeen', 'eta_EU': '0.96'}
CURVE = {**PLAIN, 'cas_rendement': 'courbe', 'X_i': LOADS, 'eta_i': ['0.8', '0.89', '0.945', '0.96', '0.958', '0.95']}


def without(place):
    return {**CURVE, 'X_i': LOADS[:place] + LOADS[place + 1:], 'eta_i': ['0.9'] * 5}


# Cases chosen for a reason. The name says which.
NAMED = {
    'nothing-known-about-the-efficiency': PLAIN,
    'night': {**PLAIN, 'P_PV': '0'},
    'small-load': {**PLAIN, 'P_PV': '300'},
    'load-of-one-fifth': {**PLAIN, 'P_PV': '600'},
    'european-efficiency': EUROPEAN,
    'european-efficiency-with-a-small-load': {**EUROPEAN, 'P_PV': '150'},
    'european-efficiency-above-the-nominal-power': {**EUROPEAN, 'P_PV': '3300'},
    'unknown-nominal-power': {**PLAIN, 'P_ACNOM_connue': 'no', 'P_ACNOM_saisie': '0'},
    'unknown-nominal-power-in-full-sun': {**PLAIN, 'P_PV': '2950', 'P_ACNOM_connue': 'no', 'P_ACNOM_saisie': '0'},
    # With these numbers floating-point arithmetic stays at the limit, however the comparison is written. 1.15 * 3000 falls below 3450.
    'exactly-fifteen-percent-too-much': {**PLAIN, 'P_PV': '2875', 'P_ACNOM_saisie': '2500'},
    'just-below-the-limit': {**PLAIN, 'P_PV': '3449'},
    'switched-off': {**PLAIN, 'P_PV': '3451'},
    'far-too-much-power': {**CURVE, 'P_PV': '9000'},
    'whole-curve': {**CURVE, 'P_PV': '1200'},
    'whole-curve-at-one-of-its-points': CURVE,
    'whole-curve-before-its-first-point': {**CURVE, 'P_PV': '90'},
    'whole-curve-between-the-first-two-points': {**CURVE, 'P_PV': '210'},
    'whole-curve-at-the-nominal-power': {**CURVE, 'P_PV': '3000'},
    'whole-curve-above-the-nominal-power': {**CURVE, 'P_PV': '3300'},
    'whole-curve-without-light': {**CURVE, 'P_PV': '0'},
    'curve-in-another-order': {**CURVE, 'P_PV': '1200', 'X_i': LOADS[::-1], 'eta_i': CURVE['eta_i'][::-1]},
    'curve-with-more-points': {**CURVE, 'P_PV': '1000', 'X_i': [*LOADS, '0.3', '1.1'], 'eta_i': [*CURVE['eta_i'], '0.97', '0.94']},
    'curve-with-a-point-above-the-nominal-power': {**CURVE, 'P_PV': '3150', 'X_i': [*LOADS, '1.1'], 'eta_i': [*CURVE['eta_i'], '0.94']},
    'curve-close-to-the-nominal-power': {**CURVE, 'P_PV': '2850'},
    'curve-that-reaches-nothing-and-everything': {**CURVE, 'P_PV': '1200', 'eta_i': ['0', '0.89', '0.945', '1', '0.958', '0.95']},
    'inverter-without-loss': {**EUROPEAN, 'eta_EU': '1'},
    'panels-without-power': {**PLAIN, 'P_PV': '0', 'Pc': '0'},
    'curve-that-passes-one-when-switched-off': {**CURVE, 'P_PV': '9000', 'eta_i': ['0.8', '0.89', '0.9', '0.9', '0.9', '0.99']},
    'refused-curve-that-passes-one': {**CURVE, 'P_PV': '3400', 'eta_i': ['0.8', '0.89', '0.9', '0.9', '0.9', '0.99']},
    'refused-curve-that-falls-below-zero': {**CURVE, 'P_PV': '3400', 'eta_i': ['0.8', '0.89', '0.9', '0.9', '0.9', '0.1']},
    'refused-curve-without-the-load-0.05': without(0),
    'refused-curve-without-the-load-0.1': without(1),
    'refused-curve-without-the-load-0.25': without(2),
    'refused-curve-without-the-load-0.5': without(3),
    'refused-curve-without-the-load-0.75': without(4),
    'refused-curve-without-the-load-1': without(5),
    'refused-two-points-at-one-load': {**CURVE, 'X_i': [*LOADS, '0.5'], 'eta_i': [*CURVE['eta_i'], '0.9']},
    'refused-two-extra-points-above-the-load': {**CURVE, 'P_PV': '800', 'X_i': [*LOADS, '0.3', '0.3'], 'eta_i': [*CURVE['eta_i'], '0.9', '0.95']},
    'refused-two-extra-points-below-the-load': {**CURVE, 'P_PV': '1000', 'X_i': [*LOADS, '0.3', '0.3'], 'eta_i': [*CURVE['eta_i'], '0.9', '0.95']},
    'refused-point-without-load': {**CURVE, 'X_i': ['0', *LOADS], 'eta_i': ['0', *CURVE['eta_i']]},
    'refused-point-above-one': {**CURVE, 'eta_i': ['0.8', '0.89', '0.945', '0.96', '0.958', '1.01']},
    'refused-point-below-zero': {**CURVE, 'eta_i': ['-0.1', '0.89', '0.945', '0.96', '0.958', '0.95']},
    'refused-european-efficiency-above-one': {**EUROPEAN, 'eta_EU': '1.01'},
    'refused-european-efficiency-below-zero': {**EUROPEAN, 'eta_EU': '-0.1'},
    'refused-inverter-without-power': {**PLAIN, 'P_ACNOM_saisie': '0'},
    'refused-negative-nominal-power': {**PLAIN, 'P_ACNOM_connue': 'no', 'P_ACNOM_saisie': '-1'},
    'refused-negative-power': {**PLAIN, 'P_PV': '-10'},
    'refused-negative-peak-power': {**PLAIN, 'Pc': '-1'},
    'refused-no-panels': {**PLAIN, 'N': '0'},
    'refused-half-a-panel': {**PLAIN, 'N': '7.5'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'X_haut: X >= X_dernier -> X > X_dernier': 'At the last point both lines give its value.',
    'X_haut: X_i > X -> X_i >= X': 'At a point both lines give its value.',
    'domain: P_ACNOM > 0 -> P_ACNOM >= 0': 'Refused either way: the load is divided by it.',
}
