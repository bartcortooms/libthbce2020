from samples import pick


def draw(rng):
    return {
        'Cef_ch': pick(rng, 5, 90), 'SREF': pick(rng, 60, 220), 'DHU': pick(rng, 5000, 60000, 0),
        'T_ext': pick(rng, -12, 20), 'en_saison': rng.choice(['1', '1', '1', '0'])}


# Invented numbers.
WINTER = {'Cef_ch': '40', 'SREF': '110', 'DHU': '40000', 'T_ext': '4', 'en_saison': '1'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-hour': WINTER,
    'exactly-fourteen-degrees': {**WINTER, 'T_ext': '14'},
    'just-below-fourteen-degrees': {**WINTER, 'T_ext': '13.9'},
    'warm-hour': {**WINTER, 'T_ext': '19'},
    'cold-hour-in-summer': {**WINTER, 'T_ext': '9', 'en_saison': '0'},
    'house-without-heating-energy': {**WINTER, 'Cef_ch': '0'},
    'refused-no-degree-hours': {**WINTER, 'DHU': '0'},
    'refused-negative-energy': {**WINTER, 'Cef_ch': '-1'},
    'refused-no-floor-area': {**WINTER, 'SREF': '0'},
    'refused-half-a-season': {**WINTER, 'en_saison': '0.5'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'ecart: theta_base > T_ext -> theta_base >= T_ext': 'The difference is 0 at the limit in both forms.',
    'domain: DHU > 0 -> DHU >= 0': 'The need would then divide by zero, which is refused too.',
}
