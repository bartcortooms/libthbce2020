import random

from samples import pick

# A manual window of a flat on a summer afternoon in Th-D. People are at home and the room warms up.
BASE = {
    'calculation': 'Th-D', 'management': 'manual', 'settings': 'default', 'cooled': 'no', 'expo_BR': 'BR1',
    'Hleg': '15', 'Hleg_deb': '14', 'Saison_gr': '2', 'Aut_fr_pro': '0', 'i_occ_zone': '1', 'Pocc': '0.7',
    'theta_ext': '22', 'theta_iifr_plus': '26', 'theta_iifr': '26', 'dtheta_conf_adapt': '1',
    'own_ouv2': '25', 'own_ouv1': '24', 'own_fer1': '22', 'own_fer2': '21', 'own_seuil_bas': '8', 'own_seuil_haut': '16', 'own_dtheta_ext_int': '1',
    'theta_op_1': '25', 'theta_op_2': '24.5', 'Rouv_op_man_1': '0', 'Rouv_op_auto_1': '0', 'i_hebergement': '1', 'Rouv_b_1': '0.4', 'branche_man_1': '0', 'branche_auto_1': '0',
}
THB = {**BASE, 'calculation': 'Th-B', 'Saison_gr': '1', 'Aut_fr_pro': '1', 'dtheta_conf_adapt': '0', 'theta_op_1': '25', 'theta_op_2': '24'}
AUTO = {**BASE, 'calculation': 'Th-C', 'management': 'automatic', 'dtheta_conf_adapt': '0', 'theta_op_1': '24', 'theta_op_2': '23', 'Rouv_op_man_1': '0.2', 'Rouv_op_auto_1': '0.1'}
OWN = {**AUTO, 'settings': 'own', 'theta_op_1': '24.3', 'theta_ext': '13'}


def at(start):
    return {'Hleg_deb': str(start), 'Hleg': str((start + 1) % 24)}


def draw(rng):
    calculation = rng.choice(['Th-B', 'Th-C', 'Th-D'])
    season = rng.choice(['1', '2', '3', '4'])
    setpoint = rng.choice(['26', '26', '24', '25.5', '27.3', pick(rng, 18, 28)])
    delta = rng.choice(['0', '1', '0.6', '2'] if calculation == 'Th-D' else ['0', '0', '0', '0.87', '2'])
    # A gap outside Th-D comes from another option of summer-comfort-limit.
    # Around the four temperatures of Figure 62.
    top = float(setpoint) + (1 if season == '3' else -1) + float(delta)
    room = round(top + rng.choice([-4, -3, -2.5, -2, -1.5, -1, -0.5, 0, 1, rng.uniform(-4, 1)]), 1)
    ouv1 = round(rng.uniform(21, 25), 1)
    fer1 = round(ouv1 - rng.choice([0, 1, 1.5]), 1)
    low = rng.choice([6, 8, 10])
    given = {
        'calculation': calculation, 'management': rng.choice(['manual', 'automatic', 'automatic', 'automatic-without-override']),
        'settings': rng.choice(['default', 'default', 'own']), 'cooled': rng.choice(['no', 'no', 'yes']), 'expo_BR': rng.choice(['BR1', 'BR2', 'BR3']),
        **at(rng.choice([0, 6, 7, 8, 14, 21, 22, 23, rng.randint(0, 23)])), 'Saison_gr': season, 'Aut_fr_pro': '1' if season in '14' else '0',
        'i_occ_zone': rng.choice(['1', '1', '1', '0']), 'Pocc': rng.choice(['0.5', '0.7', '0.8', '0.9']),
        'theta_ext': rng.choice(['14', pick(rng, 2, 10), pick(rng, 10, 18), pick(rng, 10, 18), pick(rng, 18, 25), pick(rng, 18, 32)]),
        'theta_iifr_plus': setpoint, 'theta_iifr': rng.choice([setpoint, setpoint, setpoint, '15', '18', '30']), 'dtheta_conf_adapt': delta,
        'own_ouv2': str(round(ouv1 + rng.choice([1, 1.5, 2]), 1)), 'own_ouv1': str(ouv1), 'own_fer1': str(fer1), 'own_fer2': str(round(fer1 - rng.choice([1, 2]), 1)),
        'own_seuil_bas': str(low), 'own_seuil_haut': str(low + rng.choice([4, 8, 10])), 'own_dtheta_ext_int': rng.choice(['-1', '0', '1', '3']),
        'theta_op_1': str(room), 'theta_op_2': str(round(room + rng.choice([-1, -0.4, 0, 0.3, 1]), 1)),
        'Rouv_op_man_1': rng.choice(['0', '0', '1', '1', pick(rng, 0, 1)]), 'Rouv_op_auto_1': rng.choice(['0', '1', pick(rng, 0, 1)]),
    }
    own = random.Random(repr(given))        # these came later: the numbers above stay what they were
    return {**given, 'i_hebergement': own.choice(['1', '1', '0']), 'Rouv_b_1': own.choice(['0', '1', pick(own, 0, 1)]),
            'branche_man_1': own.choice('01'), 'branche_auto_1': own.choice('01')}


NAMED = {
    'opening-halfway': {**BASE, 'theta_op_1': '25'},
    'fully-open': {**BASE, 'theta_op_1': '26'},
    'closing-halfway': {**BASE, 'theta_op_1': '23.5', 'theta_op_2': '24', 'Rouv_op_man_1': '1'},
    'cooling-room-above-the-closing-branch-keeps-its-opening': {**BASE, 'theta_op_1': '24.5', 'theta_op_2': '25', 'Rouv_op_man_1': '0.6'},
    'cooling-room-that-was-shut-stays-shut': {**BASE, 'theta_op_1': '25', 'theta_op_2': '25.4'},
    'warming-room-that-was-open-stays-open': {**BASE, 'theta_op_1': '23.5', 'theta_op_2': '23.2', 'Rouv_op_man_1': '1'},
    'steady-room-counts-as-warming': {**BASE, 'theta_op_1': '25', 'theta_op_2': '25', 'Rouv_op_man_1': '0.1'},
    'shut-at-the-lower-end': {**BASE, 'theta_op_1': '23', 'theta_op_2': '22', 'Rouv_op_man_1': '1'},
    'heating-season': {**BASE, 'Saison_gr': '3', 'theta_op_1': '27'},
    'cool-outside': {**BASE, 'theta_ext': '14', 'theta_op_1': '26'},
    'ten-degrees-outside': {**BASE, 'theta_ext': '10', 'theta_op_1': '26'},
    'three-degrees-warmer-outside': {**BASE, 'theta_ext': '29', 'theta_op_1': '26'},
    'more-than-three-degrees-warmer-outside': {**BASE, 'theta_ext': '29.1', 'theta_op_1': '26'},
    'noisy-by-day': {**BASE, 'expo_BR': 'BR2', **at(21), 'theta_op_1': '26'},
    'noisy-at-night': {**BASE, 'expo_BR': 'BR3', **at(22), 'theta_op_1': '26'},
    'hour-after-seven-in-the-morning': {**BASE, 'expo_BR': 'BR2', **at(7), 'theta_op_1': '26', 'Rouv_op_man_1': '0.3'},
    'open-at-night-as-left': {**BASE, **at(2), 'theta_op_1': '22', 'theta_op_2': '22.5', 'Rouv_op_man_1': '0.8'},
    'absence': {**BASE, 'i_occ_zone': '0', 'Rouv_op_man_1': '0.8'},
    'th-b': THB,
    'th-b-absence-forgets': {**THB, 'i_occ_zone': '0', 'Rouv_op_man_1': '0.8'},
    'th-b-outside-the-cooling-season': {**THB, 'Saison_gr': '2', 'Aut_fr_pro': '0'},
    'th-b-one-degree-below-the-setpoint': {**THB, 'theta_ext': '25'},
    'th-b-warmer-than-that': {**THB, 'theta_ext': '25.2'},
    'th-b-low-setpoint-shortens-the-ramp': {**THB, 'theta_iifr': '16', 'theta_ext': '14'},
    'th-b-automatic-counts-as-manual': {**THB, 'management': 'automatic', 'Rouv_op_auto_1': '0.4'},
    'automatic': AUTO,
    'automatic-in-an-empty-building-at-night': {**AUTO, **at(2), 'i_occ_zone': '0'},
    'automatic-that-nobody-can-overrule': {**AUTO, 'management': 'automatic-without-override'},
    'automatic-wants-it-two-degrees-cooler-outside': {**AUTO, 'theta_ext': '22.5'},
    'automatic-ignores-adaptive-comfort': {**AUTO, 'calculation': 'Th-D', 'dtheta_conf_adapt': '2'},
    'automatic-with-its-own-settings': OWN,
    'automatic-with-its-own-settings-closing': {**OWN, 'theta_op_1': '21.6', 'theta_op_2': '22', 'Rouv_op_auto_1': '0.9'},
    'cooled-group-in-the-cooling-season': {**AUTO, 'cooled': 'yes', 'Saison_gr': '1', 'Aut_fr_pro': '1'},
    'cooled-group-outside-it': {**AUTO, 'cooled': 'yes'},
    'cool-room-in-mild-weather': {**BASE, 'theta_iifr_plus': '16', 'dtheta_conf_adapt': '0', 'theta_op_1': '14', 'theta_op_2': '13', 'theta_ext': '17.5', 'Rouv_op_man_1': '1'},
    'warming-room-with-a-gap-in-the-heating-season-shuts': {**BASE, 'calculation': 'Th-C', 'Saison_gr': '3', 'theta_iifr_plus': '18.12', 'dtheta_conf_adapt': '0.87', 'theta_op_1': '16.19', 'theta_op_2': '15.7', 'Rouv_op_man_1': '0.17'},
    # Exactly at a limit. All numbers are whole, halves or quarters, so rounding does not decide.
    'people-at-full-opening-in-a-cooling-room': {**BASE, 'theta_op_1': '26', 'theta_op_2': '27', 'Rouv_op_man_1': '0.25'},
    'people-at-full-opening-in-the-heating-season': {**BASE, 'Saison_gr': '3', 'theta_op_1': '28', 'theta_op_2': '29', 'Rouv_op_man_1': '0.25'},
    'people-at-full-opening-in-th-b': {**THB, 'theta_op_1': '25', 'theta_op_2': '26', 'Rouv_op_man_1': '0.25'},
    'people-at-the-shutting-temperature-in-a-warming-room': {**BASE, 'theta_op_1': '23', 'theta_op_2': '22', 'Rouv_op_man_1': '0.75'},
    'people-at-the-shutting-temperature-in-the-heating-season': {**BASE, 'Saison_gr': '3', 'theta_op_1': '25', 'theta_op_2': '24', 'Rouv_op_man_1': '0.75'},
    'people-at-the-shutting-temperature-in-th-b': {**THB, 'theta_op_1': '22', 'theta_op_2': '21', 'Rouv_op_man_1': '0.75'},
    'people-between-the-branches-in-a-warming-room': {**BASE, 'theta_op_1': '24', 'theta_op_2': '23', 'Rouv_op_man_1': '0.25'},
    'people-between-the-branches-in-a-cooling-room': {**BASE, 'theta_op_1': '24', 'theta_op_2': '25', 'Rouv_op_man_1': '0.75'},
    'people-in-a-steady-room-on-the-opening-branch': {**BASE, 'theta_op_1': '25', 'theta_op_2': '25'},
    'people-in-a-steady-room-on-the-closing-branch': {**BASE, 'theta_op_1': '23.5', 'theta_op_2': '23.5', 'Rouv_op_man_1': '1'},
    'control-at-full-opening-in-a-cooling-room': {**AUTO, 'theta_op_1': '25', 'theta_op_2': '26', 'Rouv_op_auto_1': '0'},
    'control-at-the-shutting-temperature-in-a-warming-room': {**AUTO, 'theta_ext': '18', 'theta_op_1': '22', 'theta_op_2': '21', 'Rouv_op_auto_1': '0.75'},
    'control-between-the-branches-in-a-warming-room': {**AUTO, 'theta_ext': '18', 'theta_op_1': '23', 'theta_op_2': '22', 'Rouv_op_auto_1': '0.25'},
    'control-between-the-branches-in-a-cooling-room': {**AUTO, 'theta_ext': '18', 'theta_op_1': '23', 'theta_op_2': '24', 'Rouv_op_auto_1': '0.75'},
    'control-in-a-steady-room-on-the-opening-branch': {**AUTO, 'theta_op_1': '24', 'theta_op_2': '24', 'Rouv_op_auto_1': '0'},
    'control-in-a-steady-room-on-the-closing-branch': {**AUTO, 'theta_ext': '18', 'theta_op_1': '22.5', 'theta_op_2': '22.5', 'Rouv_op_auto_1': '1'},
    'own-settings-at-full-opening-in-a-cooling-room': {**OWN, 'theta_op_1': '25', 'theta_op_2': '26', 'Rouv_op_auto_1': '0.25'},
    'own-settings-at-the-start-of-opening': {**OWN, 'theta_op_1': '24', 'theta_op_2': '23', 'Rouv_op_auto_1': '0.25'},
    'own-settings-at-the-start-of-closing': {**OWN, 'theta_op_1': '22', 'theta_op_2': '23', 'Rouv_op_auto_1': '0.75'},
    'own-settings-at-the-shutting-temperature-in-a-warming-room': {**OWN, 'theta_op_1': '21', 'theta_op_2': '20', 'Rouv_op_auto_1': '0.75'},
    'control-at-its-outdoor-limit': {**AUTO, 'theta_ext': '22', 'theta_op_1': '24'},
    'control-at-eighteen-degrees-outside': {**AUTO, 'theta_ext': '18'},
    'control-at-ten-degrees-outside': {**AUTO, 'theta_ext': '10'},
    'own-settings-at-the-outdoor-limit': {**OWN, 'theta_op_1': '24.5', 'theta_ext': '23.5'},
    'own-settings-at-the-end-of-the-ramp': {**OWN, 'theta_ext': '16'},
    'own-settings-at-the-start-of-the-ramp': {**OWN, 'theta_ext': '8'},
    'th-b-three-degrees-warmer-outside': {**THB, 'theta_iifr': '30', 'theta_op_1': '25', 'theta_ext': '28'},
    'th-b-setpoint-that-leaves-no-ramp': {**THB, 'theta_iifr': '11', 'theta_ext': '10'},
    'nobody-within-reach': {**BASE, 'Pocc': '0'},
    'everybody-within-reach': {**BASE, 'Pocc': '1'},
    'hour-from-midnight': {**BASE, **at(0), 'Rouv_op_man_1': '0.5'},
    'own-settings-that-open-and-close-from-one-temperature': {**OWN, 'own_fer1': '24', 'theta_op_1': '24', 'theta_op_2': '23'},
    'refused-own-closing-branch-without-width': {**OWN, 'own_fer2': '22'},
    'refused-own-opening-branch-without-width': {**OWN, 'own_ouv2': '24'},
    'refused-own-outdoor-ramp-without-width': {**OWN, 'own_seuil_haut': '8'},
    'refused-half-an-hour': {**BASE, 'Hleg_deb': '14.5', 'Hleg': '15.5'},
    'refused-hour-that-ends-before-it-starts': {**BASE, 'Hleg': '13'},
    'refused-hour-twenty-four': {**BASE, 'Hleg_deb': '23', 'Hleg': '24'},
    'refused-opening-above-one': {**BASE, 'Rouv_op_man_1': '1.1'},
    'refused-window-more-than-open-an-hour-ago': {**BASE, 'Rouv_b_1': '1.1'},
    'refused-people-between-the-branches-an-hour-ago': {**BASE, 'branche_man_1': '0.5'},
    'refused-control-between-the-branches-an-hour-ago': {**BASE, 'branche_auto_1': '0.5'},
    'refused-lodgings-neither-yes-nor-no': {**BASE, 'i_hebergement': '0.5'},
    'refused-season-five': {**BASE, 'Saison_gr': '5'},
    'refused-negative-adaptive-gap': {**BASE, 'dtheta_conf_adapt': '-1'},
    'refused-own-temperatures-out-of-order': {**OWN, 'own_fer1': '24.5'},
    'refused-share-above-one': {**BASE, 'Pocc': '1.2'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'by_direction(): theta <= ouv1 -> theta < ouv1': 'Both forms give the previous ratio.',
    'by_direction(): theta >= fer1 -> theta > fer1': 'Both forms give the previous ratio.',
    'mod_ext(): theta >= haut -> theta > haut': 'The slope gives 1 at its upper end.',
}
