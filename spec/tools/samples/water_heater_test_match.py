from samples import pick


def draw(rng):
    t, p, cop = rng.uniform(3, 15), rng.uniform(15, 70), rng.uniform(1.8, 4)
    near = rng.choice([0.00003, 0.001, 0.1])
    length, heat = rng.randint(24, 40), rng.uniform(2000, 24000)

    def about(value, digits):
        return str(round(value * (1 + rng.uniform(-near, near)), digits))
    return {
        't_h': str(round(t, 4)), 'P_es_essai': str(round(p, 4)), 'COP_DHW': str(round(cop, 5)),
        'UA_S': rng.choice([pick(rng, 0.8, 3, 3)] * 9 + ['-0.2']), 'Val_COP_pivot': rng.choice([pick(rng, 2, 4.5, 3)] * 9 + ['-1.5']),
        'Val_Pabs_pivot': rng.choice([pick(rng, 0.2, 0.9, 3)] * 9 + ['-0.1']), 'etape_finale': rng.choice(['F'] * 6 + ['failed']),
        'Nbh_fonct': about(t, 6), 'P_es': about(p, 6), 'Duree_E': str(length), 'Q_TC': str(round(heat, 2)), 'W_TC': about(heat / cop + (length - 24) * p, 4),
    }


# 11600 / (4128 - 4 * 32) = 2.9
SAME = {'t_h': '6.5', 'P_es_essai': '32', 'COP_DHW': '2.9', 'UA_S': '2.1', 'Val_COP_pivot': '3.2', 'Val_Pabs_pivot': '0.38', 'etape_finale': 'F',
        'Nbh_fonct': '6.5', 'P_es': '32', 'Duree_E': '28', 'Q_TC': '11600', 'W_TC': '4128'}

NAMED = {
    'same-results': SAME,
    'three-errors': {**SAME, 'Nbh_fonct': '6.63', 'P_es': '30.4', 'W_TC': '4000'},
    'error-of-the-time-only': {**SAME, 'Nbh_fonct': '5.2'},
    'error-of-the-power-only': {**SAME, 'P_es': '33.6', 'W_TC': '4134.4'},
    'error-of-the-cop-only': {**SAME, 'Q_TC': '11000'},
    'just-close-enough': {**SAME, 'Nbh_fonct': '6.50064'},
    'exactly-at-the-limit': {**SAME, 'Nbh_fonct': '6.50065'},
    'just-too-far': {**SAME, 'Nbh_fonct': '6.50066'},
    'no-wait-after-24-hours': {**SAME, 'Duree_E': '24', 'W_TC': '4000'},
    'time-of-48-hours': {**SAME, 't_h': '48', 'Nbh_fonct': '47'},
    'test-was-given-up': {**SAME, 'etape_finale': 'failed', 'Duree_E': '0', 'Q_TC': '0', 'W_TC': '0', 'P_es': '0'},
    'negative-loss': {**SAME, 'UA_S': '-0.1'},
    'negative-cop': {**SAME, 'Val_COP_pivot': '-0.1'},
    'negative-power': {**SAME, 'Val_Pabs_pivot': '-0.1'},
    'loss-of-zero-is-not-negative': {**SAME, 'UA_S': '0'},
    'cop-of-zero-is-not-negative': {**SAME, 'Val_COP_pivot': '0'},
    'power-of-zero-is-not-negative': {**SAME, 'Val_Pabs_pivot': '0'},
    'negative-loss-without-a-day': {**SAME, 'UA_S': '-0.1', 'Duree_E': '0', 'Q_TC': '0', 'W_TC': '0'},
    'refused-time-above-48-hours': {**SAME, 't_h': '48.1'},
    'refused-no-time': {**SAME, 't_h': '0'},
    'refused-no-power': {**SAME, 'P_es_essai': '0'},
    'refused-no-cop': {**SAME, 'COP_DHW': '0'},
    'refused-negative-time': {**SAME, 'Nbh_fonct': '-1'},
    'refused-negative-mean-power': {**SAME, 'P_es': '-1'},
    'refused-negative-heat': {**SAME, 'Q_TC': '-1'},
    'refused-negative-electricity': {**SAME, 'W_TC': '-1', 'P_es': '0'},
    'refused-less-than-a-day': {**SAME, 'Duree_E': '23'},
    'refused-no-electricity-in-a-day': {**SAME, 'W_TC': '128'},
}

AT_THE_LIMIT = {
    'domain: t_h > 0 -> t_h >= 0': 'Refused either way: the error divides by the measured time.',
    'domain: P_es_essai > 0 -> P_es_essai >= 0': 'Refused either way: the error divides by the measured power.',
    'domain: COP_DHW > 0 -> COP_DHW >= 0': 'Refused either way: the error divides by the measured COP.',
    'domain: W_TC + (duree_jour - Duree_E) * P_es > 0 -> W_TC + (duree_jour - Duree_E) * P_es >= 0': 'Refused either way: Eq. 2245 divides by it.',
}
