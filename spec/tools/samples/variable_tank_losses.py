from samples import pick


def draw(rng):
    size = rng.choice([500, 1000, 1500, 3000])
    before = rng.choice([size, size, rng.randint(1, size)])
    after = rng.choice([0, before, rng.randint(1, before), rng.randint(1, before), rng.randint(1, before)])
    return {'V_tot': str(size), 'Statut_UA': rng.choice(['certified', 'justified', 'declared', 'default']), 'UA_S': pick(rng, 1, 15), 'theta_amb': pick(rng, 5, 30),
            'V_z': str(after), 'theta_zB_av': pick(rng, 35, 60), 'theta_zH_av': pick(rng, 35, 60), 'V_z_1': str(before), 'theta_zB_1': pick(rng, 35, 60), 'theta_zH_1': pick(rng, 35, 60)}


HOUR = {'V_tot': '1000', 'Statut_UA': 'certified', 'UA_S': '4', 'theta_amb': '20', 'V_z': '600', 'theta_zB_av': '53', 'theta_zH_av': '52', 'V_z_1': '800', 'theta_zB_1': '54', 'theta_zH_1': '52'}
EVEN = {**HOUR, 'V_z': '1000', 'V_z_1': '1000', 'theta_zB_1': '55', 'theta_zH_1': '55', 'theta_zB_av': '55', 'theta_zH_av': '55'}
# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'partly-filled': HOUR,
    'full-and-certified': EVEN,
    'full-and-justified': {**EVEN, 'Statut_UA': 'justified'},
    'full-and-declared': {**EVEN, 'Statut_UA': 'declared'},
    'full-with-the-default': {**EVEN, 'Statut_UA': 'default', 'UA_S': '0'},
    'empty': {**HOUR, 'V_z': '0'},
    'empty-since-the-hour-before': {**HOUR, 'V_z': '0', 'V_z_1': '0'},
    'as-warm-as-the-air': {**EVEN, 'theta_amb': '55'},
    'air-warmer-than-the-water': {**HOUR, 'theta_amb': '60'},
    'full-but-for-rounding': {**EVEN, 'V_z_1': '1000.000001'},
    'loses-all-in-an-hour': {**HOUR, 'UA_S': '1163'},
    'refused-loses-more-than-it-has': {**HOUR, 'UA_S': '1164'},
    'refused-no-tank': {**HOUR, 'V_tot': '0', 'V_z': '0', 'V_z_1': '0'},
    'refused-more-water-than-fits': {**HOUR, 'V_z_1': '1001'},
    'refused-negative-level': {**HOUR, 'V_z': '-1'},
    'refused-more-water-than-before-the-draws': {**HOUR, 'V_z': '801'},
    'refused-negative-loss': {**HOUR, 'UA_S': '-1'},
}
AT_THE_LIMIT = {
    'domain: V_tot > 0 -> V_tot >= 0': 'without a volume the formulas divide by zero, which is refused too',
}
