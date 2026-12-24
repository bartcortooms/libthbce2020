from samples import pick


def draw(rng):
    size = rng.choice([500, 1000, 1500, 3000])
    return {'V_tot': str(size), 'V_z': str(rng.choice([0, size, rng.randint(1, size), rng.randint(1, size), rng.randint(1, size)])), 'theta_c_base': rng.choice(['55', '55', pick(rng, 50, 70)]), 'theta_cw': pick(rng, 5, 18)}


HOUR = {'V_tot': '1000', 'V_z': '700', 'theta_c_base': '55', 'theta_cw': '10'}
# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'partly-filled': HOUR,
    'full': {**HOUR, 'V_z': '1000'},
    'empty': {**HOUR, 'V_z': '0'},
    'full-but-for-rounding': {**HOUR, 'V_z': '1000.000001'},
    'higher-setpoint': {**HOUR, 'theta_c_base': '65'},
    'refused-no-tank': {**HOUR, 'V_tot': '0', 'V_z': '0'},
    'refused-negative-level': {**HOUR, 'V_z': '-1'},
    'refused-more-water-than-fits': {**HOUR, 'V_z': '1001'},
    'refused-setpoint-as-cold-as-the-cold-water': {**HOUR, 'theta_c_base': '10'},
}
