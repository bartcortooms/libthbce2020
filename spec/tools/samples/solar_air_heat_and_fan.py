from samples import pick


def draw(rng):
    heats = rng.random() < 0.8
    out = pick(rng, -10, 13) if heats else pick(rng, 14, 36)
    return {
        'B_chauffage': pick(rng, 50, 6000, 0) if heats else '0', 'mode': 'heats-the-house' if heats else 'cools-the-panels',
        'Q_soufflage': rng.choice(['0', '100', '400', pick(rng, 100, 400)]), 'T_soufflage': str(round(float(out) + float(pick(rng, 5, 45)), 1)), 'T_ext': out,
        'T_consigne': rng.choice(['19', '16', '7']), 'q_pertes': pick(rng, 0, 60)}


HOUR = {'B_chauffage': '3000', 'mode': 'heats-the-house', 'Q_soufflage': '150', 'T_soufflage': '29', 'T_ext': '5', 'T_consigne': '19', 'q_pertes': '45'}
SUMMER = {**HOUR, 'B_chauffage': '0', 'mode': 'cools-the-panels', 'Q_soufflage': '300', 'T_soufflage': '49', 'T_ext': '28'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'less-heat-than-the-house-needs': HOUR,
    'more-heat-than-the-house-needs': {**HOUR, 'B_chauffage': '500'},
    'exactly-the-heat-that-the-house-needs': {**HOUR, 'B_chauffage': '1224'},
    'fan-off': {**HOUR, 'Q_soufflage': '0', 'T_soufflage': '4'},
    'air-exactly-twenty-five-and-a-half-above-the-setpoint': {**HOUR, 'Q_soufflage': '400', 'T_soufflage': '44.5'},
    'air-too-warm-for-the-rooms': {**HOUR, 'Q_soufflage': '400', 'T_soufflage': '44.6'},
    'air-as-cold-as-outside': {**HOUR, 'T_soufflage': '5'},
    'only-cools-the-panels': SUMMER,
    'very-hot-panels': {**SUMMER, 'Q_soufflage': '400', 'T_soufflage': '60'},
    'summer-with-the-fan-off': {**SUMMER, 'Q_soufflage': '0'},
    'leaks-larger-than-the-flow': {**HOUR, 'Q_soufflage': '100', 'q_pertes': '120'},
    'refused-negative-need': {**HOUR, 'B_chauffage': '-1'},
    'refused-need-in-the-other-mode': {**HOUR, 'mode': 'cools-the-panels'},
    'refused-heating-without-a-need': {**HOUR, 'B_chauffage': '0'},
    'refused-negative-flow': {**HOUR, 'Q_soufflage': '-1'},
    'refused-negative-leaks': {**HOUR, 'q_pertes': '-1'},
    'refused-air-colder-than-outside': {**HOUR, 'T_soufflage': '4.9'},
    'refused-absolute-zero': {**HOUR, 'T_ext': '-273'},
}
