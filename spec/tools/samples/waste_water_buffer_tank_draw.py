from samples import pick


def draw(rng):
    machines, power = rng.randint(1, 3), rng.randint(3, 25) * 1000
    load = 0 if rng.random() < 0.2 else rng.randint(1, 20) / 20
    return {'V_ballon_amont': rng.choice(['300', '500', '1000', '2000']), 'R_dim': str(machines), 'theta_ballon_1': pick(rng, 5, 40), 'phi_rejet_1': str(-round(load * power * machines))}


HOUR = {'V_ballon_amont': '1000', 'R_dim': '1', 'theta_ballon_1': '26', 'phi_rejet_1': '-7000'}
# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'one-machine': HOUR,
    'three-machines': {**HOUR, 'R_dim': '3', 'phi_rejet_1': '-21000'},
    'machine-at-rest': {**HOUR, 'phi_rejet_1': '0'},
    'small-buffer-tank': {**HOUR, 'V_ballon_amont': '300'},
    'cooled-below-zero': {**HOUR, 'theta_ballon_1': '2', 'phi_rejet_1': '-9000'},
    'refused-no-buffer-tank': {**HOUR, 'V_ballon_amont': '0'},
    'refused-half-a-machine': {**HOUR, 'R_dim': '1.5'},
    'refused-no-machine': {**HOUR, 'R_dim': '0'},
    'refused-a-machine-that-gives-heat-to-its-source': {**HOUR, 'phi_rejet_1': '10'},
}
