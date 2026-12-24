from samples import pick


def draw(rng):
    service = rng.choice(['heating', 'hot-water'])
    asked = rng.choice(['0', pick(rng, 1, 800), pick(rng, 500, 9000), pick(rng, 500, 9000)])
    given = rng.choice(['0', asked, asked, str(round(float(asked) * rng.random(), 1)), str(round(float(asked) * rng.random(), 1))])
    return {
        'id_fonction': service,
        'Q_sys': [rng.choice(['0', pick(rng, 1, 6000), pick(rng, 1, 6000)]) for _ in range(rng.choice([1, 1, 1, 2, 3]))],
        'Aut_ch': rng.choice(['0', '1', '1']),
        'id_encl': rng.choice(['0', '1', '1']),
        'i_a_refroidi': rng.choice(['0', '1']),
        'Q_req_tot_ar_1': asked,
        'Q_fou_1': given,
        'Q_req_1': rng.choice([asked, str(round(float(asked) * rng.random(), 1))]),
    }


RADIATORS = {'i_a_refroidi': '0', 'id_fonction': 'heating', 'Q_sys': ['1830.5'], 'Aut_ch': '1', 'id_encl': '1', 'Q_req_tot_ar_1': '1750', 'Q_fou_1': '1750', 'Q_req_1': '1750'}
TOO_WEAK = {**RADIATORS, 'Q_sys': ['5200'], 'Q_req_tot_ar_1': '7500', 'Q_fou_1': '6000', 'Q_req_1': '6800'}
WATER = {'i_a_refroidi': '0', 'id_fonction': 'hot-water', 'Q_sys': ['640.5'], 'Aut_ch': '0', 'id_encl': '1', 'Q_req_tot_ar_1': '410', 'Q_fou_1': '410', 'Q_req_1': '410'}
FIRST = {'Q_req_tot_ar_1': '0', 'Q_fou_1': '0', 'Q_req_1': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'radiators-that-kept-up': RADIATORS,
    'radiators-that-were-too-weak': TOO_WEAK,
    'only-the-rest-of-the-hour-before': {**TOO_WEAK, 'Q_sys': ['0']},
    'first-hour': {**RADIATORS, **FIRST},
    'nothing-asked-at-all': {**RADIATORS, **FIRST, 'Q_sys': ['0']},
    'season-over-with-heat-still-missing': {**TOO_WEAK, 'Q_sys': ['0'], 'Aut_ch': '0'},
    'summer-with-heat-still-missing': {**RADIATORS, 'Q_sys': ['0'], 'Aut_ch': '0', 'Q_req_tot_ar_1': '1500', 'Q_fou_1': '0', 'Q_req_1': '0'},
    'first-hour-of-autumn-with-heat-still-missing': {**RADIATORS, 'Q_sys': ['900'], 'Q_req_tot_ar_1': '1500', 'Q_fou_1': '0', 'Q_req_1': '0'},
    'radiators-on-a-day-without-hot-water': {**RADIATORS, 'id_encl': '0'},
    'hot-water-in-summer': WATER,
    'hot-water-in-winter': {**WATER, 'Aut_ch': '1'},
    'hot-water-that-was-too-slow': {**WATER, 'Q_req_tot_ar_1': '3100', 'Q_fou_1': '2400', 'Q_req_1': '3100'},
    'hot-water-for-two-emitters': {**WATER, 'Q_sys': ['420.5', '95.25']},
    'day-without-hot-water': {**WATER, 'id_encl': '0', 'Aut_ch': '1', 'Q_sys': ['0'], 'Q_req_tot_ar_1': '300', 'Q_fou_1': '0', 'Q_req_1': '0'},
    # What a sum of floats does: nothing is left, and not -0.000001
    'heat-pump-and-backup-with-a-remainder-of-rounding': {**RADIATORS, 'Q_fou_1': '1750.000001'},
    'refused-more-than-a-remainder-of-rounding': {**RADIATORS, 'Q_fou_1': '1750.000002'},
    'refused-more-heat-than-asked': {**RADIATORS, 'Q_fou_1': '1750.5'},
    'refused-negative-demand': {**RADIATORS, 'Q_sys': ['-1']},
    'refused-one-negative-demand': {**WATER, 'Q_sys': ['400', '-20']},
    'refused-negative-heat': {**RADIATORS, 'Q_fou_1': '-5'},
    'refused-negative-earlier-demand': {**RADIATORS, 'Q_req_1': '-5'},
    'reversible-machine-that-cools-in-this-hour': {**TOO_WEAK, 'i_a_refroidi': '1'},
    'hot-water-of-a-machine-that-cools': {**WATER, 'i_a_refroidi': '1'},
    'refused-half-a-flag': {**RADIATORS, 'i_a_refroidi': '0.5'},
    'refused-half-a-season': {**RADIATORS, 'Aut_ch': '0.5'},
    'refused-half-a-day-of-hot-water': {**WATER, 'id_encl': '0.5'},
}
