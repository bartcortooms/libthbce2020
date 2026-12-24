from samples import pick


def draw(rng):
    return {'V_tot': pick(rng, 300, 5000, 0), 'Statut_UA': rng.choice(['certified', 'justified', 'default']), 'UA_S': pick(rng, 0.5, 12, 2), 'theta_amb': pick(rng, -5, 30),
            'theta_b1_prev': pick(rng, 15, 60), 'theta_b2_prev': pick(rng, 25, 60), 'theta_b3_prev': pick(rng, 40, 60), 'theta_b4_prev': pick(rng, 50, 60)}


TANK = {'V_tot': '1500', 'Statut_UA': 'certified', 'UA_S': '4.6', 'theta_amb': '18', 'theta_b1_prev': '60', 'theta_b2_prev': '60', 'theta_b3_prev': '60', 'theta_b4_prev': '60'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'first-hour-of-the-year': TANK,
    'after-a-large-draw': {**TANK, 'theta_b1_prev': '22', 'theta_b2_prev': '31', 'theta_b3_prev': '52', 'theta_b4_prev': '59'},
    'tested-and-not-certified': {**TANK, 'Statut_UA': 'justified'},
    'nothing-is-known-of-the-insulation': {**TANK, 'Statut_UA': 'default'},
    'default-ignores-what-was-entered': {**TANK, 'Statut_UA': 'default', 'UA_S': '0'},
    'small-tank': {**TANK, 'Statut_UA': 'default', 'V_tot': '300'},
    'as-warm-as-the-room': {**TANK, 'theta_b1_prev': '18', 'theta_b2_prev': '18', 'theta_b3_prev': '18', 'theta_b4_prev': '18'},
    'no-losses-at-all': {**TANK, 'UA_S': '0'},
    'refused-tank-without-water': {**TANK, 'V_tot': '0'},
    'refused-negative-loss': {**TANK, 'UA_S': '-1'},
}

AT_THE_LIMIT = {
    'domain: V_tot > 0 -> V_tot >= 0': 'Refused either way: the share of a zone in the volume divides by it.',
}
