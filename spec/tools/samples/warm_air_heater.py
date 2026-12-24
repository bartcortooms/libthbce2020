from samples import pick


def draw(rng):
    power = rng.choice(['24', '40', '60', '300', pick(rng, 8, 120, 1), pick(rng, 8, 120, 1), pick(rng, 301, 700, 0)])
    part = str(round(float(power) * rng.choice([0.3, 0.3, 0.3, 0.45]), 2))
    heaters = rng.choice(['1', '1', '1', '2'])
    most = int(float(power) * float(heaters) * 1000)
    middle = float(part) * float(heaters) * 1000
    season = rng.choice(['0', '1', '1', '1', '1', '1', '1'])
    statuses = ['certified', 'tested', 'declared', 'default', 'default']
    return {
        'type_appareil': rng.choice(['standard', 'condensing']),
        'type_combustible': rng.choice(['natural-gas', 'natural-gas', 'lpg']),
        'ventilateur_emission': rng.choice(['yes', 'yes', 'no']),
        'P_ngen': power,
        'P_int': part,
        'R_dim': heaters,
        'id_raccord_gnr': rng.choice(['permanent', 'isolated']),
        'id_pos_gen': rng.choice(['0', '1', '1']),
        'id_pertes_parois': rng.choice(['no-fan', 'fan', 'flue-damper']),
        'statut_R_pn': rng.choice(statuses),
        'R_pn_saisi': pick(rng, 78, 108, 1),
        'statut_R_pint': rng.choice(statuses),
        'R_pint_saisi': pick(rng, 72, 108, 1),
        'statut_Q_po_30': rng.choice(['measured', 'default']),
        'Q_po_30_saisi': rng.choice(['0', pick(rng, 50, 900, 0), pick(rng, 50, 900, 0)]),
        'statut_Waux_nom': rng.choice(['measured', 'default']),
        'Waux_nom_saisi': rng.choice(['0', pick(rng, 100, 2500, 0), pick(rng, 100, 2500, 0)]),
        'Wveille_saisi': rng.choice(['0', pick(rng, 1, 20, 0), pick(rng, 1, 20, 0)]),
        'P_veilleuse': rng.choice(['0', '0', '129', pick(rng, 60, 200, 0)]),
        'theta_fonct_min': rng.choice(['20', '20', '20', '30', pick(rng, 20, 60, 0)]),
        'Q_req': '0' if season == '0' else rng.choice(['0', '0', str(most), pick(rng, 1, int(middle)), pick(rng, 1, int(middle)), pick(rng, int(middle) + 1, most), pick(rng, int(middle) + 1, most), pick(rng, most, 2 * most)]),
        'theta_aval_ch': rng.choice(['19', '16', pick(rng, 5, 30), pick(rng, 15, 25)]),
        'theta_amb': rng.choice(['19', '7', pick(rng, -8, 25), pick(rng, -8, 25)]),
        'Aut_ch': season,
        'id_a_fonctionne_1': rng.choice(['0', '1', '1']),
        'Q_P0prev_1': pick(rng, 0, 500, 0),
    }


# Everything by default, in a plant room of 5 °C, so that a loss at rest exists.
PLAIN = {
    'type_appareil': 'standard', 'type_combustible': 'natural-gas', 'ventilateur_emission': 'yes', 'P_ngen': '40', 'P_int': '12', 'R_dim': '1',
    'id_raccord_gnr': 'isolated', 'id_pos_gen': '1', 'id_pertes_parois': 'fan',
    'statut_R_pn': 'default', 'R_pn_saisi': '92', 'statut_R_pint': 'default', 'R_pint_saisi': '95', 'statut_Q_po_30': 'default', 'Q_po_30_saisi': '300',
    'statut_Waux_nom': 'default', 'Waux_nom_saisi': '900', 'Wveille_saisi': '8', 'P_veilleuse': '0', 'theta_fonct_min': '20',
    'Q_req': '7000', 'theta_aval_ch': '21', 'theta_amb': '5', 'Aut_ch': '1', 'id_a_fonctionne_1': '0', 'Q_P0prev_1': '0',
}
KNOWN = {**PLAIN, 'statut_R_pn': 'certified', 'statut_R_pint': 'certified', 'statut_Q_po_30': 'measured', 'statut_Waux_nom': 'measured'}
REST = {**KNOWN, 'Q_req': '0', 'id_a_fonctionne_1': '1', 'Q_P0prev_1': '150'}
LASTING = {**REST, 'id_raccord_gnr': 'permanent'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'default-heater-below-part-load': PLAIN,
    'default-heater-between-part-load-and-full-load': {**PLAIN, 'Q_req': '26000'},
    'default-condensing-heater': {**PLAIN, 'type_appareil': 'condensing', 'Q_req': '26000'},
    'default-heater-without-a-fan-in-the-room': {**PLAIN, 'ventilateur_emission': 'no'},
    'default-heater-on-lpg': {**PLAIN, 'type_combustible': 'lpg'},
    'certified-heater-below-part-load': KNOWN,
    'certified-heater-above-part-load': {**KNOWN, 'Q_req': '26000'},
    'demand-at-half-of-part-load': {**KNOWN, 'Q_req': '6000'},
    'demand-exactly-at-part-load': {**KNOWN, 'Q_req': '12000'},
    'demand-just-above-part-load': {**KNOWN, 'Q_req': '12000.5'},
    'demand-exactly-at-full-power': {**KNOWN, 'Q_req': '40000'},
    'demand-far-too-large': {**KNOWN, 'Q_req': '66000'},
    'tested-efficiencies': {**KNOWN, 'statut_R_pn': 'tested', 'statut_R_pint': 'tested'},
    'declared-efficiencies': {**KNOWN, 'statut_R_pn': 'declared', 'statut_R_pint': 'declared', 'Q_req': '26000'},
    'declared-efficiencies-above-the-limits': {**KNOWN, 'statut_R_pn': 'declared', 'statut_R_pint': 'declared', 'R_pn_saisi': '108', 'R_pint_saisi': '105', 'Q_req': '26000'},
    'one-efficiency-known': {**PLAIN, 'statut_R_pint': 'certified', 'Q_req': '26000'},
    'heater-of-exactly-300-kW': {**PLAIN, 'P_ngen': '300', 'P_int': '90', 'Q_req': '60000'},
    'heater-of-600-kW': {**PLAIN, 'P_ngen': '600', 'P_int': '180', 'Q_req': '60000'},
    'heater-of-1-kW': {**PLAIN, 'P_ngen': '1', 'P_int': '0.3', 'Q_req': '200'},
    'rest-after-work': REST,
    'rest-after-rest': {**REST, 'id_a_fonctionne_1': '0'},
    'connected-rest-after-work-with-a-larger-loss': {**LASTING, 'Q_P0prev_1': '320'},
    'connected-rest-after-work-with-a-smaller-loss': {**LASTING, 'Q_P0prev_1': '30'},
    'connected-rest-after-rest': {**LASTING, 'id_a_fonctionne_1': '0', 'Q_P0prev_1': '320'},
    'connected-heater-at-work': {**KNOWN, 'id_raccord_gnr': 'permanent'},
    'outside-the-season': {**LASTING, 'Aut_ch': '0', 'P_veilleuse': '129'},
    'rest-without-a-fan': {**REST, 'id_pertes_parois': 'no-fan'},
    'rest-with-a-damper': {**REST, 'id_pertes_parois': 'flue-damper'},
    'outside-the-heated-volume': {**KNOWN, 'id_pos_gen': '0'},
    'heater-in-the-rooms-that-it-warms': {**KNOWN, 'theta_aval_ch': '19', 'theta_amb': '19'},
    'air-around-warmer-than-the-rooms': {**KNOWN, 'theta_amb': '26'},
    'exactly-30-K-warmer': {**KNOWN, 'theta_amb': '-9'},
    'rooms-below-the-lowest-temperature': {**KNOWN, 'theta_aval_ch': '12'},
    'only-the-loss-at-rest-is-a-default': {**KNOWN, 'statut_Q_po_30': 'default'},
    'only-the-electric-power-is-a-default': {**KNOWN, 'statut_Waux_nom': 'default'},
    'declared-at-nominal-power-tested-at-part-load': {**KNOWN, 'statut_R_pn': 'declared', 'statut_R_pint': 'tested', 'R_pn_saisi': '104', 'R_pint_saisi': '99'},
    'defaults-of-a-heater-that-worked-before': {**PLAIN, 'id_a_fonctionne_1': '1', 'Q_P0prev_1': '150'},
    'lowest-temperature-of-100': {**KNOWN, 'theta_fonct_min': '100'},
    'rooms-of-100-degrees': {**KNOWN, 'theta_aval_ch': '100'},
    'lowest-temperature-of-30': {**KNOWN, 'theta_fonct_min': '30'},
    'pilot-light-at-work': {**KNOWN, 'P_veilleuse': '129'},
    'pilot-light-at-rest': {**REST, 'P_veilleuse': '129'},
    'two-equal-heaters': {**KNOWN, 'R_dim': '2', 'Q_req': '52000'},
    'two-equal-heaters-too-weak': {**KNOWN, 'R_dim': '2', 'Q_req': '95000'},
    'nothing-lost-at-rest-and-no-electricity': {**KNOWN, 'Q_po_30_saisi': '0', 'Waux_nom_saisi': '0', 'Wveille_saisi': '0'},
    'efficiency-just-below-the-limit': {**KNOWN, 'R_pint_saisi': '110.9'},
    'refused-efficiency-just-above-the-limit': {**KNOWN, 'R_pn_saisi': '111.001'},
    'refused-part-load-efficiency-above-the-limit': {**KNOWN, 'R_pint_saisi': '111.001'},
    'refused-efficiency-just-above-the-limit-of-lpg': {**KNOWN, 'R_pint_saisi': '109.001', 'type_combustible': 'lpg'},
    'refused-declared-efficiency-above-the-limit': {**KNOWN, 'statut_R_pn': 'declared', 'R_pn_saisi': '112'},
    'refused-efficiency-of-zero': {**KNOWN, 'R_pn_saisi': '0'},
    'refused-part-load-efficiency-of-zero': {**KNOWN, 'R_pint_saisi': '0'},
    'entered-efficiencies-of-zero-without-effect': {**PLAIN, 'R_pn_saisi': '0', 'R_pint_saisi': '0'},
    'refused-no-power': {**KNOWN, 'P_ngen': '0'},
    'refused-no-power-at-part-load': {**KNOWN, 'P_int': '0'},
    'refused-part-load-as-large-as-full-load': {**KNOWN, 'P_int': '40'},
    'refused-part-load-larger-than-full-load': {**KNOWN, 'P_int': '41'},
    'refused-no-heater': {**KNOWN, 'R_dim': '0'},
    'refused-negative-demand': {**KNOWN, 'Q_req': '-1'},
    'refused-demand-outside-the-season': {**KNOWN, 'Aut_ch': '0'},
    'refused-rooms-too-hot': {**KNOWN, 'theta_aval_ch': '100.5'},
    'refused-lowest-temperature-too-low': {**KNOWN, 'theta_fonct_min': '19.5'},
    'refused-lowest-temperature-too-high': {**KNOWN, 'theta_fonct_min': '100.5'},
    'refused-negative-loss': {**KNOWN, 'Q_po_30_saisi': '-1'},
    'refused-negative-electricity': {**KNOWN, 'Waux_nom_saisi': '-1'},
    'refused-negative-electricity-at-rest': {**KNOWN, 'Wveille_saisi': '-1'},
    'refused-negative-pilot-light': {**KNOWN, 'P_veilleuse': '-1'},
    'refused-negative-loss-before': {**REST, 'Q_P0prev_1': '-1'},
    'refused-hot-water-in-the-hour-before': {**REST, 'id_a_fonctionne_1': '3'},
    'refused-half-inside': {**KNOWN, 'id_pos_gen': '0.5'},
    'refused-half-a-season': {**REST, 'Aut_ch': '0.5'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: rendement_PCS < 1 -> rendement_PCS <= 1': 'The limit is calculated: at exactly 111 % ordinary floating-point numbers fall on either side.',
    'allure: Q_fouact <= P_th_int * one_hour -> Q_fouact < P_th_int * one_hour': 'Both lines meet there.',
    'domain: P_ngen > 0 -> P_ngen >= 0': 'Refused either way: the power at part load must be larger than 0 and smaller than this.',
    'domain: R_dim > 0 -> R_dim >= 0': 'Refused either way: the demand is divided by it.',
    'domain: R_pn_saisi > 0 -> R_pn_saisi >= 0': 'Refused either way: the losses are divided by it.',
    'domain: R_pint_saisi > 0 -> R_pint_saisi >= 0': 'Refused either way: the losses are divided by it.',
}
