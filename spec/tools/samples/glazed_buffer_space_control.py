from samples import pick


def hours(start):
    return {'Hleg_deb': str(start), 'Hleg': str((start + 1) % 24)}


def draw(rng):
    size, faces = rng.randint(1, 3), rng.randint(1, 3)
    season = rng.randint(1, 4)
    space = rng.uniform(20, 32)
    homes = rng.random() < 0.6

    def flags(one):
        return [rng.choice(one) for _ in range(size)]
    return {
        'blinds': rng.choice(['none', 'inside', 'outside', 'outside']), 'V_ventc_lim': rng.choice(['8', '10']), 'Part_ouv_et_inocc': rng.choice(['0', '0.5', '1', pick(rng, 0, 1)]),
        'Aut_ch_pro': flags(['0', '1']) if season in (1, 4) else ['0'] * size, 'Aut_fr_pro': flags(['0', '1']) if season in (3, 4) else ['0'] * size,
        'i_hebergement': ['1'] * size if homes else flags(['0', '1']), 'i_occ_zone': flags(['0', '1']), 'i_occ_zone_previous': flags(['0', '0', '1']),
        'Etp_ev': rng.choice([['0'] * faces, [pick(rng, 0, 60000, 0) for _ in range(faces)], [pick(rng, 0, 60000, 0) for _ in range(faces)]]),
        'theta_ext': rng.choice([pick(rng, 5, 15), pick(rng, 12, 36)]), 'V_ventc': rng.choice([pick(rng, 0, 8), pick(rng, 6, 14)]), **hours(rng.randint(0, 23)),
        'theta_op_1': [pick(rng, 18, 29) for _ in range(size)], 'theta_et_previous': str(round(space, 1)), 'theta_et_regul_previous': str(round(space + rng.uniform(-1.5, 2.5), 1)),
        'Rprot_et_previous': rng.choice(['0', '1']), 'Rouv_et_req_previous': rng.choice(['0', '1', pick(rng, 0, 1)]),
        'Rouv_veille_previous': rng.choice(['0', '1', pick(rng, 0, 1)]),
    }


# A veranda beside the living room of a house, on a summer afternoon.
SUMMER = {
    'blinds': 'outside', 'V_ventc_lim': '10', 'Part_ouv_et_inocc': '0.3', 'Aut_ch_pro': ['0'], 'Aut_fr_pro': ['1'], 'i_hebergement': ['1'], 'i_occ_zone': ['1'], 'i_occ_zone_previous': ['1'],
    'Etp_ev': ['40000', '15000'], 'theta_ext': '24', 'V_ventc': '3', **hours(15), 'theta_op_1': ['24.5'], 'theta_et_previous': '25.4', 'theta_et_regul_previous': '24.9',
    'Rprot_et_previous': '0', 'Rouv_et_req_previous': '0', 'Rouv_veille_previous': '0',
}
FALLING = {**SUMMER, 'theta_op_1': ['22'], 'theta_et_previous': '24.2', 'theta_et_regul_previous': '25', 'Rouv_et_req_previous': '0.8', 'Rprot_et_previous': '1'}
CLOSING = {**FALLING, 'theta_et_previous': '22.6'}
HOT = {**SUMMER, 'theta_et_previous': '31', 'theta_et_regul_previous': '30.5', 'Rouv_et_req_previous': '1', 'Rprot_et_previous': '1'}
NIGHT = {**FALLING, 'Etp_ev': ['0', '0'], 'Rprot_et_previous': '0', 'Rouv_veille_previous': '0.8', **hours(2), 'theta_ext': '18'}
WINTER = {**SUMMER, 'Aut_ch_pro': ['1'], 'Aut_fr_pro': ['0'], 'theta_ext': '4', 'theta_op_1': ['19'], 'theta_et_previous': '14', 'theta_et_regul_previous': '19'}
TWO = {**SUMMER, 'Aut_ch_pro': ['0', '0'], 'Aut_fr_pro': ['1', '1'], 'i_hebergement': ['1', '0'], 'i_occ_zone': ['1', '0'], 'i_occ_zone_previous': ['0', '1'], 'theta_op_1': ['23', '27']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'summer-afternoon-that-gets-warmer': SUMMER,
    'fully-open-and-shaded': HOT,
    'cooling-down-keeps-the-opening': FALLING,
    'cooling-down-after-an-absence': {**FALLING, 'i_occ_zone_previous': ['0']},
    'cooling-down-on-the-closing-branch': CLOSING,
    'cooling-down-below-the-closing-branch': {**CLOSING, 'Rouv_et_req_previous': '0.2'},
    'cold-enough-to-shut': {**FALLING, 'theta_et_previous': '22'},
    'exactly-where-closing-starts': {**FALLING, 'theta_et_previous': '23'},
    'exactly-where-opening-starts': {**SUMMER, 'theta_et_previous': '25'},
    'steady-temperature': {**SUMMER, 'theta_et_regul_previous': '25.4'},
    'warming-keeps-a-wider-opening': {**SUMMER, 'Rouv_et_req_previous': '0.9'},
    'empty-house': {**SUMMER, 'i_occ_zone': ['0'], 'theta_op_1': ['29']},
    'rooms-warmer-than-the-space': {**SUMMER, 'theta_op_1': ['25.8']},
    'too-warm-outdoors': {**SUMMER, 'theta_ext': '32'},
    'six-degrees-warmer-outdoors': {**SUMMER, 'theta_ext': '31.4'},
    'too-cold-outdoors': {**HOT, 'theta_ext': '7.9'},
    'just-mild-enough': {**HOT, 'theta_ext': '8'},
    'strong-wind': {**HOT, 'V_ventc': '10.1'},
    'wind-at-the-limit': {**HOT, 'V_ventc': '10'},
    'strong-wind-on-inside-blinds': {**HOT, 'blinds': 'inside', 'V_ventc': '15'},
    'without-blinds': {**HOT, 'blinds': 'none'},
    'night-in-a-house': NIGHT,
    'night-after-an-evening-of-bad-weather': {**NIGHT, 'Rouv_veille_previous': '0'},
    'night-beside-walls-that-may-not-open': {**NIGHT, 'Part_ouv_et_inocc': '0'},
    'night-beside-walls-that-may-all-open': {**NIGHT, 'Part_ouv_et_inocc': '1'},
    'hot-night-in-a-house': {**HOT, 'Etp_ev': ['0', '0'], **hours(23), 'Rouv_et_req_previous': '0.4'},
    'hot-night-beside-an-office': {**TWO, 'Etp_ev': ['0', '0'], **hours(23), 'theta_et_previous': '27'},
    'hour-before-sleep': {**NIGHT, **hours(21)},
    'first-hour-of-sleep': {**NIGHT, **hours(22)},
    'last-hour-of-sleep': {**NIGHT, **hours(6)},
    'hour-after-sleep': {**NIGHT, **hours(7)},
    'dawn-on-a-hot-day': {**HOT, **hours(6), 'Rprot_et_previous': '0'},
    'winter-day': WINTER,
    'sunny-winter-day': {**WINTER, 'theta_et_previous': '30', 'theta_ext': '12'},
    'winter-just-below-the-threshold': {**WINTER, 'theta_et_previous': '29.6', 'theta_ext': '11.9', 'theta_et_regul_previous': '28'},
    'between-seasons': {**SUMMER, 'Aut_fr_pro': ['0'], 'theta_et_previous': '27.5'},
    'two-groups-in-different-seasons': {**TWO, 'Aut_ch_pro': ['1', '0'], 'Aut_fr_pro': ['0', '1'], 'theta_et_previous': '27.5'},
    'both-seasons-keep-the-opening': {**FALLING, 'Aut_ch_pro': ['1'], 'theta_et_previous': '26', 'theta_et_regul_previous': '27'},
    'both-seasons-on-the-closing-branch': {**FALLING, 'Aut_ch_pro': ['1'], 'theta_et_previous': '24.6'},
    'between-seasons-on-the-closing-branch': {**FALLING, 'Aut_fr_pro': ['0'], 'theta_et_previous': '24.6'},
    'warming-exactly-where-the-walls-are-shut': {**SUMMER, 'theta_op_1': ['20'], 'theta_et_previous': '22', 'theta_et_regul_previous': '21', 'Rouv_et_req_previous': '0.5'},
    'cooling-exactly-where-they-are-fully-open': {**FALLING, 'theta_et_previous': '26', 'theta_et_regul_previous': '27'},
    'after-an-absence-exactly-where-closing-starts': {**FALLING, 'theta_et_previous': '23', 'i_occ_zone_previous': ['0']},
    'no-wind-and-no-wind-allowed': {**HOT, 'V_ventc': '0', 'V_ventc_lim': '0', 'Rouv_veille_previous': '1'},
    'one-of-two-groups-was-there': {**TWO, 'theta_et_previous': '24.2', 'theta_et_regul_previous': '25', 'Rouv_et_req_previous': '0.8'},
    'space-below-zero-beside-empty-rooms': {**WINTER, 'theta_et_previous': '-5', 'i_occ_zone': ['0']},
    'first-hour-of-the-year': {**WINTER, 'theta_et_previous': '10', 'theta_et_regul_previous': '10', **hours(1), 'Etp_ev': ['0', '0']},
    'refused-without-groups': {**SUMMER, **{k: [] for k in ('Aut_ch_pro', 'Aut_fr_pro', 'i_hebergement', 'i_occ_zone', 'i_occ_zone_previous', 'theta_op_1')}},
    'refused-half-a-permission': {**SUMMER, 'Aut_fr_pro': ['0.5']},
    'refused-half-present': {**SUMMER, 'i_occ_zone': ['0.5']},
    'refused-negative-light': {**SUMMER, 'Etp_ev': ['-1', '0']},
    'refused-share-above-1': {**SUMMER, 'Part_ouv_et_inocc': '1.1'},
    'refused-opening-above-1': {**SUMMER, 'Rouv_et_req_previous': '1.1'},
    'refused-midnight-as-24': {**SUMMER, 'Hleg_deb': '23', 'Hleg': '24'},
    'refused-half-an-hour': {**SUMMER, 'Hleg_deb': '14.5', 'Hleg': '15.5'},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'Rouv_monte: theta_et_regul <= T18_ouv1[Saison_et] -> theta_et_regul < T18_ouv1[Saison_et]': 'at this limit the ramp is 0, so the previous opening is the larger one',
    'domain: count(group) > 0 -> count(group) >= 0': 'without groups Eq. 97 has no lowest value, which is refused too',
}
