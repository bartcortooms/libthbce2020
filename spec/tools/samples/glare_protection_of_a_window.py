from samples import pick


def draw(rng):
    light = rng.choice(['0', *[pick(rng, 100, 30000, 0) for _ in range(3)], *[pick(rng, 30000, 120000, 0) for _ in range(2)], '20000', '30000', '40000', '60000', '80000', '100000'])
    return {
        'calculation': rng.choice(['Th-B', 'Th-C', 'Th-D', 'Th-D', 'Th-D']), 'is_confort_adaptatif': rng.choice(['0', '1', '1']),
        'Usage_number': rng.choice(['1', '2', str(rng.randint(3, 28)), str(rng.randint(3, 28)), str(rng.randint(3, 28))]),
        'protection': rng.choice(['shutter', 'roller-blind', 'venetian-blind']),
        'management': rng.choice(['manual', 'manual', 'automatic']), 'drive': rng.choice(['by-hand', 'motor']),
        'second_protection': rng.choice(['absent', *['present'] * 7]), 'Saison_gr': rng.choice(['1', '1', '2', '3', '4']),
        'i_occ_zone': rng.choice(['0', *['1'] * 6]), 'Etp_ev': light, 'b_ecl_b': rng.choice(['1', '1', '1', pick(rng, 0.2, 0.9, 1)]),
        'Topj_1_max': rng.choice(['0', '26.5', *[pick(rng, 18, 26.4, 1) for _ in range(3)], *[pick(rng, 26.6, 34, 1) for _ in range(3)]]),
    }


# An office on a summer afternoon. A roller blind that people move by hand, and a screen inside.
ORDINARY = {
    'calculation': 'Th-C', 'is_confort_adaptatif': '0', 'Usage_number': '3', 'protection': 'roller-blind', 'management': 'manual', 'drive': 'by-hand',
    'second_protection': 'present', 'Saison_gr': '1', 'i_occ_zone': '1', 'Etp_ev': '26000', 'b_ecl_b': '1', 'Topj_1_max': '25',
}
HOT = {**ORDINARY, 'calculation': 'Th-D', 'is_confort_adaptatif': '1', 'Topj_1_max': '29'}
VENETIAN = {**ORDINARY, 'protection': 'venetian-blind'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'office-on-a-summer-afternoon': ORDINARY,
    'light-at-the-limit': {**ORDINARY, 'Etp_ev': '40000'},
    'light-above-the-limit': {**ORDINARY, 'Etp_ev': '55000'},
    'no-light': {**ORDINARY, 'Etp_ev': '0'},
    'no-screen': {**ORDINARY, 'second_protection': 'absent'},
    'empty-office': {**ORDINARY, 'i_occ_zone': '0'},
    'moved-with-a-motor': {**ORDINARY, 'drive': 'motor'},
    'automatic': {**ORDINARY, 'management': 'automatic'},
    'winter': {**ORDINARY, 'Saison_gr': '3'},
    'between-seasons': {**ORDINARY, 'Saison_gr': '2'},
    'heating-with-cooling-allowed': {**ORDINARY, 'Saison_gr': '4'},
    'behind-a-glazed-buffer-space': {**ORDINARY, 'b_ecl_b': '0.6'},
    'behind-a-dark-buffer-space': {**ORDINARY, 'b_ecl_b': '0'},
    'house-with-a-shutter-in-winter': {**ORDINARY, 'Usage_number': '1', 'protection': 'shutter', 'Saison_gr': '3'},
    'venetian-blind': VENETIAN,
    'automatic-venetian-blind': {**VENETIAN, 'management': 'automatic'},
    'gymnasium-in-full-sun': {**ORDINARY, 'Usage_number': '22', 'Etp_ev': '100000'},
    'comfort-after-a-hot-day': HOT,
    'comfort-after-a-cooler-day': {**HOT, 'Topj_1_max': '25'},
    'comfort-exactly-at-the-temperature-limit': {**HOT, 'Topj_1_max': '26.5'},
    'comfort-outside-the-period': {**HOT, 'is_confort_adaptatif': '0'},
    'comfort-between-seasons': {**HOT, 'Saison_gr': '2'},
    'comfort-with-a-venetian-blind-after-a-hot-day': {**HOT, 'protection': 'venetian-blind'},
    'comfort-with-a-venetian-blind-after-a-cooler-day': {**HOT, 'protection': 'venetian-blind', 'Topj_1_max': '25'},
    'comfort-setting-in-another-calculation': {**HOT, 'calculation': 'Th-C'},
    'refused-a-use-without-a-row': {**ORDINARY, 'Usage_number': '29'},
    'refused-season-5': {**ORDINARY, 'Saison_gr': '5'},
    'refused-occupancy-of-a-half': {**ORDINARY, 'i_occ_zone': '0.5'},
    'refused-negative-light': {**ORDINARY, 'Etp_ev': '-1'},
    'refused-comfort-period-2': {**HOT, 'is_confort_adaptatif': '2'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'Rprot2: Etp_b >= Ecl2_occ1 -> Etp_b > Ecl2_occ1': 'The formula gives 1 at the limit.',
}
