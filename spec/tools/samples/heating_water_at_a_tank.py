from samples import pick


def draw(rng):
    count = rng.choice([1, 1, 2, 3])
    still = rng.random() < 0.2
    back = [pick(rng, 20, 45) for _ in range(count)]
    kept = pick(rng, 20, 45)
    return {
        'q_eff': ['0' if still or count > 1 and rng.random() < 0.3 else pick(rng, 0.05, 2, 2) for _ in range(count)],
        'theta_dep': [pick(rng, float(t), float(t) + 15) for t in back],
        'theta_ret': back,
        'qv_aval_1': pick(rng, 0, 2, 2),
        'theta_entrant_ch_1': kept,
        'theta_depart_aval_ch_1': pick(rng, float(kept), float(kept) + 15),
    }


LAST = {'qv_aval_1': '0.4', 'theta_entrant_ch_1': '29', 'theta_depart_aval_ch_1': '34'}
FLOOR = {'q_eff': ['0.6'], 'theta_dep': ['33'], 'theta_ret': ['28'], **LAST}
TWO = {'q_eff': ['0.6', '0.2'], 'theta_dep': ['33', '50'], 'theta_ret': ['28', '40'], **LAST}

NAMED = {
    'one-network': FLOOR,
    'network-that-stands-still': {**FLOOR, 'q_eff': ['0'], 'theta_dep': ['20'], 'theta_ret': ['20']},
    'floor-and-radiators': TWO,
    'radiators-that-stand-still': {**TWO, 'q_eff': ['0.6', '0']},
    'warmest-network-first': {**TWO, 'theta_dep': ['50', '33'], 'theta_ret': ['40', '28']},
    'both-networks-stand-still': {**TWO, 'q_eff': ['0', '0'], 'theta_dep': ['20', '20'], 'theta_ret': ['20', '20']},
    'floor-stands-still-and-radiators-run': {**TWO, 'q_eff': ['0', '0.2'], 'theta_dep': ['20', '50'], 'theta_ret': ['20', '40']},
    'water-that-comes-back-as-warm-as-it-left': {**FLOOR, 'theta_ret': ['33']},
    'first-hour-without-flow': {**FLOOR, 'q_eff': ['0'], 'theta_dep': ['20'], 'theta_ret': ['20'], 'qv_aval_1': '0', 'theta_entrant_ch_1': '20', 'theta_depart_aval_ch_1': '20'},
    'pipes-at-rest-in-a-cold-place': {**TWO, 'q_eff': ['0.6', '0'], 'theta_dep': ['33', '18'], 'theta_ret': ['28', '20']},
    'cooler-network-after-a-warmer-one': {**TWO, 'q_eff': ['0.6', '0'], 'theta_ret': ['28', '40'], 'theta_entrant_ch_1': '45', 'theta_depart_aval_ch_1': '55'},
    'refused-negative-flow': {**TWO, 'q_eff': ['0.6', '-0.1']},
    'refused-negative-last-flow': {**FLOOR, 'qv_aval_1': '-0.1'},
    'refused-return-above-the-departure': {**FLOOR, 'theta_ret': ['34']},
    'refused-last-return-above-the-last-departure': {**FLOOR, 'theta_entrant_ch_1': '35'},
}

AT_THE_LIMIT = {}
