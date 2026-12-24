from samples import pick

FUELS, WOOD = ['natural-gas', 'lpg', 'oil'], ['logs', 'pellets', 'chips']
STATUSES = ['certified', 'tested', 'declared', 'default']


def draw(rng):
    engine = round(rng.uniform(1, 40), 1)
    kind = rng.choice(['combustion-engine', 'stirling', 'micro-turbine'])
    sup0, sup100 = rng.choice(STATUSES), rng.choice(STATUSES)
    great = sup100 == 'declared' and rng.random() < 0.7
    wood = kind != 'combustion-engine' or {sup0, sup100} <= {'certified', 'tested'}
    return {
        'type_combustible': rng.choice([*FUELS, *FUELS, *WOOD] if wood else FUELS),
        'type_chp': kind,
        'id_app_inte': rng.choice(['without-burner', 'with-burner', 'with-burner']),
        'P_th_sup0': str(engine),
        'P_th_sup100': str(round(engine + rng.uniform(0.5, 30), 1)),
        'statut_sup0': sup0,
        'eta_th_sup0_saisi': pick(rng, 45, 84) if rng.random() < 0.8 or sup0 != 'declared' else '88',
        'eta_el_sup0_saisi': pick(rng, 0, 12),
        'Pw_aux_sup0_saisi': pick(rng, 0, 0.3, 3),
        'statut_sup100': sup100,
        'eta_th_sup100_saisi': '98' if great else pick(rng, 60, 88),
        'eta_el_sup100_saisi': '2' if great else pick(rng, 0, 12),
        'Pw_aux_sup100_saisi': pick(rng, 0, 0.4, 3),
        'statut_P_min': rng.choice(['measured', 'default']),
        'P_th_chp_min_saisi': str(round(engine * rng.choice([0, 0.25, 0.5, 1]), 3)),
        'statut_phi_thstab': rng.choice(['measured', 'default']),
        'phi_thstab_30_saisi': pick(rng, 0, 600, 0),
        'statut_Pw_veille': rng.choice(['measured', 'default']),
        'Pw_aux_veille_saisi': pick(rng, 0, 40, 0),
    }


# A gas engine of 12 kW of heat with a burner that brings it to 30 kW, about which nothing is known.
UNKNOWN = {
    'type_combustible': 'natural-gas', 'type_chp': 'combustion-engine', 'id_app_inte': 'with-burner', 'P_th_sup0': '12', 'P_th_sup100': '30',
    'statut_sup0': 'default', 'eta_th_sup0_saisi': '62', 'eta_el_sup0_saisi': '26', 'Pw_aux_sup0_saisi': '0.12',
    'statut_sup100': 'default', 'eta_th_sup100_saisi': '78', 'eta_el_sup100_saisi': '12', 'Pw_aux_sup100_saisi': '0.2',
    'statut_P_min': 'default', 'P_th_chp_min_saisi': '5', 'statut_phi_thstab': 'default', 'phi_thstab_30_saisi': '180', 'statut_Pw_veille': 'default', 'Pw_aux_veille_saisi': '9',
}
KNOWN = {**UNKNOWN, 'statut_sup0': 'certified', 'statut_sup100': 'certified', 'statut_P_min': 'measured', 'statut_phi_thstab': 'measured', 'statut_Pw_veille': 'measured'}
DECLARED = {**KNOWN, 'statut_sup0': 'declared', 'statut_sup100': 'declared'}
ALONE = {**KNOWN, 'id_app_inte': 'without-burner', 'P_th_sup100': '0'}

NAMED = {
    'nothing-known': UNKNOWN,
    'certified': KNOWN,
    'tested': {**KNOWN, 'statut_sup0': 'tested', 'statut_sup100': 'tested'},
    'declared-below-the-table': DECLARED,
    # 0.8 * 90 = 72 is more than the 66 of the table, and 0.8 * 0 less than its 24.
    'declared-above-the-table': {**DECLARED, 'eta_th_sup0_saisi': '90', 'eta_el_sup0_saisi': '0', 'Pw_aux_sup0_saisi': '0.2', 'eta_th_sup100_saisi': '99', 'eta_el_sup100_saisi': '1'},
    'declared-electricity-above-the-table': {**DECLARED, 'eta_th_sup0_saisi': '50', 'eta_el_sup0_saisi': '40', 'eta_th_sup100_saisi': '60', 'eta_el_sup100_saisi': '30'},
    'nothing-known-without-a-burner': {**UNKNOWN, 'id_app_inte': 'without-burner', 'P_th_sup100': '0'},
    'certified-without-a-burner': ALONE,
    'stirling-on-pellets': {**UNKNOWN, 'type_combustible': 'pellets', 'type_chp': 'stirling', 'P_th_sup0': '8', 'P_th_sup100': '20'},
    'micro-turbine-on-oil': {**UNKNOWN, 'type_combustible': 'oil', 'type_chp': 'micro-turbine', 'P_th_sup0': '40', 'P_th_sup100': '70'},
    'stirling-on-lpg': {**UNKNOWN, 'type_combustible': 'lpg', 'type_chp': 'stirling'},
    'turbine-on-chips': {**UNKNOWN, 'type_combustible': 'chips', 'type_chp': 'micro-turbine'},
    'combustion-engine-on-logs-tested': {**ALONE, 'type_combustible': 'logs', 'statut_sup0': 'tested', 'statut_sup100': 'default'},
    'certified-engine-and-default-burner': {**KNOWN, 'statut_sup100': 'default'},
    'default-engine-and-certified-burner': {**KNOWN, 'statut_sup0': 'default'},
    'largest-engine': {**ALONE, 'P_th_sup0': '70'},
    'all-of-the-fuel': {**KNOWN, 'eta_th_sup0_saisi': '80', 'eta_el_sup0_saisi': '20', 'eta_th_sup100_saisi': '90', 'eta_el_sup100_saisi': '10'},
    'no-electricity-no-auxiliaries': {**KNOWN, 'eta_el_sup0_saisi': '0', 'eta_el_sup100_saisi': '0', 'Pw_aux_sup0_saisi': '0', 'Pw_aux_sup100_saisi': '0', 'Pw_aux_veille_saisi': '0', 'phi_thstab_30_saisi': '0', 'P_th_chp_min_saisi': '0'},
    'engine-that-cannot-be-throttled': {**KNOWN, 'P_th_chp_min_saisi': '12'},
    'burner-certificate-without-effect': {**ALONE, 'eta_th_sup100_saisi': '150'},
    'refused-no-power': {**KNOWN, 'P_th_sup0': '0', 'P_th_chp_min_saisi': '0'},
    'refused-too-large': {**ALONE, 'P_th_sup0': '70.1'},
    'refused-too-large-with-its-burner': {**KNOWN, 'P_th_sup100': '70.1'},
    'refused-burner-without-power': {**KNOWN, 'P_th_sup100': '12'},
    'refused-more-than-the-fuel': {**KNOWN, 'eta_th_sup0_saisi': '80', 'eta_el_sup0_saisi': '20.1'},
    'refused-more-than-the-fuel-with-the-burner': {**KNOWN, 'eta_th_sup100_saisi': '90', 'eta_el_sup100_saisi': '10.1'},
    'refused-no-heat': {**KNOWN, 'eta_th_sup0_saisi': '0'},
    'refused-no-heat-with-the-burner': {**KNOWN, 'eta_th_sup100_saisi': '0'},
    'refused-negative-electricity': {**KNOWN, 'eta_el_sup0_saisi': '-1'},
    'refused-negative-electricity-with-the-burner': {**KNOWN, 'eta_el_sup100_saisi': '-1'},
    'refused-default-engine-on-logs': {**ALONE, 'type_combustible': 'logs', 'statut_sup0': 'default'},
    'refused-declared-engine-on-chips-with-its-burner': {**KNOWN, 'type_combustible': 'chips', 'statut_sup100': 'declared'},
    'refused-negative-auxiliaries': {**KNOWN, 'Pw_aux_sup0_saisi': '-0.1'},
    'refused-negative-auxiliaries-with-the-burner': {**KNOWN, 'Pw_aux_sup100_saisi': '-0.1'},
    'refused-negative-standby': {**KNOWN, 'Pw_aux_veille_saisi': '-1'},
    'refused-least-power-above-full-power': {**KNOWN, 'P_th_chp_min_saisi': '12.1'},
    'refused-negative-least-power': {**KNOWN, 'P_th_chp_min_saisi': '-0.1'},
    'refused-negative-loss': {**KNOWN, 'phi_thstab_30_saisi': '-1'},
}
