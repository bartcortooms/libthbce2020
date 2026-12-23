from samples import pick


def day(rng, low, high):
    return [pick(rng, low, high) for _ in range(24)]


def draw(rng):
    j = rng.choice([1, 2, 365, rng.randint(2, 365), rng.randint(2, 365), rng.randint(2, 365)])
    base = rng.uniform(-10, 28)
    return {'j': str(j), 'T_e': [] if j == 1 and rng.random() < 0.7 else day(rng, base - 6, base + 6),
            'theta_rm_previous': pick(rng, base - 5, base + 5)}


# A day with 12 °C on average: 6 °C at night and 18 °C in the afternoon.
MILD = ['6'] * 6 + ['9'] * 3 + ['12'] * 3 + ['18'] * 6 + ['15'] * 3 + ['12'] * 3
WARM = {'j': '180', 'T_e': [str(int(t) + 10) for t in MILD], 'theta_rm_previous': '17'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'warm-day-in-june': WARM,
    'first-day': {'j': '1', 'T_e': [], 'theta_rm_previous': '0'},
    'first-day-ignores-what-it-is-given': {'j': '1', 'T_e': MILD, 'theta_rm_previous': '9'},
    'second-day-has-a-fifth-of-the-first': {'j': '2', 'T_e': MILD, 'theta_rm_previous': '0'},
    'constant-weather-changes-nothing': {'j': '200', 'T_e': ['16'] * 24, 'theta_rm_previous': '16'},
    'frost': {'j': '20', 'T_e': [str(int(t) - 20) for t in MILD], 'theta_rm_previous': '-3'},
    'last-day': {'j': '365', 'T_e': MILD, 'theta_rm_previous': '4'},
    'refused-23-hours': {**WARM, 'T_e': WARM['T_e'][:23]},
    'refused-25-hours': {**WARM, 'T_e': [*WARM['T_e'], '20']},
    'refused-day-0': {**WARM, 'j': '0'},
    'refused-day-366': {**WARM, 'j': '366'},
    'refused-half-a-day': {**WARM, 'j': '1.5'},
}
