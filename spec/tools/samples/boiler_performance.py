from samples import pick


def draw(rng):
    power = rng.choice(['5', '10', '22', '24', '30', '400', '600', pick(rng, 3, 60), pick(rng, 60, 900, 0)])
    status = ['certified', 'tested', 'declared', 'default']
    known = ['measured', 'default']
    # Half of the boilers have one kind of proof for everything, so that whole sets of defaults or of measurements occur.
    alike, all_known = rng.random() < 0.5, rng.choice(known)
    entered = {
        'type_combustible': rng.choice(['natural-gas', 'lpg', 'oil', 'logs', 'pellets', 'chips']),
        'alim_bois': rng.choice(['manual-natural-draught', 'manual-fan', 'automatic-natural-draught', 'automatic-fan']),
        'P_ngen': power,
        'P_int': str(round(float(power) * rng.choice([0.2, 0.3, 0.4]), 2)),
        'statut_R_pn': rng.choice(status),
        'R_pn_saisi': pick(rng, 75, 99),
        'statut_R_pint': rng.choice(status),
        'R_pint_saisi': pick(rng, 75, 99),
        'Q_po_30_saisi': pick(rng, 0, 400, 0),
        'Wveille_saisi': pick(rng, 0, 30, 0),
        'Waux_nom_saisi': pick(rng, 30, 250, 0),
        'Waux_int_saisi': pick(rng, 10, 100, 0),
        **{name: all_known if alike else rng.choice(known) for name in ('statut_Q_po_30', 'statut_Wveille', 'statut_Waux_nom', 'statut_Waux_int')},
    }
    # A quarter of the boilers is unknown altogether.
    return {**entered, **{name: 'default' for name in entered if name.startswith('statut')}} if rng.random() < 0.25 else entered


KNOWN = {
    'type_combustible': 'natural-gas', 'alim_bois': 'automatic-fan', 'P_ngen': '24', 'P_int': '7.2',
    'statut_R_pn': 'certified', 'R_pn_saisi': '88.2', 'statut_R_pint': 'certified', 'R_pint_saisi': '97.6',
    'statut_Q_po_30': 'measured', 'Q_po_30_saisi': '62', 'statut_Wveille': 'measured', 'Wveille_saisi': '3',
    'statut_Waux_nom': 'measured', 'Waux_nom_saisi': '105', 'statut_Waux_int': 'measured', 'Waux_int_saisi': '28',
}
UNKNOWN = {**KNOWN, 'P_ngen': '22', 'P_int': '6.6', **{name: 'default' for name in KNOWN if name.startswith('statut')}}

# Cases chosen for a reason. The name says which.
NAMED = {
    'certified-gas-boiler': KNOWN,
    'gas-boiler-about-which-nothing-is-known': UNKNOWN,
    'values-of-a-laboratory': {**KNOWN, 'statut_R_pn': 'tested', 'statut_R_pint': 'tested'},
    'values-of-the-maker': {**KNOWN, 'statut_R_pn': 'declared', 'statut_R_pint': 'declared'},
    'certified-efficiency-and-default-losses': {**KNOWN, 'statut_Q_po_30': 'default', 'statut_Wveille': 'default', 'statut_Waux_nom': 'default', 'statut_Waux_int': 'default'},
    'ten-kilowatts': {**UNKNOWN, 'P_ngen': '10', 'P_int': '3'},
    'one-kilowatt-has-a-logarithm-of-0': {**UNKNOWN, 'P_ngen': '1', 'P_int': '0.3'},
    'default-with-lpg': {**UNKNOWN, 'type_combustible': 'lpg'},
    'default-with-oil': {**UNKNOWN, 'type_combustible': 'oil'},
    'default-pellet-boiler': {**UNKNOWN, 'type_combustible': 'pellets', 'P_ngen': '15', 'P_int': '4.5'},
    'default-log-boiler-without-a-fan': {**UNKNOWN, 'type_combustible': 'logs', 'alim_bois': 'manual-natural-draught'},
    'default-log-boiler-with-a-fan': {**UNKNOWN, 'type_combustible': 'logs', 'alim_bois': 'manual-fan'},
    'default-boiler-for-chips': {**UNKNOWN, 'type_combustible': 'chips', 'alim_bois': 'automatic-natural-draught', 'P_ngen': '60', 'P_int': '18'},
    'default-boiler-for-chips-above-400-kW': {**UNKNOWN, 'type_combustible': 'chips', 'P_ngen': '500', 'P_int': '150'},
    'certified-pellet-boiler': {**KNOWN, 'type_combustible': 'pellets', 'R_pn_saisi': '93.5', 'R_pint_saisi': '92'},
    'exactly-400-kW': {**UNKNOWN, 'P_ngen': '400', 'P_int': '120'},
    'above-400-kW': {**UNKNOWN, 'P_ngen': '500', 'P_int': '150'},
    'measured-loss-of-0': {**KNOWN, 'Q_po_30_saisi': '0', 'Wveille_saisi': '0', 'Waux_nom_saisi': '0', 'Waux_int_saisi': '0'},
    'entered-value-above-100-does-not-count-with-a-default': {**UNKNOWN, 'R_pn_saisi': '105', 'R_pint_saisi': '0'},
    'refused-efficiency-of-exactly-100': {**KNOWN, 'R_pint_saisi': '100'},
    'refused-full-load-efficiency-of-exactly-100': {**KNOWN, 'R_pn_saisi': '100', 'statut_R_pn': 'declared'},
    'refused-efficiency-on-the-lower-heating-value': {**KNOWN, 'R_pint_saisi': '108.3', 'statut_R_pint': 'declared'},
    'refused-efficiency-of-0': {**KNOWN, 'R_pn_saisi': '0'},
    'refused-part-load-efficiency-of-0': {**KNOWN, 'R_pint_saisi': '0'},
    'refused-part-load-power-equal-to-full-power': {**KNOWN, 'P_int': '24'},
    'refused-part-load-power-of-0': {**KNOWN, 'P_int': '0'},
    'refused-boiler-without-power': {**KNOWN, 'P_ngen': '0', 'P_int': '0'},
    'refused-negative-loss': {**KNOWN, 'Q_po_30_saisi': '-5'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: P_ngen > 0 -> P_ngen >= 0': 'Refused either way: P_int must be above 0 and below P_ngen.',
}
