from samples import pick

ZONES = ('theta_b1', 'theta_b2', 'theta_b3', 'theta_b4')


def water(*zones):
    return dict(zip(ZONES, map(str, zones)))


def at(hour):
    return {'Hleg': str((hour + 1) % 24), 'Hleg_deb': str(hour)}


SHOP = {'usage': 'hot-water', 'P_cond_fr_pos': '24', 'P_cond_fr_neg': '9', **at(9), 'IMOIS': '6', 'Fonct_Systeme': 'hot-water-and-heating', 'Aut_ch': '0',
        **water(31, 44, 55, 59), 'V_z': '375', 'phi_pertes_1': '15', 'phi_pertes': '120', 'Q_fou_before': '0'}
ROOMS = {**SHOP, 'usage': 'heating', 'IMOIS': '1', 'Aut_ch': '1', 'Q_fou_before': '9000'}


def draw(rng):
    now = sorted((pick(rng, 14, 61) for _ in ZONES), key=float)
    given = {**SHOP, 'P_cond_fr_pos': pick(rng, 5, 80), 'P_cond_fr_neg': rng.choice(['0', pick(rng, 2, 40)]), **at(rng.randrange(24)), 'IMOIS': str(rng.randrange(1, 13)),
             'Fonct_Systeme': rng.choice(['hot-water', 'hot-water-and-heating', 'hot-water-and-heating']), 'Aut_ch': rng.choice('011'),
             **water(*now), 'V_z': pick(rng, 75, 1200, 0), 'phi_pertes_1': pick(rng, -10, 60), 'phi_pertes': pick(rng, 20, 250)}
    if rng.random() < 0.45:
        return {**given, 'usage': 'heating', 'Q_fou_before': pick(rng, 0, 70 * float(given['P_cond_fr_pos']), 0)}
    return given


# Cases chosen for a reason. The name says which. Four zones of 375 L need 1744.5 Wh for 1 K.
NAMED = {
    'summer-morning': SHOP,
    'winter-night': {**SHOP, **at(2), 'IMOIS': '1'},
    **{f'table-hour-{h}': {**SHOP, **at(h), **water(20, 20, 20, 20)} for h in range(24)},
    **{f'table-month-{m}': {**SHOP, 'IMOIS': str(m), **water(20, 20, 20, 20)} for m in range(1, 13)},
    'machines-that-cool-only': {**SHOP, 'P_cond_fr_neg': '0', **water(20, 20, 20, 20)},
    'machines-that-freeze-only': {**SHOP, 'P_cond_fr_pos': '0', **water(20, 20, 20, 20)},
    'no-machines': {**SHOP, 'P_cond_fr_pos': '0', 'P_cond_fr_neg': '0'},
    'small-demand': {**SHOP, **water(55, 58, 59.5, 60)},
    'full-tank': {**SHOP, **water(60, 60, 60, 60)},
    'full-tank-that-lost-less-than-in-this-hour': {**SHOP, **water(59.98, 59.98, 59.98, 59.98)},
    'full-tank-that-lost-more-than-in-this-hour': {**SHOP, **water(59.95, 59.95, 59.95, 59.95)},
    'bottom-below-60-and-top-above': {**SHOP, **water(59, 62, 63, 63)},
    'bottom-exactly-at-the-limit': {**SHOP, 'phi_pertes_1': '54.515625', **water(59.875, 59.875, 59.875, 59.875)},
    'heating-after-hot-water': ROOMS,
    'heating-with-nothing-left': {**ROOMS, 'Q_fou_before': '21000'},
    'heating-with-a-rounding-more-than-there-was': {**ROOMS, 'Q_fou_before': '21000.001'},
    'heating-with-a-small-demand': {**ROOMS, **water(57, 59, 60, 60), 'Q_fou_before': '3000'},
    'heating-a-bottom-that-is-just-below-60': {**ROOMS, **water(59.98, 60, 60, 60)},
    'heating-outside-the-season': {**ROOMS, 'Aut_ch': '0'},
    'heating-by-a-system-for-hot-water-only': {**ROOMS, 'Fonct_Systeme': 'hot-water'},
    'refused-condenser-that-cools': {**SHOP, 'P_cond_fr_pos': '-1'},
    'refused-freezer-that-cools': {**SHOP, 'P_cond_fr_neg': '-1'},
    'refused-hour-24': {**SHOP, 'Hleg': '24'},
    'refused-half-hour': {**SHOP, 'Hleg': '9.5'},
    'refused-start-at-24': {**SHOP, 'Hleg_deb': '24'},
    'refused-start-at-a-half-hour': {**SHOP, 'Hleg_deb': '9.5'},
    'refused-month-13': {**SHOP, 'IMOIS': '13'},
    'refused-month-0': {**SHOP, 'IMOIS': '0'},
    'refused-season-of-a-half': {**SHOP, 'Aut_ch': '0.5'},
    'refused-tank-without-water': {**SHOP, 'V_z': '0'},
    'refused-negative-heat-before': {**ROOMS, 'Q_fou_before': '-1'},
    'refused-more-heat-before-than-there-is': {**ROOMS, 'Q_fou_before': '40000'},
}

AT_THE_LIMIT = {
    'domain: V_z > 0 -> V_z >= 0': 'Refused either way in the run hot-water: the losses are divided by it.',
    'domain: Hleg_deb < 24 * one_hour -> Hleg_deb <= 24 * one_hour': 'Refused either way: the table has no row 24.',
}
