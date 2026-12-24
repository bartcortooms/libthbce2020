from samples import pick


def draw(rng):
    size = rng.choice([500, 1000, 1500, 3000])
    level = rng.choice([0, rng.randint(1, size), rng.randint(1, size), rng.randint(1, size // 5)])
    setpoint, cold = rng.choice(['55', '55', pick(rng, 50, 70)]), pick(rng, 5, 18)
    room = int((size - level) * 1.163 * (float(setpoint) - float(cold)))
    return {'V_tot': str(size), 'Q_fou_PAC': str(rng.choice([0, room, rng.randint(0, room), rng.randint(0, room), rng.randint(0, room)])), 'theta_c_base': setpoint, 'theta_cw': cold,
            'V_z': str(level), 'theta_zB_av': pick(rng, 35, 60), 'theta_zH_av': pick(rng, 35, 60)}


HOUR = {'V_tot': '1000', 'Q_fou_PAC': '11630', 'theta_c_base': '55', 'theta_cw': '15', 'V_z': '600', 'theta_zB_av': '53', 'theta_zH_av': '51'}
LITTLE = {**HOUR, 'V_z': '100', 'Q_fou_PAC': '23260'}
# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'less-new-water-than-there-was': HOUR,
    'more-new-water-than-there-was': LITTLE,
    'as-much-new-water-as-there-was': {**HOUR, 'V_z': '250'},
    'fills-the-tank': {**HOUR, 'V_z': '750'},
    'machine-at-rest': {**HOUR, 'Q_fou_PAC': '0'},
    'fills-an-empty-tank': {**HOUR, 'V_z': '0'},
    'empty-tank-stays-empty': {**HOUR, 'V_z': '0', 'Q_fou_PAC': '0'},
    'higher-setpoint': {**HOUR, 'theta_c_base': '65'},
    'tank-warmer-than-the-new-water': {**HOUR, 'theta_zB_av': '60', 'theta_zH_av': '58'},
    'fills-the-tank-but-for-rounding': {**HOUR, 'V_z': '750.000001'},
    'refused-more-water-than-fits': {**HOUR, 'V_z': '751'},
    'refused-no-volume': {**HOUR, 'V_tot': '0', 'V_z': '0', 'Q_fou_PAC': '0'},
    'refused-negative-level': {**HOUR, 'V_z': '-1'},
    'refused-negative-heat': {**HOUR, 'Q_fou_PAC': '-1'},
    'refused-setpoint-as-cold-as-the-cold-water': {**HOUR, 'theta_c_base': '15'},
}
AT_THE_LIMIT = {
    'domain: theta_c_base > theta_cw -> theta_c_base >= theta_cw': 'with both equal the volume is found by dividing by zero, which is refused too',
}
