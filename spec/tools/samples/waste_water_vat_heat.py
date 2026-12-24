from samples import pick


def draw(rng):
    zone, came = rng.randint(4, 40) * 100, rng.randint(0, 5000)
    first, new = pick(rng, 8, 32), pick(rng, 24, 38)
    stays = min(zone, came)
    machines, power = rng.randint(1, 3), rng.randint(5, 40) * 1000
    load = 0 if rng.random() < 0.2 else rng.randint(1, 20) / 20
    return {'h': str(rng.randint(2, 8760)), 'theta_EGech_moy': str(round((float(first) + float(new)) / 2, 1)), 'V_PR': str(zone - stays), 'V_PS': str(stays), 'V_NR': str(stays), 'V_NS': str(max(0, came - zone)),
            'theta_PR': str(round(float(first) + 1, 1)), 'theta_PS': first, 'theta_NR': new, 'theta_NS': new, 'S_ech': rng.choice(['2', '5', '10', '20', '40']), 'UA_surface': '170',
            'theta_EGmin': '6', 'theta_amont_min': '1', 'V_ballon_amont': rng.choice(['300', '500', '1000', '2000']), 'R_dim': str(machines), 'theta_ballon_1': pick(rng, 5, 40),
            'phi_rejet_1': str(-round(load * power * machines * 0.4)), 'T_charge_1': str(load), 'P_max_PAC_1': str(power)}


# Invented numbers: 20 m2 of exchangers and a buffer tank of 1000 L for one machine of 15 kW.
HOUR = {'h': '400', 'theta_EGech_moy': '24', 'V_PR': '900', 'V_PS': '300', 'V_NR': '300', 'V_NS': '0', 'theta_PR': '22', 'theta_PS': '16', 'theta_NR': '32', 'theta_NS': '32', 'S_ech': '20',
        'UA_surface': '170', 'theta_EGmin': '6', 'theta_amont_min': '1', 'V_ballon_amont': '1000', 'R_dim': '1', 'theta_ballon_1': '26', 'phi_rejet_1': '-7000', 'T_charge_1': '0.7',
        'P_max_PAC_1': '15000'}
REST = {**HOUR, 'phi_rejet_1': '0', 'T_charge_1': '0'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'limited-by-the-buffer-tank-and-the-machine': HOUR,
    'limited-by-the-exchangers': {**HOUR, 'S_ech': '2'},
    'limited-by-the-coldest-water-between-vat-and-machine': {**HOUR, 'S_ech': '2', 'theta_ballon_1': '3', 'phi_rejet_1': '-6000'},
    'limited-by-the-heat-of-the-water': {**HOUR, 'V_PR': '100', 'V_PS': '50', 'V_NR': '50'},
    'waste-water-as-cold-as-it-may-be': {**HOUR, 'theta_EGech_moy': '6', 'theta_PR': '6', 'theta_PS': '6', 'theta_NR': '6', 'theta_NS': '6', 'theta_ballon_1': '5'},
    'one-part-below-the-lowest-temperature': {**HOUR, 'theta_PS': '4', 'V_PR': '100', 'V_PS': '50', 'V_NR': '50'},
    'machine-at-rest-and-a-colder-buffer-tank': {**REST, 'theta_ballon_1': '20'},
    'machine-at-rest-and-an-equally-warm-buffer-tank': {**REST, 'theta_ballon_1': '24'},
    'machine-at-rest-and-a-warmer-buffer-tank': REST,
    'more-water-than-the-zone-holds': {**HOUR, 'V_PR': '0', 'V_PS': '1200', 'V_NR': '1200', 'V_NS': '400'},
    'three-machines': {**HOUR, 'R_dim': '3', 'phi_rejet_1': '-21000'},
    'a-buffer-tank-that-the-machine-cooled-below-its-limit': {**HOUR, 'theta_ballon_1': '2', 'phi_rejet_1': '-9000', 'theta_EGech_moy': '-3', 'theta_PR': '-3', 'theta_PS': '-3', 'theta_NR': '-3', 'theta_NS': '-3'},
    'other-limits-of-temperature': {**HOUR, 'theta_EGmin': '8', 'theta_amont_min': '3', 'V_PR': '100', 'V_PS': '50', 'V_NR': '50'},
    'without-exchangers': {**HOUR, 'S_ech': '0'},
    'a-machine-without-power': {**HOUR, 'P_max_PAC_1': '0'},
    'the-first-hour-of-the-year': {**REST, 'h': '1', 'theta_ballon_1': '20'},
    'the-second-hour-of-the-year': {**REST, 'h': '2', 'theta_ballon_1': '20'},
    'refused-hour-0': {**HOUR, 'h': '0'},
    'refused-half-an-hour': {**HOUR, 'h': '2.5'},
    'refused-no-buffer-tank': {**HOUR, 'V_ballon_amont': '0'},
    'refused-negative-volume': {**HOUR, 'V_PR': '-1'},
    'refused-negative-volume-that-leaves': {**HOUR, 'V_PS': '-1'},
    'refused-negative-new-volume': {**HOUR, 'V_NR': '-1'},
    'refused-negative-new-volume-that-leaves': {**HOUR, 'V_NS': '-1'},
    'refused-negative-area': {**HOUR, 'S_ech': '-1'},
    'refused-no-coefficient': {**HOUR, 'UA_surface': '0'},
    'refused-half-a-machine': {**HOUR, 'R_dim': '1.5'},
    'refused-no-machine': {**HOUR, 'R_dim': '0'},
    'refused-a-machine-that-gives-heat-to-its-source': {**HOUR, 'phi_rejet_1': '10'},
    'refused-a-load-above-one': {**HOUR, 'T_charge_1': '1.1'},
    'refused-a-negative-load': {**HOUR, 'T_charge_1': '-0.1'},
    'refused-a-negative-power': {**HOUR, 'P_max_PAC_1': '-1'},
}
