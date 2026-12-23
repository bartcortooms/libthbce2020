# About a hundred wrong names in mutate.py stop with an error on some inputs only: they look up a table with a value that is not one of its keys.
from samples import pick


def draw(rng):
    occupied = rng.random() < 0.6
    return {
        'calculation': rng.choice(['Th-B', 'Th-C', 'Th-D', 'Th-D']), 'is_confort_adaptatif': rng.choice(['0', '1']),
        'Usage_number': rng.choice(['1', '2', '3', *[str(rng.randint(1, 28)) for _ in range(3)]]),
        'side': rng.choice(['outside', 'outside', 'inside']), 'management': rng.choice(['manual', 'automatic']),
        'Saison_gr': rng.choice(['1', '2', '3', '4']), 'i_occ_zone': '1' if occupied else '0',
        # The two indicators may disagree. The scenarios should not do that, but nothing forbids it.
        'i_occ_gpm': rng.choice(['-1', '0', '1']) if rng.random() < 0.1 else '1' if occupied else rng.choice(['0', '-1']),
        'Etp_ev': rng.choice(['0', '0', '15000', pick(rng, 100, 15000, 0), *[pick(rng, 15000, 90000, 0) for _ in range(3)]]),
        'b_ecl_b': rng.choice(['1', '1', '1', pick(rng, 0.2, 0.9, 1)]),
        'V_ventc': rng.choice(['10', *[pick(rng, 0, 10, 1) for _ in range(9)], pick(rng, 10, 20, 1)]),
        'Topj_1_max': rng.choice(['0', '26.5', pick(rng, 18, 26.4, 1), pick(rng, 26.6, 34, 1)]),
        'Jour_auto': rng.choice(['0', '1']), 'Eclim_auto_sv': rng.choice(['15000', pick(rng, 5000, 40000, 0)]), 'Vventlim_auto_sv': pick(rng, 5, 15, 0),
    }


# A house on a bright summer afternoon. A blind outside, operated by hand. The limits of the automatic control are examples, not values of the text.
BRIGHT = {
    'calculation': 'Th-B', 'is_confort_adaptatif': '0', 'Usage_number': '1', 'side': 'outside', 'management': 'manual', 'Saison_gr': '1',
    'i_occ_zone': '1', 'i_occ_gpm': '1', 'Etp_ev': '30000', 'b_ecl_b': '1', 'V_ventc': '3', 'Topj_1_max': '25',
    'Jour_auto': '1', 'Eclim_auto_sv': '20000', 'Vventlim_auto_sv': '12',
}
DULL = {**BRIGHT, 'Etp_ev': '8000'}
NIGHT = {**BRIGHT, 'Etp_ev': '0', 'Jour_auto': '0'}
EMPTY = {'i_occ_zone': '0', 'i_occ_gpm': '0'}
AWAY = {'i_occ_zone': '0', 'i_occ_gpm': '-1'}
AUTO = {**BRIGHT, 'management': 'automatic'}
COMFORT = {**BRIGHT, 'calculation': 'Th-D', 'is_confort_adaptatif': '1'}
FAMILIES = {'office': '3', 'school': '4', 'restaurant': '13', 'hospital': '20', 'shop': '17'}
SEASONS = {'winter': '3', 'between-seasons': '2', 'summer': '1'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'bright-summer-day': BRIGHT,
    'dull-summer-day': DULL,
    'summer-night': NIGHT,
    'bright-winter-day': {**BRIGHT, 'Saison_gr': '3'},
    'dull-winter-day': {**DULL, 'Saison_gr': '3'},
    'bright-day-between-seasons': {**BRIGHT, 'Saison_gr': '2'},
    'dull-day-between-seasons': {**DULL, 'Saison_gr': '2'},
    'heating-with-cooling-allowed': {**BRIGHT, 'Saison_gr': '4'},
    'light-exactly-at-the-limit': {**BRIGHT, 'Etp_ev': '15000'},
    'light-just-below-the-limit': {**BRIGHT, 'Etp_ev': '14999'},
    'light-below-the-limit-behind-a-buffer-space': {**BRIGHT, 'Etp_ev': '20000', 'b_ecl_b': '0.7'},
    'dark-buffer-space-is-night': {**BRIGHT, 'b_ecl_b': '0'},
    'empty-house-by-day': {**BRIGHT, **EMPTY},
    'empty-house-between-seasons': {**BRIGHT, **EMPTY, 'Saison_gr': '2'},
    'sunny-holiday': {**BRIGHT, **AWAY},
    'wind-exactly-at-the-manual-limit': {**BRIGHT, 'V_ventc': '10'},
    'strong-wind-on-a-blind-inside': {**BRIGHT, 'V_ventc': '15', 'side': 'inside'},
    'strong-wind-in-an-empty-house': {**BRIGHT, **EMPTY, 'V_ventc': '15'},
    **{f'{name}-in-a-{season}-night'.replace('a-between-seasons-night', 'a-night-between-seasons'): {**NIGHT, 'Usage_number': use, 'Saison_gr': number}
       for name, use in FAMILIES.items() for season, number in SEASONS.items()},
    'automatic-on-a-bright-summer-day': AUTO,
    'automatic-on-a-dull-summer-day': {**AUTO, 'Etp_ev': '8000'},
    'automatic-in-a-summer-night': {**NIGHT, 'management': 'automatic'},
    'automatic-office-in-a-summer-night': {**NIGHT, 'management': 'automatic', 'Usage_number': '3'},
    'automatic-on-a-bright-winter-day': {**AUTO, 'Saison_gr': '3'},
    'automatic-in-a-winter-night': {**NIGHT, 'management': 'automatic', 'Saison_gr': '3'},
    'automatic-on-a-bright-day-between-seasons': {**AUTO, 'Saison_gr': '2'},
    'automatic-on-a-dull-day-between-seasons': {**AUTO, 'Saison_gr': '2', 'Etp_ev': '19999'},
    'automatic-exactly-at-its-light-limit': {**AUTO, 'Saison_gr': '2', 'Etp_ev': '20000'},
    'automatic-in-a-bright-empty-house-between-seasons': {**AUTO, **EMPTY, 'Saison_gr': '2'},
    'automatic-in-a-dull-empty-house-between-seasons': {**AUTO, **EMPTY, 'Saison_gr': '2', 'Etp_ev': '8000'},
    'automatic-in-an-empty-office-at-night': {**NIGHT, **AWAY, 'management': 'automatic', 'Usage_number': '3'},
    'automatic-without-a-clock-in-the-dark': {**NIGHT, 'management': 'automatic', 'Jour_auto': '1'},
    'automatic-night-by-the-clock-in-daylight': {**AUTO, 'Jour_auto': '0'},
    'wind-between-the-two-limits': {**AUTO, 'V_ventc': '11'},
    'wind-exactly-at-the-automatic-limit': {**AUTO, 'V_ventc': '12'},
    'automatic-limit-below-the-manual-one': {**AUTO, 'V_ventc': '8', 'Vventlim_auto_sv': '8'},
    'automatic-in-strong-wind-in-an-empty-house': {**AUTO, **EMPTY, 'V_ventc': '15'},
    'automatic-in-a-use-without-overruling': {**AUTO, 'Usage_number': '18'},
    'comfort-in-bright-light': COMFORT,
    'comfort-exactly-at-the-light-limit': {**COMFORT, 'Etp_ev': '15000'},
    'strong-wind-between-the-limit-and-a-tenth-above': {**BRIGHT, 'V_ventc': '10.5'},
    'comfort-in-little-light': {**COMFORT, 'Etp_ev': '8000'},
    'comfort-after-a-hot-day': {**COMFORT, 'Topj_1_max': '28'},
    'comfort-after-exactly-26.5-degrees': {**COMFORT, 'Topj_1_max': '26.5'},
    'comfort-outside-the-adaptive-period': {**COMFORT, 'is_confort_adaptatif': '0'},
    'adaptive-period-in-another-calculation': {**COMFORT, 'calculation': 'Th-C'},
    'comfort-between-seasons': {**COMFORT, 'Saison_gr': '2'},
    'comfort-in-an-empty-house': {**COMFORT, **EMPTY},
    'comfort-in-an-empty-office-on-a-sunny-sunday': {**COMFORT, **AWAY, 'Usage_number': '3'},
    'comfort-in-strong-wind': {**COMFORT, 'V_ventc': '12'},
    'comfort-at-night': {**COMFORT, 'Etp_ev': '0'},
    'comfort-with-automatic-control': {**COMFORT, 'management': 'automatic', 'Saison_gr': '2'},
    'comfort-night-by-the-clock-in-daylight': {**COMFORT, 'management': 'automatic', 'Jour_auto': '0'},
    'occupied-zone-in-a-night-of-the-scenario': {**BRIGHT, 'i_occ_gpm': '-1'},
    'refused-a-use-without-a-row': {**BRIGHT, 'Usage_number': '31'},
    'refused-season-0': {**BRIGHT, 'Saison_gr': '0'},
    'refused-half-an-occupation': {**BRIGHT, 'i_occ_zone': '0.5'},
    'refused-occupation-2': {**BRIGHT, 'i_occ_gpm': '2'},
    'refused-half-a-day': {**AUTO, 'Jour_auto': '0.5'},
    'refused-half-a-comfort-period': {**COMFORT, 'is_confort_adaptatif': '0.5'},
    'refused-negative-light': {**BRIGHT, 'Etp_ev': '-1'},
    'refused-negative-reduction': {**BRIGHT, 'b_ecl_b': '-0.1'},
    'refused-negative-wind': {**BRIGHT, 'V_ventc': '-1'},
    'refused-negative-light-limit': {**AUTO, 'Eclim_auto_sv': '-1'},
    'refused-negative-wind-limit': {**AUTO, 'Vventlim_auto_sv': '-1'},
    'limits-of-zero': {**AUTO, 'side': 'inside', 'Eclim_auto_sv': '0', 'Vventlim_auto_sv': '0', 'V_ventc': '0'},
}
