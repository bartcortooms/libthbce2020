from samples import pick


def draw(rng):
    return {'j': rng.choice(['1', '2', '365', str(rng.randint(2, 365))]), 'IHJ': rng.choice(['1', '1', '2', '24', str(rng.randint(2, 24))]),
            'theta_op_1': pick(rng, 15, 32, 1), 'Topjmax_previous': rng.choice(['0', pick(rng, 15, 32, 1), pick(rng, 15, 32, 1)]),
            'Topj_1_max_previous': pick(rng, 15, 32, 1)}


# An afternoon in July, the day after a day that reached 27 °C.
AFTERNOON = {'j': '195', 'IHJ': '16', 'theta_op_1': '26.8', 'Topjmax_previous': '26.4', 'Topj_1_max_previous': '27'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'afternoon-that-gets-warmer': AFTERNOON,
    'evening-that-cools-down': {**AFTERNOON, 'IHJ': '22', 'theta_op_1': '25.1', 'Topjmax_previous': '27.3'},
    'last-hour-of-the-day': {**AFTERNOON, 'IHJ': '24', 'theta_op_1': '24.8', 'Topjmax_previous': '27.3'},
    'change-of-day': {**AFTERNOON, 'j': '196', 'IHJ': '1', 'theta_op_1': '24.6', 'Topjmax_previous': '27.3'},
    'hottest-at-midnight': {**AFTERNOON, 'j': '196', 'IHJ': '1', 'theta_op_1': '27.5', 'Topjmax_previous': '27.3'},
    'second-hour-of-the-day': {**AFTERNOON, 'IHJ': '2', 'theta_op_1': '24.3', 'Topjmax_previous': '0'},
    'first-hour-of-the-year': {'j': '1', 'IHJ': '1', 'theta_op_1': '18', 'Topjmax_previous': '0', 'Topj_1_max_previous': '0'},
    'first-day-ignores-what-it-is-given': {'j': '1', 'IHJ': '9', 'theta_op_1': '19', 'Topjmax_previous': '18.5', 'Topj_1_max_previous': '30'},
    'second-day-gets-the-first': {'j': '2', 'IHJ': '1', 'theta_op_1': '18.7', 'Topjmax_previous': '19.4', 'Topj_1_max_previous': '0'},
    'day-below-zero': {'j': '20', 'IHJ': '1', 'theta_op_1': '-3', 'Topjmax_previous': '0', 'Topj_1_max_previous': '1'},
    'last-hour-of-the-year': {'j': '365', 'IHJ': '24', 'theta_op_1': '19', 'Topjmax_previous': '20', 'Topj_1_max_previous': '19.5'},
    'day-below-zero-goes-on': {'j': '20', 'IHJ': '2', 'theta_op_1': '-4', 'Topjmax_previous': '0', 'Topj_1_max_previous': '1'},
    'refused-day-366': {**AFTERNOON, 'j': '366', 'IHJ': '1'},
    'refused-day-0': {**AFTERNOON, 'j': '0'},
    'refused-hour-0': {**AFTERNOON, 'IHJ': '0'},
    'refused-hour-25': {**AFTERNOON, 'IHJ': '25'},
    'refused-half-an-hour': {**AFTERNOON, 'IHJ': '7.5'},
}
