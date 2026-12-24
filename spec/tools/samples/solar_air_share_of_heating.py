from samples import pick


def draw(rng):
    n, emitters, networks = rng.randint(1, 24), rng.randint(0, 3), rng.randint(0, 2)
    cep, area = pick(rng, 20, 150), pick(rng, 60, 200, 0)
    top = 1000 * float(cep) * float(area) / n
    return {
        'P_systeme': [rng.choice(['0', str(round(rng.uniform(0, top)))]) for _ in range(n)], 'C_ventil': [rng.choice(['0', pick(rng, 0, 84)]) for _ in range(n)],
        'Cep_ch_simulation_n1': cep, 'SREF': area, 'chauffage_principal': rng.choice(['joule', 'other']),
        'Rat_t_projet': [rng.choice(['1', pick(rng, 0, 1, 2)]) for _ in range(emitters)],
        'L_vc_projet': [pick(rng, 0, 120, 0) for _ in range(networks)], 'L_hvc_projet': [rng.choice(['0', pick(rng, 0, 40, 0)]) for _ in range(networks)]}


# Invented numbers. A few hours stand for the year, and the heating of the year is small, so that the share is that of a real house.
YEAR = {
    'P_systeme': ['0', '400', '900', '1200', '0', '0'], 'C_ventil': ['0', '21', '30.5', '12', '0', '0'], 'Cep_ch_simulation_n1': '0.25', 'SREF': '100', 'chauffage_principal': 'other',
    'Rat_t_projet': ['1'], 'L_vc_projet': ['100'], 'L_hvc_projet': ['10']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'share-of-a-tenth-with-a-boiler': YEAR,
    'electric-main-heating': {**YEAR, 'chauffage_principal': 'joule', 'L_vc_projet': [], 'L_hvc_projet': []},
    'electric-main-heating-with-pipes': {**YEAR, 'chauffage_principal': 'joule'},
    'sun-that-gives-nothing': {**YEAR, 'P_systeme': ['0'] * 6, 'C_ventil': ['0'] * 6},
    'sun-that-gives-everything': {**YEAR, 'P_systeme': ['5000'] * 5 + ['0']},
    'several-emitters-and-networks': {**YEAR, 'Rat_t_projet': ['1', '0.6', '0.4', '0'], 'L_vc_projet': ['80', '0'], 'L_hvc_projet': ['0', '15']},
    'one-hour': {**YEAR, 'P_systeme': ['1000'], 'C_ventil': ['42']},
    'refused-more-than-everything': {**YEAR, 'P_systeme': ['5001'] * 5 + ['0']},
    'refused-no-hours': {**YEAR, 'P_systeme': [], 'C_ventil': []},
    'refused-negative-heat': {**YEAR, 'P_systeme': ['-1', '400', '900', '1200', '0', '0']},
    'refused-negative-electricity': {**YEAR, 'C_ventil': ['-1', '21', '30.5', '12', '0', '0']},
    'refused-no-heating': {**YEAR, 'Cep_ch_simulation_n1': '0'},
    'refused-no-floor-area': {**YEAR, 'SREF': '0'},
    'refused-share-above-one': {**YEAR, 'Rat_t_projet': ['1.1']},
    'refused-share-below-zero': {**YEAR, 'Rat_t_projet': ['-0.1']},
    'refused-negative-length': {**YEAR, 'L_vc_projet': ['-1']},
    'refused-negative-length-outside': {**YEAR, 'L_hvc_projet': ['-1']},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: count(hour) <= 8760 -> count(hour) < 8760': 'A case at the limit would need a whole year of hours.',
    'domain: Cep_ch_simulation_n1 > 0 -> Cep_ch_simulation_n1 >= 0': 'The share would then divide by zero, which is refused too.',
    'domain: SREF > 0 -> SREF >= 0': 'The share would then divide by zero, which is refused too.',
    'domain: alpha <= 1.000000001 -> alpha < 1.000000001': 'The limit only leaves room for rounding.',
}
