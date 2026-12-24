from samples import pick


def draw(rng):
    return {'P_pompe': str(rng.randint(20, 1500)), 'tau_charge': '0' if rng.random() < 0.3 else pick(rng, 0.01, 1, 2)}


HOUR = {'P_pompe': '180', 'tau_charge': '0.4'}
# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'part-load': HOUR,
    'hardly-any-load': {**HOUR, 'tau_charge': '0.001'},
    'full-load': {**HOUR, 'tau_charge': '1'},
    'machine-at-rest': {**HOUR, 'tau_charge': '0'},
    'no-pump': {**HOUR, 'P_pompe': '0'},
    'refused-negative-power': {**HOUR, 'P_pompe': '-1'},
    'refused-negative-load': {**HOUR, 'tau_charge': '-0.1'},
    'refused-load-above-one': {**HOUR, 'tau_charge': '1.1'},
}
