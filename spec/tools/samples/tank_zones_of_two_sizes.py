from fractions import Fraction

from samples import pick

BEFORE = ('theta_b1_before', 'theta_b2_before', 'theta_b3_before', 'theta_b4_before')
LOSSES = ('phi_pertes_1', 'phi_pertes_2', 'phi_pertes_3', 'phi_pertes_4')


def draw(rng):
    low, high = pick(rng, 5, 150, 0), pick(rng, 5, 150, 0)
    smallest = min(low, high, key=float)
    # Half of the tanks are ordered, as every run leaves them. The others test the mixing.
    water = [pick(rng, 10, 65) for _ in BEFORE]
    if rng.random() < 0.5:
        water.sort(key=float)
    leaves = rng.choice('12344')
    given = {'service': rng.choice(['hot-water', 'heating']), 'z_p_ch': leaves, 'z_inj_ch': str(rng.randint(1, int(leaves))), 'V_z_bas': low, 'V_z_haut': high, 'V_p': '0',
             'theta_entrant': pick(rng, 4, 20) if rng.random() < 0.6 else pick(rng, 20, 45), 'Q_inj_1': '0', 'Q_inj_ap': '0', 'z_ap': rng.choice('1233344'), **dict.fromkeys(LOSSES, '0'),
             'theta_max': rng.choice(['90', '80', pick(rng, 65, 95, 0), pick(rng, 25, 60, 0)]), **dict(zip(BEFORE, water))}
    kind = rng.random()
    if kind < 0.45:
        return {**given, 'V_p': smallest if rng.random() < 0.3 else pick(rng, 0.5, float(smallest))}
    if kind < 0.5:
        return {**given, **dict(zip(BEFORE, sorted(water, key=float))), 'theta_max': '90'}
    if kind < 0.55:
        return {**given, 'Q_inj_ap': pick(rng, -400, 0, 0), 'z_ap': '2'}
    if kind < 0.7:
        return {**given, 'Q_inj_ap': pick(rng, 50, 4000, 0)}
    heat = '0' if rng.random() < 0.2 else pick(rng, 50, 4000, 0)
    share, air = Fraction(rng.randint(1, 10), 10), Fraction(pick(rng, -5, 30))
    losses = [str(float(share * (Fraction(t) - air))) for t in water] if rng.random() < 0.6 else [pick(rng, -10, 40) for _ in LOSSES]
    return {**given, 'Q_inj_1': heat, **dict(zip(LOSSES, losses))}


def water(*zones):
    return dict(zip(BEFORE, map(str, zones)))


def lost(*zones):
    return dict(zip(LOSSES, map(str, zones)))


# A tank of 200 L whose backup warms 40 %: 1 K in a lower zone is 69.78 Wh, and in an upper one 46.52 Wh
ORDINARY = {'service': 'hot-water', 'z_p_ch': '4', 'z_inj_ch': '1', 'V_z_bas': '60', 'V_z_haut': '40', 'V_p': '0', 'theta_entrant': '10', 'Q_inj_1': '0', 'Q_inj_ap': '0', 'z_ap': '3',
            **lost(0, 0, 0, 0), 'theta_max': '90', **water(20, 40, 52, 55)}
LARGE_TOP = {**ORDINARY, 'V_z_bas': '40', 'V_z_haut': '60'}
SUN = {**ORDINARY, 'Q_inj_1': '1000', **lost(0, 10, 11, 12)}
ROOMS = {**ORDINARY, 'service': 'heating', 'V_p': '20', 'theta_entrant': '30', **water(32, 38, 42, 45)}

# Cases chosen for a reason. The name says which.
NAMED = {
    'draw-of-part-of-a-zone': {**ORDINARY, 'V_p': '20'},
    'draw-of-a-whole-upper-zone': {**ORDINARY, 'V_p': '40'},
    'draw-of-a-whole-lower-zone': {**LARGE_TOP, 'V_p': '40'},
    'draw-of-nothing': ORDINARY,
    'equal-zones': {**ORDINARY, 'V_z_bas': '50', 'V_z_haut': '50', 'V_p': '50'},
    'draw-with-entering-water-warmer-than-the-tank': {**ORDINARY, 'V_p': '25', 'theta_entrant': '30', **water(12, 14, 16, 18)},
    'hour-with-losses-only': {**SUN, 'Q_inj_1': '0'},
    'air-warmer-than-the-lowest-zone': {**SUN, 'Q_inj_1': '0', **lost(-3, 10, 11, 12)},
    'sun-that-stays-in-zone-1': SUN,
    'sun-that-mixes-two-zones': {**SUN, 'Q_inj_1': '1744.5', **lost(0, 0, 0, 0)},
    'sun-that-mixes-three-zones': {**ORDINARY, 'Q_inj_1': '3000', **water(20, 40, 45, 60)},
    'sun-that-mixes-the-whole-tank': {**SUN, 'Q_inj_1': '6000'},
    'sun-up-to-exactly-the-next-zone': {**ORDINARY, 'Q_inj_1': '1395.6'},
    'mixture-exactly-as-warm-as-the-next-zone': {**ORDINARY, 'Q_inj_1': '1395.6', **water(40, 40, 50, 55)},
    'sun-that-cools-the-tank': {**SUN, 'Q_inj_1': '-250'},
    'backup-that-stays-in-zone-3': {**ORDINARY, 'Q_inj_ap': '93.04'},
    'backup-that-mixes-the-two-upper-zones': {**ORDINARY, 'Q_inj_ap': '600'},
    'backup-in-the-top-zone': {**ORDINARY, 'Q_inj_ap': '600', 'z_ap': '4'},
    'backup-in-zone-2-that-mixes-three-zones': {**ORDINARY, 'Q_inj_ap': '1400', 'z_ap': '2'},
    'backup-in-zone-2-that-warms-it-a-little': {**ORDINARY, 'Q_inj_ap': '700', 'z_ap': '2'},
    'backup-in-the-lowest-zone': {**ORDINARY, 'Q_inj_ap': '1800', 'z_ap': '1'},
    'backup-cut-off-at-the-maximum': {**ORDINARY, 'Q_inj_ap': '4000'},
    'coil-that-takes-heat-from-zone-2': {**ORDINARY, 'Q_inj_ap': '-900', 'z_ap': '2'},
    'two-middle-zones-mix-below-a-small-zone': {**ORDINARY, **water(20, 50, 40, 60)},
    'two-middle-zones-mix-below-a-large-zone': {**LARGE_TOP, **water(20, 50, 40, 60)},
    'two-separate-mixtures': {**ORDINARY, **water(20, 10, 60, 50)},
    'mixture-above-reaches-down': {**ORDINARY, **water(30, 31, 50, 5)},
    'mixture-above-pulls-in-all-zones': {**ORDINARY, **water(30, 30, 31, 10)},
    'tank-upside-down': {**LARGE_TOP, **water(60, 50, 40, 30)},
    'heat-cut-off-at-the-maximum': {**ORDINARY, 'Q_inj_1': '4000', 'theta_max': '55', **water(54, 54, 54, 55)},
    'maximum-of-0': {**ORDINARY, 'theta_max': '0'},
    'maximum-of-100': {**ORDINARY, 'theta_max': '100'},
    'heating-through-the-whole-tank': ROOMS,
    'heating-that-comes-back-in-zone-2': {**ROOMS, 'z_inj_ch': '2', 'theta_entrant': '36'},
    'heating-that-comes-back-in-zone-3': {**ROOMS, 'z_inj_ch': '3', 'theta_entrant': '39'},
    'heating-that-comes-back-in-zone-4': {**ROOMS, 'z_inj_ch': '4', 'theta_entrant': '44'},
    'heating-from-zone-3': {**ROOMS, 'z_p_ch': '3'},
    'heating-from-zone-2': {**ROOMS, 'z_p_ch': '2'},
    'heating-from-zone-1': {**ROOMS, 'z_p_ch': '1'},
    'heating-from-zone-3-back-in-zone-2': {**ROOMS, 'z_p_ch': '3', 'z_inj_ch': '2', 'theta_entrant': '36'},
    'hot-water-with-the-heating-connected-higher': {**ORDINARY, 'V_p': '20', 'z_p_ch': '3', 'z_inj_ch': '2'},
    'refused-return-above-the-departure': {**ROOMS, 'z_p_ch': '2', 'z_inj_ch': '3'},
    'refused-departure-in-zone-5': {**ROOMS, 'z_p_ch': '5'},
    'refused-return-in-zone-0': {**ROOMS, 'z_inj_ch': '0'},
    'refused-no-lower-zones': {**ORDINARY, 'V_z_bas': '0'},
    'refused-no-upper-zones': {**ORDINARY, 'V_z_haut': '0'},
    'refused-draw-above-an-upper-zone': {**ORDINARY, 'V_p': '40.1'},
    'refused-draw-above-a-lower-zone': {**LARGE_TOP, 'V_p': '40.1'},
    'refused-negative-draw': {**ORDINARY, 'V_p': '-1'},
    'refused-draw-with-heat': {**ORDINARY, 'V_p': '20', 'Q_inj_1': '500'},
    'refused-draw-with-the-backup': {**ORDINARY, 'V_p': '20', 'Q_inj_ap': '500'},
    'refused-backup-with-the-base': {**ORDINARY, 'Q_inj_1': '500', 'Q_inj_ap': '500'},
    **{f'refused-backup-with-losses-of-zone-{z + 1}': {**ORDINARY, 'Q_inj_ap': '500', **lost(*(8 if k == z else 0 for k in range(4)))} for z in range(4)},
    **{f'refused-draw-with-losses-of-zone-{z + 1}': {**ORDINARY, 'V_p': '20', **lost(*(8 if k == z else 0 for k in range(4)))} for z in range(4)},
    'refused-backup-in-zone-5': {**ORDINARY, 'z_ap': '5'},
    'refused-maximum-below-0': {**ORDINARY, 'theta_max': '-1'},
    'refused-maximum-above-100': {**ORDINARY, 'theta_max': '101'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: V_z_bas > 0 -> V_z_bas >= 0': 'Refused either way: the change of temperature divides by it.',
    'domain: V_z_haut > 0 -> V_z_haut >= 0': 'Refused either way: the change of temperature divides by it.',
}
