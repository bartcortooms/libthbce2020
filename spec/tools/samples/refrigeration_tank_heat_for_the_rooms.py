from samples import pick

ZONES = ('theta_b1', 'theta_b2', 'theta_b3', 'theta_b4')


def water(*zones):
    return dict(zip(ZONES, map(str, zones)))


TANK = {'Fonct_Systeme': 'hot-water-and-heating', 'Q_req_CH': '6000', 'theta_ch_max': '35', **water(28, 41, 52, 59), 'V_z': '375'}


def draw(rng):
    now = sorted((pick(rng, 15, 60) for _ in ZONES), key=float)
    zone = pick(rng, 75, 1200, 0)
    return {'Fonct_Systeme': 'hot-water' if rng.random() < 0.1 else 'hot-water-and-heating', 'Q_req_CH': rng.choice(['0', *(pick(rng, 100, 70 * float(zone), 0) for _ in range(5))]),
            'theta_ch_max': pick(rng, 26, 60), **water(*now), 'V_z': zone}


# Cases chosen for a reason. The name says which. A zone of 375 L gives 436.125 Wh for 1 K.
NAMED = {
    'less-than-the-tank-has': TANK,
    'more-than-the-tank-has': {**TANK, 'Q_req_CH': '30000'},
    'exactly-what-the-tank-has': {**TANK, 'Q_req_CH': '20497.875'},
    'only-the-top-is-warm-enough': {**TANK, 'theta_ch_max': '55'},
    'all-zones-are-warm-enough': {**TANK, 'theta_ch_max': '25', 'Q_req_CH': '60000'},
    'heating-that-needs-too-much': {**TANK, 'theta_ch_max': '65'},
    'evenly-warm': {**TANK, **water(48, 48, 48, 48), 'Q_req_CH': '60000'},
    'nothing-asked': {**TANK, 'Q_req_CH': '0'},
    'system-for-hot-water-only': {**TANK, 'Fonct_Systeme': 'hot-water', 'Q_req_CH': '0'},
    'system-for-hot-water-only-that-is-asked': {**TANK, 'Fonct_Systeme': 'hot-water'},
    'refused-negative-demand': {**TANK, 'Q_req_CH': '-1'},
    'refused-tank-without-water': {**TANK, 'V_z': '0'},
}
