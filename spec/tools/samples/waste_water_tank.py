from samples import pick


def draw(rng):
    size = rng.randint(5, 80) * 100
    before = rng.choice([0, size]) if rng.random() < 0.3 else rng.randint(0, size)
    ran_in = 0 if rng.random() < 0.2 else rng.randint(0, 900)
    warm = float(pick(rng, 21, 40))
    used = rng.uniform(0, 1.1 if rng.random() < 0.3 else 0.5) * (before + ran_in) * 1.163 * (warm - 5)
    return {'T_EG_hor': pick(rng, 33, 48), 'V_EG_hor': pick(rng, 0, 900) if rng.random() < 0.8 else '0', 'V_tot_GW': str(size), 'UA_s_GW': pick(rng, 0, 30),
            'Statut_UA_GW': rng.choice(['certified', 'justified', 'default']), 'L_vc_coll_e': pick(rng, 0, 60, 0), 'UA_collecteur_GW': pick(rng, 0.1, 0.8, 2),
            'V_z_GW_1': str(before), 'theta_z_GW_1': str(warm), 'Pe_GW_1': str(round(before / size * 20 * (warm - 20), 1)), 'V_c_GW_1': str(ran_in),
            'theta_c_GW_1': pick(rng, 22, 42), 'Q_fou_PAC_1': str(1 + round(used))}


# Invented numbers: a tank of 3000 L for 20 flats.
HOUR = {'T_EG_hor': '34', 'V_EG_hor': '300', 'V_tot_GW': '3000', 'UA_s_GW': '10', 'Statut_UA_GW': 'default', 'L_vc_coll_e': '30', 'UA_collecteur_GW': '0.4', 'V_z_GW_1': '1200',
        'theta_z_GW_1': '31', 'Pe_GW_1': '52', 'V_c_GW_1': '250', 'theta_c_GW_1': '32.5', 'Q_fou_PAC_1': '9000'}
FIRST = {**HOUR, 'V_z_GW_1': '0', 'theta_z_GW_1': '33', 'Pe_GW_1': '0', 'V_c_GW_1': '0', 'theta_c_GW_1': '33', 'Q_fou_PAC_1': '1'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'an-ordinary-hour': HOUR,
    'the-first-hour': {**FIRST, 'Q_fou_PAC_1': '0'},
    'first-water-in-an-empty-tank': {**FIRST, 'V_c_GW_1': '250', 'theta_c_GW_1': '32.5', 'Q_fou_PAC_1': '0'},
    'machine-at-rest': {**HOUR, 'Q_fou_PAC_1': '0'},
    'no-waste-water-in-this-hour': {**HOUR, 'V_EG_hor': '0', 'T_EG_hor': '33'},
    'no-waste-water-in-the-hour-before': {**HOUR, 'V_c_GW_1': '0'},
    'a-few-litres-in-a-long-pipe': {**HOUR, 'V_EG_hor': '3', 'L_vc_coll_e': '60'},
    'just-enough-water-to-stay-above-the-air': {**HOUR, 'V_EG_hor': '10', 'L_vc_coll_e': '29.075'},
    'a-tank-that-runs-over': {**HOUR, 'V_z_GW_1': '2900', 'V_c_GW_1': '400', 'Q_fou_PAC_1': '0'},
    'a-tank-that-is-just-full': {**HOUR, 'V_z_GW_1': '2750', 'Q_fou_PAC_1': '0'},
    'a-tank-that-is-just-emptied': {**HOUR, 'Q_fou_PAC_1': '43845.1'},
    'more-heat-than-the-water-has': {**HOUR, 'Q_fou_PAC_1': '50000'},
    'a-certified-tank': {**HOUR, 'Statut_UA_GW': 'certified'},
    'a-tested-tank': {**HOUR, 'Statut_UA_GW': 'justified'},
    'a-tank-colder-than-the-air': {**HOUR, 'theta_z_GW_1': '18', 'Pe_GW_1': '-9.6'},
    'a-pipe-without-loss': {**HOUR, 'UA_collecteur_GW': '0'},
    'greatest-loss-that-is-allowed': {**HOUR, 'V_tot_GW': '1200', 'UA_s_GW': '1163'},
    'a-tank-without-loss': {**HOUR, 'UA_s_GW': '0', 'Pe_GW_1': '0'},
    'refused-a-loss-that-is-too-great': {**HOUR, 'V_tot_GW': '1200', 'UA_s_GW': '1164'},
    'refused-a-tank-without-volume': {**FIRST, 'V_tot_GW': '0'},
    'refused-more-water-than-fits': {**HOUR, 'V_z_GW_1': '3001'},
    'refused-water-of-five-degrees': {**HOUR, 'theta_z_GW_1': '5'},
    'refused-negative-water': {**HOUR, 'V_EG_hor': '-1'},
    'refused-negative-water-before': {**HOUR, 'V_c_GW_1': '-1'},
    'refused-negative-level': {**HOUR, 'V_z_GW_1': '-1'},
    'refused-negative-loss': {**HOUR, 'UA_s_GW': '-1'},
    'refused-negative-loss-of-the-pipe': {**HOUR, 'UA_collecteur_GW': '-0.1'},
    'refused-negative-length': {**HOUR, 'L_vc_coll_e': '-1'},
    'refused-machine-that-takes-heat': {**HOUR, 'Q_fou_PAC_1': '-1'},
}
