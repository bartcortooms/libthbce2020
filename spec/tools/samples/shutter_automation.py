from samples import pick


def hours(start):
    """The legal time at both ends of an hour, as legal-time gives it."""
    return {'Hleg_deb': str(start), 'Hleg': str((start + 1) % 24)}


def draw(rng):
    low = rng.randint(20, 24)
    high = low + rng.choice([0, 1, 2, 3])
    begin = [rng.randint(5, 9) for _ in range(3)]
    return {
        'Usage_number': str(rng.choice([1, 2, rng.randint(1, 28), rng.randint(3, 28)])), 'Saison_gr': rng.choice(['1', '1', '1', '2', '3', '4']),
        'i_occ_zone': rng.choice(['0', '1']), 'Etp_ev': rng.choice(['0', '20000', pick(rng, 100, 30000, 0), pick(rng, 30000, 90000, 0)]),
        'b_ecl_b': rng.choice(['1', '1', pick(rng, 0.2, 0.9, 1)]), 'type_horl': rng.choice(['none', 'twilight', 'set-times', 'set-times']),
        **hours(rng.randint(0, 23)), **{f'Hj_debut_{n + 1}': str(begin[n]) for n in range(3)},
        **{f'Hj_fin_{n + 1}': rng.choice(['3', '24', str(rng.randint(16, 23)), str(rng.randint(16, 23))]) for n in range(3)},
        'Eclim_auto': rng.choice(['20000', pick(rng, 5000, 40000, 0)]), 'Toph_1limh_auto': str(high), 'Toph_1limb_auto': str(low),
        'theta_op_1': rng.choice([str(low), str(high), pick(rng, low, high, 1), pick(rng, low - 4, low, 1), pick(rng, high, high + 4, 1)]),
        'branche_previous': rng.choice(['0', '1']), 'Rprot1_auto_previous': rng.choice(['0', '0.5', '0.75', '1']),
    }


# A house on a bright summer afternoon. The limits and the times are examples, not values of the text.
WARM = {
    'Usage_number': '1', 'Saison_gr': '1', 'i_occ_zone': '1', 'Etp_ev': '30000', 'b_ecl_b': '1', 'type_horl': 'twilight', **hours(14),
    'Hj_debut_1': '8', 'Hj_debut_2': '7', 'Hj_debut_3': '6', 'Hj_fin_1': '18', 'Hj_fin_2': '20', 'Hj_fin_3': '22',
    'Eclim_auto': '20000', 'Toph_1limh_auto': '25', 'Toph_1limb_auto': '23', 'theta_op_1': '26', 'branche_previous': '0', 'Rprot1_auto_previous': '0.75',
}
COOL = {**WARM, 'theta_op_1': '22'}
BETWEEN = {**WARM, 'theta_op_1': '24'}
NIGHT = {**WARM, 'Etp_ev': '0', **hours(23)}
SET = {**WARM, 'type_horl': 'set-times'}
WINTER = {**COOL, 'Saison_gr': '3', 'Etp_ev': '8000', 'theta_op_1': '20', 'Rprot1_auto_previous': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'warm-room-in-bright-light': WARM,
    'cool-room-in-bright-light': COOL,
    'warm-room-in-little-light': {**WARM, 'Etp_ev': '9000'},
    'cool-room-in-little-light': {**COOL, 'Etp_ev': '9000'},
    'light-exactly-at-the-limit': {**WARM, 'Etp_ev': '20000'},
    'light-below-the-limit-behind-a-buffer-space': {**WARM, 'Etp_ev': '26000', 'b_ecl_b': '0.7'},
    'dark-buffer-space-is-night': {**WARM, 'b_ecl_b': '0'},
    'between-the-limits-after-warm': {**BETWEEN, 'branche_previous': '1', 'Rprot1_auto_previous': '1'},
    'between-the-limits-after-cool': BETWEEN,
    'exactly-at-the-upper-limit': {**WARM, 'theta_op_1': '25'},
    'exactly-at-the-lower-limit': {**WARM, 'theta_op_1': '23', 'branche_previous': '1', 'Rprot1_auto_previous': '1'},
    'night-falls-between-the-limits': {**NIGHT, 'theta_op_1': '24', 'branche_previous': '1', 'Rprot1_auto_previous': '1'},
    'warm-summer-night': NIGHT,
    'cool-summer-night': {**NIGHT, 'theta_op_1': '22'},
    'empty-house-by-day': {**COOL, 'i_occ_zone': '0', 'Etp_ev': '9000'},
    'empty-house-in-a-summer-night': {**NIGHT, 'i_occ_zone': '0', 'theta_op_1': '22'},
    'winter-day': WINTER,
    'winter-night': {**WINTER, 'Etp_ev': '0', **hours(19)},
    'between-seasons-warm-and-bright': {**WARM, 'Saison_gr': '2'},
    'heating-with-cooling-allowed': {**WARM, 'Saison_gr': '4'},
    'office-in-a-summer-night': {**NIGHT, 'Usage_number': '3', 'theta_op_1': '22'},
    'hotel-at-night': {**NIGHT, 'Usage_number': '8', 'theta_op_1': '22'},
    'without-a-clock-in-the-dark': {**NIGHT, 'type_horl': 'none'},
    'set-times-just-before-the-day': {**SET, **hours(5)},
    'set-times-first-hour-of-the-day': {**SET, **hours(6)},
    'set-times-last-hour-of-the-day': {**SET, **hours(21)},
    'set-times-just-after-the-day': {**SET, **hours(22)},
    'set-times-until-midnight': {**SET, **hours(23), 'Hj_fin_3': '24'},
    'set-times-past-midnight': {**SET, 'Hj_debut_3': '7', 'Hj_fin_3': '1'},
    'set-times-in-winter': {**WINTER, 'type_horl': 'set-times', **hours(18)},
    'set-times-between-seasons': {**SET, 'Saison_gr': '2', **hours(19)},
    'times-that-do-not-count': {**WARM, 'Hj_debut_1': '0', 'Hj_fin_1': '30'},
    'refused-a-use-without-a-row': {**WARM, 'Usage_number': '31'},
    'refused-season-0': {**WARM, 'Saison_gr': '0'},
    'refused-hour-24-as-a-start': {**WARM, 'Hleg_deb': '24', 'Hleg': '1'},
    'refused-an-hour-of-two-hours': {**WARM, 'Hleg_deb': '14', 'Hleg': '16'},
    'refused-midnight-as-24': {**WARM, 'Hleg_deb': '23', 'Hleg': '24'},
    'refused-a-day-from-0': {**SET, 'Hj_debut_3': '0'},
    'refused-a-day-until-25-in-another-season': {**SET, 'Hj_fin_1': '25'},
    'refused-limits-in-the-wrong-order': {**WARM, 'Toph_1limh_auto': '22'},
    'refused-negative-light': {**WARM, 'Etp_ev': '-1'},
    'refused-half-a-branch': {**WARM, 'branche_previous': '0.5'},
    'hour-after-midnight': {**NIGHT, **hours(0)},
    'set-times-from-hour-1-to-24': {**SET, **{f'Hj_debut_{n}': '1' for n in (1, 2, 3)}, **{f'Hj_fin_{n}': '24' for n in (1, 2, 3)}},
    'set-times-from-hour-24-to-1': {**SET, **{f'Hj_debut_{n}': '24' for n in (1, 2, 3)}, **{f'Hj_fin_{n}': '1' for n in (1, 2, 3)}},
    'light-limit-of-zero': {**WARM, 'Eclim_auto': '0'},
    'equal-temperature-limits': {**WARM, 'Toph_1limb_auto': '25'},
}
