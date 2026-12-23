from samples import pick


def draw(rng):
    occupied = rng.random() < 0.65
    return {
        'calculation': rng.choice(['Th-B', 'Th-C', 'Th-D', 'Th-D', 'Th-D']), 'is_confort_adaptatif': rng.choice(['0', '1', '1']),
        'Usage_number': rng.choice(['1', '2', str(rng.randint(3, 28)), str(rng.randint(3, 28)), str(rng.randint(3, 28))]),
        'protection': rng.choice(['shutter', 'roller-blind']), 'side': rng.choice(['outside', 'outside', 'inside']),
        'management': rng.choice(['manual', 'manual', 'automatic']), 'drive': rng.choice(['by-hand', 'motor']),
        'presence_detector': rng.choice(['absent', 'present']), 'second_protection': rng.choice(['absent', 'absent', 'present']),
        'Saison_gr': rng.choice(['1', '1', '2', '3', '4']), 'i_occ_zone': '1' if occupied else '0',
        # The two indicators may disagree. The scenarios should not do that, but nothing forbids it.
        'i_occ_gpm': rng.choice(['-1', '0', '1']) if rng.random() < 0.1 else '1' if occupied else rng.choice(['0', '-1']),
        'Etp_ev': rng.choice(['0', *[pick(rng, 100, 30000, 0) for _ in range(3)], pick(rng, 30000, 120000, 0)]),
        'b_ecl_b': rng.choice(['1', '1', '1', pick(rng, 0.2, 0.9, 1)]),
        'V_ventc': rng.choice(['10', *[pick(rng, 0, 10, 1) for _ in range(5)], pick(rng, 10, 20, 1)]),
        'Topj_1_max': rng.choice(['0', '26.5', *[pick(rng, 18, 26.4, 1) for _ in range(3)], *[pick(rng, 26.6, 34, 1) for _ in range(3)]]),
        'Jour_auto': rng.choice(['0', '1']), 'Rprot1_auto': rng.choice(['0', '1', '0.5', '0.75', pick(rng, 0, 1, 2)]), 'Vventlim_auto': pick(rng, 5, 15, 0),
    }


# A house on a summer afternoon after a warm day. A shutter outside, moved by hand.
ORDINARY = {
    'calculation': 'Th-B', 'is_confort_adaptatif': '0', 'Usage_number': '1', 'protection': 'shutter', 'side': 'outside', 'management': 'manual',
    'drive': 'by-hand', 'presence_detector': 'absent', 'second_protection': 'absent', 'Saison_gr': '1', 'i_occ_zone': '1', 'i_occ_gpm': '1',
    'Etp_ev': '30000', 'b_ecl_b': '1', 'V_ventc': '3', 'Topj_1_max': '25', 'Jour_auto': '1', 'Rprot1_auto': '0.5', 'Vventlim_auto': '12',
}
BLIND = {**ORDINARY, 'protection': 'roller-blind', 'drive': 'motor'}
AUTO = {**ORDINARY, 'management': 'automatic'}
NIGHT = {**ORDINARY, 'Etp_ev': '0', 'Jour_auto': '0'}
EMPTY = {**ORDINARY, 'i_occ_zone': '0', 'i_occ_gpm': '0'}
HOT = {**ORDINARY, 'calculation': 'Th-D', 'is_confort_adaptatif': '1', 'Topj_1_max': '29'}
STORM = {**BLIND, 'V_ventc': '14'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'house-on-a-summer-afternoon': ORDINARY,
    'after-a-hot-day': {**ORDINARY, 'Topj_1_max': '29'},
    'exactly-at-the-temperature-limit': {**ORDINARY, 'Topj_1_max': '26.5'},
    'moved-by-a-motor': {**ORDINARY, 'drive': 'motor'},
    'winter-afternoon': {**ORDINARY, 'Saison_gr': '3'},
    'between-seasons': {**ORDINARY, 'Saison_gr': '2', 'protection': 'roller-blind'},
    'heating-with-cooling-allowed': {**ORDINARY, 'Saison_gr': '4', 'protection': 'roller-blind'},
    'light-exactly-at-the-limit': {**ORDINARY, 'Etp_ev': '80000'},
    'light-above-the-limit': {**ORDINARY, 'Etp_ev': '95000'},
    'behind-a-glazed-buffer-space': {**ORDINARY, 'b_ecl_b': '0.6'},
    'behind-a-dark-buffer-space': {**ORDINARY, 'b_ecl_b': '0'},
    'second-protection': {**ORDINARY, 'second_protection': 'present', 'Topj_1_max': '29'},
    'occupied-at-night': NIGHT,
    'empty-by-day': EMPTY,
    'empty-at-night': {**EMPTY, 'i_occ_gpm': '-1'},
    'empty-at-night-or-in-holidays-in-daylight': {**EMPTY, 'i_occ_gpm': '-1', 'Etp_ev': '50000'},
    'indicators-that-disagree': {**ORDINARY, 'i_occ_gpm': '-1'},
    'blind-outside': BLIND,
    'blind-in-a-storm': STORM,
    'blind-exactly-at-the-wind-limit': {**BLIND, 'V_ventc': '10'},
    'blind-inside-in-a-storm': {**STORM, 'side': 'inside'},
    'shutter-in-a-storm': {**ORDINARY, 'V_ventc': '14'},
    'blind-of-an-empty-house-in-a-storm': {**STORM, 'i_occ_zone': '0', 'i_occ_gpm': '0'},
    'automatic': AUTO,
    'automatic-with-a-detector': {**AUTO, 'presence_detector': 'present', 'Topj_1_max': '29'},
    'automatic-at-night': {**AUTO, 'Etp_ev': '0', 'Jour_auto': '0', 'Rprot1_auto': '0.9'},
    'automatic-without-a-clock-at-night': {**AUTO, 'Etp_ev': '0', 'Rprot1_auto': '0'},
    'automatic-in-an-empty-house': {**AUTO, 'i_occ_zone': '0', 'i_occ_gpm': '0'},
    'automatic-blind-above-the-limit-of-people-only': {**AUTO, 'protection': 'roller-blind', 'V_ventc': '11'},
    'automatic-blind-above-its-own-limit-only': {**AUTO, 'protection': 'roller-blind', 'V_ventc': '7', 'Vventlim_auto': '6'},
    'automatic-blind-of-an-empty-house-in-a-storm': {**AUTO, 'protection': 'roller-blind', 'V_ventc': '14', 'i_occ_zone': '0', 'i_occ_gpm': '0'},
    'comfort-after-a-hot-day': HOT,
    'comfort-after-a-hot-day-with-a-motor': {**HOT, 'drive': 'motor'},
    'comfort-after-a-cooler-day': {**HOT, 'Topj_1_max': '25'},
    'comfort-outside-the-period': {**HOT, 'is_confort_adaptatif': '0'},
    'comfort-at-night': {**HOT, 'Etp_ev': '0'},
    'comfort-in-an-empty-house': {**HOT, 'i_occ_zone': '0', 'i_occ_gpm': '0'},
    'comfort-with-a-second-protection': {**HOT, 'second_protection': 'present'},
    'comfort-between-seasons': {**HOT, 'Saison_gr': '2'},
    'comfort-with-a-blind-at-night': {**HOT, 'protection': 'roller-blind', 'Etp_ev': '0'},
    'comfort-with-a-blind-in-a-restaurant-at-night': {**HOT, 'protection': 'roller-blind', 'Usage_number': '13', 'i_occ_zone': '0', 'i_occ_gpm': '-1'},
    'comfort-automatic': {**HOT, 'management': 'automatic'},
    'comfort-in-an-empty-shop': {**HOT, 'Usage_number': '17', 'i_occ_zone': '0', 'i_occ_gpm': '0'},
    'comfort-setting-in-another-calculation': {**HOT, 'calculation': 'Th-C'},
    'flats': {**ORDINARY, 'Usage_number': '2'},
    'offices': {**ORDINARY, 'Usage_number': '3'},
    'school-at-night': {**NIGHT, 'Usage_number': '4'},
    'hospital-night-part': {**ORDINARY, 'Usage_number': '20'},
    'restaurant': {**BLIND, 'Usage_number': '14'},
    'automatic-in-a-sports-hall': {**AUTO, 'Usage_number': '25'},
    'refused-a-use-without-a-row': {**ORDINARY, 'Usage_number': '29'},
    'refused-season-5': {**ORDINARY, 'Saison_gr': '5'},
    'refused-occupancy-of-a-half': {**ORDINARY, 'i_occ_zone': '0.5'},
    'refused-occupancy-2': {**ORDINARY, 'i_occ_gpm': '2'},
    'refused-negative-light': {**ORDINARY, 'Etp_ev': '-1'},
    'refused-negative-wind': {**ORDINARY, 'V_ventc': '-1'},
    'refused-closed-more-than-completely': {**AUTO, 'Rprot1_auto': '1.1'},
    'refused-comfort-period-2': {**HOT, 'is_confort_adaptatif': '2'},
    'no-wind': {**ORDINARY, 'V_ventc': '0'},
    'automatic-blind-with-a-wind-limit-of-zero': {**AUTO, 'protection': 'roller-blind', 'Vventlim_auto': '0'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'R_light: Etp_b >= Eclman -> Etp_b > Eclman': 'The formula gives 1 at the limit.',
}
