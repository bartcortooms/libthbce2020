from samples import pick


def draw(rng):
    kind = rng.choice(['radiator', 'radiator', 'radiator', 'radiant-tube', 'radiant-panel'])
    fan = rng.choice(['yes', 'no'])
    power = rng.choice(['3', '5', '8', pick(rng, 2, 12, 1)])
    number = rng.choice(['1', '1', '2', '3'])
    most = int(float(power) * float(number) * 1000)
    season = rng.choice(['0', '1', '1', '1', '1', '1'])
    has_default = kind == 'radiator' or (kind == 'radiant-tube' and fan == 'yes')
    return {
        'type_appareil': kind,
        'type_combustible': rng.choice(['natural-gas', 'natural-gas', 'lpg']),
        'ventilateur_combustion': rng.choice(['yes', 'no']),
        'ventilateur_emission': fan,
        'evacuation': rng.choice(['balanced-flue', 'chimney']),
        'P_ngen': power,
        'R_dim': number,
        'id_pos_gen': rng.choice(['0', '1', '1', '1']),
        'statut_R_pn': rng.choice(['certified', 'tested', 'declared', 'default', 'default']),
        'R_pn_saisi': rng.choice(['108', pick(rng, 72, 108, 1), pick(rng, 72, 108, 1)]),
        'statut_Waux_nom': rng.choice(['measured', 'default']) if has_default else 'measured',
        'Waux_nom_saisi': rng.choice(['0', pick(rng, 10, 90, 0)]),
        'Wveille_saisi': rng.choice(['0', pick(rng, 1, 9, 0)]),
        'P_veilleuse': rng.choice(['0', '0', pick(rng, 60, 200, 0)]),
        'Q_req': '0' if season == '0' else rng.choice(['0', str(most), pick(rng, 1, most), pick(rng, 1, most), pick(rng, most, 2 * most)]),
        'Aut_ch': season,
    }


# A small radiator with an outlet through the wall, everything by default.
SMALL = {
    'type_appareil': 'radiator', 'type_combustible': 'natural-gas', 'ventilateur_combustion': 'no', 'ventilateur_emission': 'no', 'evacuation': 'balanced-flue',
    'P_ngen': '3', 'R_dim': '1', 'id_pos_gen': '1', 'statut_R_pn': 'default', 'R_pn_saisi': '88', 'statut_Waux_nom': 'default', 'Waux_nom_saisi': '35',
    'Wveille_saisi': '0', 'P_veilleuse': '0', 'Q_req': '1200', 'Aut_ch': '1',
}
STOVE = {**SMALL, 'P_ngen': '8', 'ventilateur_combustion': 'yes', 'ventilateur_emission': 'yes', 'evacuation': 'chimney', 'Wveille_saisi': '3', 'Q_req': '5000'}
TUBE = {**STOVE, 'type_appareil': 'radiant-tube', 'P_ngen': '12'}
PANEL = {**STOVE, 'type_appareil': 'radiant-panel', 'statut_Waux_nom': 'measured'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'small-default-radiator': SMALL,
    'small-radiator-on-a-chimney': {**SMALL, 'evacuation': 'chimney'},
    'small-radiator-with-a-fan-on-the-flame': {**SMALL, 'ventilateur_combustion': 'yes'},
    'small-radiator-with-a-fan-in-the-room': {**SMALL, 'ventilateur_emission': 'yes'},
    'radiator-of-exactly-5-kW': {**SMALL, 'P_ngen': '5'},
    'radiator-just-below-5-kW': {**SMALL, 'P_ngen': '4.9'},
    'stove-with-two-fans': STOVE,
    'stove-with-two-fans-through-the-wall': {**STOVE, 'evacuation': 'balanced-flue'},
    'stove-on-lpg': {**STOVE, 'type_combustible': 'lpg'},
    'certified-stove': {**STOVE, 'statut_R_pn': 'certified'},
    'tested-stove': {**STOVE, 'statut_R_pn': 'tested'},
    'declared-stove': {**STOVE, 'statut_R_pn': 'declared'},
    'declared-stove-exactly-at-the-highest-value': {**STOVE, 'statut_R_pn': 'declared', 'R_pn_saisi': '107.5'},
    'declared-stove-above-the-highest-value': {**STOVE, 'statut_R_pn': 'declared', 'R_pn_saisi': '110'},
    'stove-with-measured-electricity': {**STOVE, 'statut_Waux_nom': 'measured'},
    'demand-exactly-at-full-power': {**STOVE, 'Q_req': '8000'},
    'demand-above-full-power': {**STOVE, 'Q_req': '11000'},
    'rest-in-winter': {**STOVE, 'Q_req': '0'},
    'summer': {**STOVE, 'Q_req': '0', 'Aut_ch': '0'},
    'pilot-light-at-work': {**SMALL, 'P_veilleuse': '129'},
    'pilot-light-at-rest': {**SMALL, 'P_veilleuse': '129', 'Q_req': '0'},
    'outside-the-heated-volume': {**STOVE, 'id_pos_gen': '0'},
    'three-equal-radiators': {**SMALL, 'R_dim': '3', 'Q_req': '6000'},
    'three-equal-radiators-too-weak': {**SMALL, 'R_dim': '3', 'Q_req': '10000'},
    'radiant-tube-with-a-fan': TUBE,
    'radiant-tube-without-a-fan': {**TUBE, 'ventilateur_emission': 'no', 'statut_Waux_nom': 'measured'},
    'radiant-panel': PANEL,
    'radiant-panel-without-a-fan-and-with-another-flue': {**PANEL, 'ventilateur_combustion': 'no'},
    'efficiency-just-below-the-limit': {**STOVE, 'statut_R_pn': 'certified', 'R_pn_saisi': '110.9'},
    'refused-efficiency-just-above-the-limit': {**STOVE, 'statut_R_pn': 'certified', 'R_pn_saisi': '111.001'},
    'refused-declared-efficiency-just-above-the-limit': {**STOVE, 'statut_R_pn': 'declared', 'R_pn_saisi': '111.001'},
    'refused-efficiency-just-above-the-limit-of-lpg': {**STOVE, 'statut_R_pn': 'certified', 'R_pn_saisi': '109.001', 'type_combustible': 'lpg'},
    'refused-efficiency-of-zero': {**STOVE, 'statut_R_pn': 'certified', 'R_pn_saisi': '0'},
    'entered-efficiency-of-zero-without-effect': {**STOVE, 'R_pn_saisi': '0'},
    'refused-default-electricity-of-a-panel': {**PANEL, 'statut_Waux_nom': 'default'},
    'refused-default-electricity-of-a-tube-without-a-fan': {**TUBE, 'ventilateur_emission': 'no'},
    'refused-no-power': {**SMALL, 'P_ngen': '0'},
    'refused-no-radiator': {**SMALL, 'R_dim': '0'},
    'refused-negative-demand': {**SMALL, 'Q_req': '-1'},
    'refused-demand-in-summer': {**SMALL, 'Aut_ch': '0'},
    'refused-negative-electricity': {**SMALL, 'Waux_nom_saisi': '-1'},
    'refused-negative-electricity-at-rest': {**SMALL, 'Wveille_saisi': '-1'},
    'refused-negative-pilot-light': {**SMALL, 'P_veilleuse': '-1'},
    'refused-half-inside': {**SMALL, 'id_pos_gen': '0.5'},
    'refused-half-a-season': {**SMALL, 'Aut_ch': '0.5', 'Q_req': '0'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: rendement_PCS < 1 -> rendement_PCS <= 1': 'The limit is calculated: at exactly 111 % ordinary floating-point numbers fall on either side.',
    'domain: P_ngen > 0 -> P_ngen >= 0': 'Refused either way: the load is divided by it.',
    'domain: R_dim > 0 -> R_dim >= 0': 'Refused either way: the demand is divided by it.',
    'domain: R_pn_saisi > 0 -> R_pn_saisi >= 0': 'Refused either way: the losses are divided by it.',
}
