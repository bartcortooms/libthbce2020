from fractions import Fraction

from samples import pick

BEFORE = ('theta_b1_before', 'theta_b2_before', 'theta_b3_before', 'theta_b4_before')
LOSSES = ('phi_pertes_1', 'phi_pertes_2', 'phi_pertes_3', 'phi_pertes_4')
PIPES = ('Q_inj_2', 'Q_inj_3', 'Q_inj_4')


def draw(rng):
    zone = pick(rng, 5, 100, 0)
    # Half of the tanks are ordered, as every run leaves them. The others test the mixing.
    water = [pick(rng, 10, 65) for _ in BEFORE]
    if rng.random() < 0.5:
        water.sort(key=float)
    leaves = rng.choice('12344')
    given = {'service': 'heating' if rng.random() < 0.5 else 'hot-water', 'z_p_ch': leaves, 'z_inj_ch': str(rng.randint(1, int(leaves))),
             'V_z': zone, 'V_p': '0', 'theta_entrant': pick(rng, 4, 20) if rng.random() < 0.6 else pick(rng, 20, 45), 'Q_inj_1': '0', 'Q_inj_ap': '0', 'z_ap': rng.choice('1233344'), **dict.fromkeys(LOSSES, '0'), **dict.fromkeys(PIPES, '0'),
             'theta_max': rng.choice(['90', '80', pick(rng, 65, 95, 0), pick(rng, 25, 60, 0)]), **dict(zip(BEFORE, water))}
    kind = rng.random()
    if kind < 0.4:
        return {**given, 'V_p': zone if rng.random() < 0.2 else pick(rng, 0.5, float(zone))}
    if kind > 0.92:
        return {**given, 'service': 'hot-water', 'Q_inj_1': pick(rng, -400, 0, 0), **{name: pick(rng, -200, 0, 0) for name in PIPES}}
    if kind < 0.45:
        return {**given, **dict(zip(BEFORE, sorted(water, key=float))), 'theta_max': '90'}
    if kind < 0.6:
        return {**given, 'Q_inj_ap': pick(rng, 50, 4000, 0)}
    heat = '0' if rng.random() < 0.2 else pick(rng, 50, 4000, 0)
    if rng.random() < 0.6:
        # The losses that tank-losses gives when nothing was drawn before.
        share, air = Fraction(rng.randint(1, 10), 10), Fraction(pick(rng, -5, 30))
        losses = [str(float(share * (Fraction(t) - air))) for t in water]
    else:
        losses = [pick(rng, -10, 40) for _ in LOSSES]
    if rng.random() < 0.25:
        given.update({name: pick(rng, -200, 2000, 0) for name in PIPES})
    return {**given, 'Q_inj_1': heat, **dict(zip(LOSSES, losses))}


def water(*zones):
    return dict(zip(BEFORE, map(str, zones)))


def lost(*zones):
    return dict(zip(LOSSES, map(str, zones)))


ORDINARY = {'service': 'hot-water', 'z_p_ch': '4', 'z_inj_ch': '1', 'V_z': '50', 'V_p': '0', 'theta_entrant': '10', 'Q_inj_1': '0', 'Q_inj_ap': '0', 'z_ap': '3', **lost(0, 0, 0, 0), **dict.fromkeys(PIPES, '0'), 'theta_max': '90', **water(20, 40, 52, 55)}
HEATING = {**ORDINARY, 'Q_inj_1': '1163', **lost(0, 8, 13, 14)}
ROOMS = {**ORDINARY, 'service': 'heating', 'V_p': '20', 'theta_entrant': '30', **water(32, 38, 42, 45)}
# What cools a zone of 50 L by 1 K in an hour, in W. The heats above and below are multiples of it where it matters.
KELVIN = '58.15'

# Cases chosen for a reason. The name says which.
NAMED = {
    'heat-for-a-coil': {**ORDINARY, **water(55, 55, 55, 55), 'Q_inj_1': '-290.75', 'Q_inj_2': '-116.3', 'Q_inj_3': '-58.15'},
    'heat-for-a-coil-mostly-from-the-top': {**ORDINARY, **water(55, 55, 55, 55), 'Q_inj_2': '-116.3', 'Q_inj_3': '-58.15', 'Q_inj_4': '-290.75'},
    'heat-through-pipes': {**HEATING, 'Q_inj_1': '1163', 'Q_inj_2': '700', 'Q_inj_3': '174.45', 'Q_inj_4': '0'},
    'heat-through-pipes-that-cools-the-top': {**HEATING, 'Q_inj_1': '1163', 'Q_inj_2': '700', 'Q_inj_3': '-50', 'Q_inj_4': '-500'},
    'refused-pipes-in-a-draw': {**ORDINARY, 'V_p': '20', 'Q_inj_3': '100'},
    'refused-pipes-with-a-backup': {**ORDINARY, 'Q_inj_ap': '500', 'Q_inj_2': '100'},
    'draw-of-part-of-a-zone': {**ORDINARY, 'V_p': '20'},
    'draw-of-a-whole-zone': {**ORDINARY, 'V_p': '50'},
    'first-draw-of-the-year': {**ORDINARY, 'V_p': '30', **water(50, 50, 50, 50)},
    'draw-of-nothing': ORDINARY,
    'draw-with-entering-water-warmer-than-the-tank': {**ORDINARY, 'V_p': '25', 'theta_entrant': '30', **water(12, 14, 16, 18)},
    'hour-with-losses-only': {**HEATING, 'Q_inj_1': '0'},
    'air-warmer-than-the-lowest-zone': {**HEATING, 'Q_inj_1': '0', **lost(-3, 8, 13, 14)},
    'heating-that-stays-in-zone-1': {**HEATING, 'Q_inj_1': '581.5'},
    'heating-that-mixes-two-zones': {**HEATING, 'Q_inj_1': '1744.5', **lost(0, 0, 0, 0)},
    'heating-that-mixes-three-zones': {**ORDINARY, 'Q_inj_1': '2616.75', **water(20, 40, 45, 55)},
    'heating-that-mixes-the-whole-tank': {**HEATING, 'Q_inj_1': '3500'},
    'heating-up-to-exactly-the-next-zone': {**ORDINARY, 'Q_inj_1': '1163'},
    'mixture-exactly-as-warm-as-the-next-zone': {**ORDINARY, 'Q_inj_1': '1163', **water(40, 40, 50, 55)},
    'top-zone-cools-below-the-one-under-it': {**ORDINARY, **water(20, 40, 55, 55), **lost(0, 0, 0, KELVIN)},
    'backup-that-stays-in-zone-3': {**ORDINARY, 'Q_inj_ap': '116.3'},
    'backup-that-mixes-the-two-upper-zones': {**ORDINARY, 'Q_inj_ap': '600'},
    'backup-up-to-exactly-the-top-zone': {**ORDINARY, 'Q_inj_ap': '174.45'},
    'backup-in-the-top-zone': {**ORDINARY, 'Q_inj_ap': '600', 'z_ap': '4'},
    'backup-in-zone-2-that-mixes-three-zones': {**ORDINARY, 'Q_inj_ap': '1800', 'z_ap': '2'},
    'backup-in-the-lowest-zone': {**ORDINARY, 'Q_inj_ap': '1800', 'z_ap': '1'},
    'backup-in-zone-2-that-warms-it-a-little': {**ORDINARY, 'Q_inj_ap': '900', 'z_ap': '2'},
    'backup-in-the-lowest-zone-that-mixes-two-zones': {**ORDINARY, 'Q_inj_ap': '1600', 'z_ap': '1'},
    'backup-cut-off-at-the-maximum': {**ORDINARY, 'Q_inj_ap': '4000'},
    'heat-of-the-sun-before-the-backup': {**HEATING, 'z_ap': '3'},
    'sun-that-cools-the-tank': {**HEATING, 'Q_inj_1': '-250'},
    'two-separate-mixtures': {**ORDINARY, **water(20, 10, 60, 50)},
    'mixture-above-reaches-down': {**ORDINARY, **water(30, 31, 50, 5)},
    'mixture-above-pulls-in-all-zones': {**ORDINARY, **water(30, 30, 31, 10)},
    'tank-upside-down': {**ORDINARY, **water(60, 50, 40, 30)},
    'heat-cut-off-at-the-maximum': {**ORDINARY, 'Q_inj_1': '4000', 'theta_max': '55', **water(54, 54, 54, 55)},
    'only-the-top-above-the-maximum': {**ORDINARY, 'V_p': '10', 'theta_max': '50'},
    'first-hour-with-a-maximum-below-50': {**HEATING, 'Q_inj_1': '0', **water(50, 50, 50, 50), **lost(15, 15, 15, 15), 'theta_max': '45'},
    'exactly-at-the-maximum': {**ORDINARY, 'theta_max': '55'},
    'maximum-of-0': {**ORDINARY, 'theta_max': '0'},
    'maximum-of-100': {**ORDINARY, 'theta_max': '100'},
    'heating-through-the-whole-tank': ROOMS,
    'heating-of-a-whole-zone': {**ROOMS, 'V_p': '50'},
    'heating-that-comes-back-in-zone-2': {**ROOMS, 'z_inj_ch': '2', 'theta_entrant': '36'},
    'heating-that-comes-back-in-zone-3': {**ROOMS, 'z_inj_ch': '3', 'theta_entrant': '39'},
    'heating-that-comes-back-in-zone-4': {**ROOMS, 'z_inj_ch': '4', 'theta_entrant': '44'},
    'heating-from-zone-3': {**ROOMS, 'z_p_ch': '3'},
    'heating-from-zone-2': {**ROOMS, 'z_p_ch': '2'},
    'heating-from-zone-1': {**ROOMS, 'z_p_ch': '1'},
    'heating-from-zone-3-back-in-zone-2': {**ROOMS, 'z_p_ch': '3', 'z_inj_ch': '2', 'theta_entrant': '36'},
    'heating-back-in-zone-3-cooler-than-the-water-below': {**ROOMS, 'z_inj_ch': '3', 'V_p': '40'},
    'heating-back-at-the-bottom-warmer-than-the-water-there': {**ROOMS, 'theta_entrant': '40', 'V_p': '40'},
    'heating-in-a-whole-zone-back-in-zone-2': {**ROOMS, 'z_inj_ch': '2', 'V_p': '50', 'theta_entrant': '36'},
    'heating-that-asks-nothing': {**ROOMS, 'V_p': '0', 'theta_entrant': '20'},
    'hot-water-with-the-heating-connected-higher': {**ORDINARY, 'V_p': '20', 'z_p_ch': '3', 'z_inj_ch': '2'},
    'hot-water-ignores-the-connections-of-the-heating': {**ORDINARY, 'service': 'hot-water', 'z_p_ch': '3', 'z_inj_ch': '3', 'V_z': '50', 'V_p': '25', 'theta_entrant': '10', 'theta_max': '90',
        **lost(0, 0, 0, 0), 'theta_b1_before': '20', 'theta_b2_before': '30', 'theta_b3_before': '40', 'theta_b4_before': '50'},
    'refused-return-above-the-departure': {**ROOMS, 'z_p_ch': '2', 'z_inj_ch': '3'},
    'refused-departure-in-zone-5': {**ROOMS, 'z_p_ch': '5'},
    'refused-return-in-zone-0': {**ROOMS, 'z_inj_ch': '0'},
    'refused-return-between-two-zones': {**ROOMS, 'z_inj_ch': '1.5'},
    'refused-no-volume': {**ORDINARY, 'V_z': '0'},
    'refused-draw-above-one-zone': {**ORDINARY, 'V_p': '50.1'},
    'refused-negative-draw': {**ORDINARY, 'V_p': '-1'},
    'refused-draw-with-heat': {**ORDINARY, 'V_p': '20', 'Q_inj_1': '500'},
    'refused-draw-with-the-backup': {**ORDINARY, 'V_p': '20', 'Q_inj_ap': '500'},
    'refused-backup-with-the-base': {**ORDINARY, 'Q_inj_1': '500', 'Q_inj_ap': '500'},
    **{f'refused-backup-with-losses-of-zone-{z + 1}': {**ORDINARY, 'Q_inj_ap': '500', **lost(*(8 if k == z else 0 for k in range(4)))} for z in range(4)},
    'refused-backup-in-zone-5': {**ORDINARY, 'z_ap': '5'},
    'refused-backup-between-two-zones': {**ORDINARY, 'z_ap': '2.5'},
    'refused-draw-with-losses': {**ORDINARY, 'V_p': '20', **lost(0, 8, 13, 14)},
    'refused-maximum-below-0': {**ORDINARY, 'theta_max': '-1'},
    'refused-maximum-above-100': {**ORDINARY, 'theta_max': '101'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: V_z > 0 -> V_z >= 0': 'Refused either way: the draw divides by it.',
}
