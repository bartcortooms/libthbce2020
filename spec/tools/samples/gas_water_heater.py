from samples import pick


def draw(rng):
    kind = rng.choice(['without-tank', 'without-tank', 'tank', 'condensing-tank'])
    power = rng.choice(['9', '10', '21', '24', pick(rng, 4, 30, 1)])
    heaters = rng.choice(['1', '1', '1', '2'])
    most = int(float(power) * float(heaters) * 1000)
    fuel = rng.choice(['natural-gas', 'natural-gas', 'lpg'])
    enabled = rng.choice(['0', '1', '1', '1', '1', '1'])
    worked = rng.choice(['0', '3', '3'])
    return {
        'type_appareil': kind,
        'type_combustible': fuel,
        'grand_et_rapide': rng.choice(['yes', 'no']),
        'P_ngen': power,
        'R_dim': heaters,
        'id_raccord_gnr': rng.choice(['permanent', 'isolated']),
        'id_pos_gen': rng.choice(['0', '1', '1', '1']),
        'id_pertes_parois': rng.choice(['no-fan', 'fan', 'flue-damper']),
        'statut_R_pn': rng.choice(['certified', 'default']),
        'R_pn_saisi': rng.choice(['98', pick(rng, 78, 108, 1)]),
        'statut_Q_po_30': rng.choice(['measured', 'default']),
        'Q_po_30_saisi': rng.choice(['0', pick(rng, 20, 400, 0), pick(rng, 20, 400, 0)]),
        'statut_Waux_nom': rng.choice(['measured', 'default']),
        'Waux_nom_saisi': rng.choice(['0', pick(rng, 20, 90, 0), pick(rng, 20, 90, 0)]),
        'Wveille_saisi': rng.choice(['0', '0', pick(rng, 1, 12, 0)]),
        'P_veilleuse': rng.choice(['0', '0', '129', pick(rng, 60, 200, 0)]),
        'theta_fonct_min': rng.choice(['20', '20', '30', pick(rng, 20, 60, 0)]),
        'Q_req': '0' if enabled == '0' else rng.choice(['0', '0', str(most), pick(rng, 1, most), pick(rng, 50, 3000), pick(rng, 50, 3000), pick(rng, most, 2 * most)]),
        'theta_aval_ecs': rng.choice(['55', '55', '50', pick(rng, 5, 70)]),
        'theta_amb': rng.choice(['20', '20', '23', pick(rng, -5, 40)]),
        'id_encl': enabled,
        'id_a_fonctionne_1': worked,
        'R_fonctecs_1': '0' if worked == '0' else rng.choice(['1', pick(rng, 0.01, 0.6, 2)]),
        'Q_P0prev_1': pick(rng, 0, 700, 0),
    }


# Everything by default, on a winter day. Water less air is not 30 K, so the exponent counts.
PLAIN = {
    'type_appareil': 'without-tank', 'type_combustible': 'natural-gas', 'grand_et_rapide': 'no', 'P_ngen': '21', 'R_dim': '1',
    'id_raccord_gnr': 'isolated', 'id_pos_gen': '1', 'id_pertes_parois': 'no-fan',
    'statut_R_pn': 'default', 'R_pn_saisi': '88', 'statut_Q_po_30': 'default', 'Q_po_30_saisi': '110', 'statut_Waux_nom': 'default', 'Waux_nom_saisi': '45',
    'Wveille_saisi': '0', 'P_veilleuse': '0', 'theta_fonct_min': '20', 'Q_req': '1000', 'theta_aval_ecs': '55', 'theta_amb': '20', 'id_encl': '1',
    'id_a_fonctionne_1': '0', 'R_fonctecs_1': '0', 'Q_P0prev_1': '0',
}
KNOWN = {**PLAIN, 'statut_R_pn': 'certified', 'statut_Q_po_30': 'measured', 'statut_Waux_nom': 'measured', 'Wveille_saisi': '3', 'id_pertes_parois': 'fan'}
REST = {**KNOWN, 'Q_req': '0', 'id_a_fonctionne_1': '3', 'R_fonctecs_1': '0.2', 'Q_P0prev_1': '130'}
LASTING = {**REST, 'id_raccord_gnr': 'permanent'}
TANK = {**PLAIN, 'type_appareil': 'tank', 'P_ngen': '18'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'default-heater-without-a-tank': PLAIN,
    'certified-heater-without-a-tank': KNOWN,
    'heater-below-10-kW': {**PLAIN, 'P_ngen': '9.9'},
    'heater-of-exactly-10-kW': {**PLAIN, 'P_ngen': '10'},
    'default-heater-with-a-tank': TANK,
    'default-heater-with-a-large-and-fast-tank': {**TANK, 'grand_et_rapide': 'yes'},
    'large-and-fast-means-nothing-without-a-tank': {**PLAIN, 'grand_et_rapide': 'yes'},
    'condensing-heater-with-a-tank': {**TANK, 'type_appareil': 'condensing-tank'},
    'condensing-heater-on-lpg': {**TANK, 'type_appareil': 'condensing-tank', 'type_combustible': 'lpg'},
    'demand-exactly-at-full-power': {**KNOWN, 'Q_req': '21000'},
    'demand-just-above-full-power': {**KNOWN, 'Q_req': '21000.5'},
    'demand-far-too-large': {**KNOWN, 'Q_req': '35000'},
    'rest-after-work': REST,
    'rest-after-rest': {**REST, 'id_a_fonctionne_1': '0', 'R_fonctecs_1': '0'},
    'rest-after-a-whole-hour-of-work': {**REST, 'R_fonctecs_1': '1'},
    'connected-rest-after-work-with-warmer-water': {**LASTING, 'Q_P0prev_1': '210'},
    'connected-rest-after-work-with-cooler-water': {**LASTING, 'Q_P0prev_1': '40'},
    'connected-rest-after-rest': {**LASTING, 'id_a_fonctionne_1': '0', 'R_fonctecs_1': '0', 'Q_P0prev_1': '210'},
    'connected-heater-at-work': {**KNOWN, 'id_raccord_gnr': 'permanent'},
    'day-without-hot-water': {**REST, 'id_encl': '0'},
    'connected-on-a-day-without-hot-water': {**LASTING, 'id_encl': '0'},
    'rest-without-a-fan': {**REST, 'id_pertes_parois': 'no-fan'},
    'rest-with-a-damper': {**REST, 'id_pertes_parois': 'flue-damper'},
    'outside-the-heated-volume': {**KNOWN, 'id_pos_gen': '0', 'theta_amb': '8'},
    'pilot-light-at-work': {**PLAIN, 'P_veilleuse': '129'},
    'pilot-light-at-rest': {**REST, 'P_veilleuse': '129'},
    'water-below-the-lowest-temperature': {**KNOWN, 'theta_aval_ecs': '15', 'theta_amb': '12'},
    'lowest-temperature-of-30': {**KNOWN, 'theta_aval_ecs': '25', 'theta_fonct_min': '30', 'theta_amb': '12'},
    'air-warmer-than-the-water': {**KNOWN, 'theta_aval_ecs': '30', 'theta_amb': '36'},
    'water-exactly-30-K-warmer': {**KNOWN, 'theta_aval_ecs': '50'},
    'water-of-100-degrees': {**KNOWN, 'theta_aval_ecs': '100', 'theta_fonct_min': '100'},
    'two-equal-heaters': {**KNOWN, 'R_dim': '2', 'Q_req': '5000'},
    'two-equal-heaters-too-weak': {**KNOWN, 'R_dim': '2', 'Q_req': '50000'},
    'nothing-lost-at-rest-and-no-electricity': {**KNOWN, 'Q_po_30_saisi': '0', 'Waux_nom_saisi': '0', 'Wveille_saisi': '0'},
    'efficiency-just-below-the-limit': {**KNOWN, 'R_pn_saisi': '110.9'},
    'refused-efficiency-just-above-the-limit': {**KNOWN, 'R_pn_saisi': '111.001'},
    'refused-efficiency-just-above-the-limit-of-lpg': {**KNOWN, 'R_pn_saisi': '109.001', 'type_combustible': 'lpg'},
    'refused-efficiency-of-zero': {**KNOWN, 'R_pn_saisi': '0'},
    'entered-efficiency-of-zero-without-effect': {**PLAIN, 'R_pn_saisi': '0'},
    'refused-no-power': {**KNOWN, 'P_ngen': '0'},
    'refused-no-heater': {**KNOWN, 'R_dim': '0'},
    'refused-negative-demand': {**KNOWN, 'Q_req': '-1'},
    'refused-demand-on-a-day-without-hot-water': {**KNOWN, 'id_encl': '0'},
    'refused-water-too-hot': {**KNOWN, 'theta_aval_ecs': '100.5'},
    'refused-lowest-temperature-too-low': {**KNOWN, 'theta_fonct_min': '19.5'},
    'refused-lowest-temperature-too-high': {**KNOWN, 'theta_fonct_min': '100.5'},
    'refused-negative-loss': {**KNOWN, 'Q_po_30_saisi': '-1'},
    'refused-negative-electricity': {**KNOWN, 'Waux_nom_saisi': '-1'},
    'refused-negative-electricity-at-rest': {**KNOWN, 'Wveille_saisi': '-1'},
    'refused-negative-pilot-light': {**KNOWN, 'P_veilleuse': '-1'},
    'refused-negative-loss-before': {**REST, 'Q_P0prev_1': '-1'},
    'refused-more-than-an-hour-before': {**REST, 'R_fonctecs_1': '1.1'},
    'refused-work-before-without-duration': {**REST, 'R_fonctecs_1': '0'},
    'refused-duration-before-without-work': {**REST, 'id_a_fonctionne_1': '0'},
    'refused-heating-in-the-hour-before': {**REST, 'id_a_fonctionne_1': '1'},
    'refused-half-inside': {**KNOWN, 'id_pos_gen': '0.5'},
    'refused-half-a-day-of-hot-water': {**REST, 'id_encl': '0.5'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: rendement_PCS < 1 -> rendement_PCS <= 1': 'The limit is calculated: at exactly 111 % ordinary floating-point numbers fall on either side.',
    'domain: P_ngen > 0 -> P_ngen >= 0': 'Refused either way: the load is divided by it.',
    'domain: R_dim > 0 -> R_dim >= 0': 'Refused either way: the demand is divided by it.',
    'domain: R_pn_saisi > 0 -> R_pn_saisi >= 0': 'Refused either way: the gas is divided by it.',
}
