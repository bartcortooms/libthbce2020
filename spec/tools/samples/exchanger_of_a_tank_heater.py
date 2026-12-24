from samples import pick


def draw(rng):
    entered = rng.random() < 0.4
    return {
        'Q_req_sto': rng.choice(['0', pick(rng, 50, 2500, 0), pick(rng, 2000, 12000, 0)]),
        'theta_b_moy_ech': pick(rng, 10, 58, 1),
        'P_max': rng.choice([pick(rng, 700, 4000, 0), pick(rng, 700, 4000, 0), '0']),
        'R_dim': rng.choice(['1', '1', '1', '2', '3']),
        'source_limitee': rng.choice(['unlimited', 'limited']),
        'Pfou_source_amont_maxi': rng.choice([pick(rng, 300, 4000, 0), pick(rng, 300, 4000, 0), '0']),
        'Type_Raccordement_Base': 'pipes' if rng.random() < 0.3 else 'exchanger',
        'theta_injecte_base': pick(rng, 35, 65, 1),
        'origine_UA_hx': 'entered' if entered else 'unknown',
        'UA_hx_saisi': pick(rng, 100, 2500, 0) if entered else rng.choice(['0', '900']),
        'V_tot': rng.choice([pick(rng, 80, 300, 0), pick(rng, 80, 300, 0), pick(rng, 300, 3000, 0)]),
    }


# Invented numbers, not those of a product.
WATER_HEATER = {'Type_Raccordement_Base': 'exchanger', 'theta_injecte_base': '55', 'Q_req_sto': '4000', 'theta_b_moy_ech': '42', 'P_max': '1500', 'source_limitee': 'unlimited', 'Pfou_source_amont_maxi': '0', 'R_dim': '1', 'origine_UA_hx': 'unknown', 'UA_hx_saisi': '0', 'V_tot': '200'}
COIL = {**WATER_HEATER, 'origine_UA_hx': 'entered', 'UA_hx_saisi': '750', 'P_max': '6000', 'V_tot': '300'}

PIPES = {**COIL, 'Type_Raccordement_Base': 'pipes', 'theta_injecte_base': '50', 'theta_b_moy_ech': '30'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'pipes': PIPES,
    'pipes-ignore-the-exchanger': {**PIPES, 'UA_hx_saisi': '1500', 'P_max': '1000'},
    'pipes-without-a-demand': {**PIPES, 'Q_req_sto': '0'},
    'pipes-with-a-tank-warmer-than-the-water-sent-in': {**PIPES, 'theta_b_moy_ech': '52'},
    'water-heater-at-full-power': WATER_HEATER,
    'last-hour-of-the-heating': {**WATER_HEATER, 'Q_req_sto': '300', 'theta_b_moy_ech': '54'},
    'demand-equal-to-the-power': {**WATER_HEATER, 'Q_req_sto': '1500'},
    'nothing-asked': {**WATER_HEATER, 'Q_req_sto': '0'},
    'machine-that-may-not-work': {**WATER_HEATER, 'P_max': '0'},
    'coil-with-its-own-coefficient': COIL,
    'coil-ignores-the-volume': {**COIL, 'V_tot': '1000'},
    'unknown-ignores-the-entered-number': {**WATER_HEATER, 'UA_hx_saisi': '500'},
    'waste-water-with-less-heat': {**WATER_HEATER, 'source_limitee': 'limited', 'Pfou_source_amont_maxi': '900'},
    'extracted-air-with-enough-heat': {**WATER_HEATER, 'source_limitee': 'limited', 'Pfou_source_amont_maxi': '2100'},
    'source-without-heat': {**WATER_HEATER, 'source_limitee': 'limited', 'Pfou_source_amont_maxi': '0'},
    'limited-source-and-a-small-demand': {**WATER_HEATER, 'Q_req_sto': '600', 'source_limitee': 'limited', 'Pfou_source_amont_maxi': '900'},
    'two-machines-on-one-limited-source': {**COIL, 'R_dim': '2', 'P_max': '1600', 'source_limitee': 'limited', 'Pfou_source_amont_maxi': '700'},
    'unlimited-ignores-the-limit': {**WATER_HEATER, 'Pfou_source_amont_maxi': '900'},
    'pipes-ignore-the-limit': {**PIPES, 'source_limitee': 'limited', 'Pfou_source_amont_maxi': '900'},
    'two-machines-on-one-tank': {**COIL, 'R_dim': '2', 'P_max': '1600'},
    'small-tank': {**WATER_HEATER, 'V_tot': '100', 'P_max': '1000'},
    'tank-of-2000-litres': {**WATER_HEATER, 'V_tot': '2000', 'P_max': '15000', 'Q_req_sto': '30000'},
    'very-large-tank': {**WATER_HEATER, 'V_tot': '3000', 'P_max': '15000', 'Q_req_sto': '30000'},
    'refused-negative-demand': {**WATER_HEATER, 'Q_req_sto': '-1'},
    'refused-negative-power': {**WATER_HEATER, 'P_max': '-1'},
    'refused-negative-limit': {**WATER_HEATER, 'source_limitee': 'limited', 'Pfou_source_amont_maxi': '-1'},
    'refused-no-machine': {**WATER_HEATER, 'R_dim': '0'},
    'refused-half-a-machine': {**WATER_HEATER, 'R_dim': '1.5'},
    'refused-tank-without-water': {**WATER_HEATER, 'V_tot': '0'},
    'refused-coil-in-a-tank-without-water': {**COIL, 'V_tot': '0'},
    'refused-negative-coefficient': {**WATER_HEATER, 'UA_hx_saisi': '-1'},
    'refused-exchanger-that-lets-nothing-through': {**COIL, 'UA_hx_saisi': '0'},
}

AT_THE_LIMIT = {
    'domain: UA_hx_saisi > 0 -> UA_hx_saisi >= 0': 'Refused either way: the heat is divided by it.',
}
