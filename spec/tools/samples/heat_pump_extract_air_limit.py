from samples import pick


def draw(rng):
    service = rng.choice(['heating', 'hot-water', 'hot-water', 'cooling'])
    absorbed = rng.randint(200, 1500)
    cop = rng.choice([0.8, 1]) if rng.random() < 0.1 else round(rng.uniform(1.1, 5), 2)
    return {
        'service': service,
        'q_m_air_extrait': pick(rng, 0.005, 0.12, 3),
        'R_dim': str(rng.choice([1, 1, 1, 2, 3])),
        'theta_amont': pick(rng, 5, 30),
        'T_air_lim': rng.choice(['99', pick(rng, 25, 50)]) if service == 'cooling' else rng.choice(['-99', pick(rng, -10, 12), pick(rng, -10, 12)]),
        'Pfou_pc_brut': str(round(absorbed * cop, 2)),
        'Pabs_pc': str(absorbed),
    }


# 0.05 kg/s is about 150 m3/h.
WATER_HEATER = {'service': 'hot-water', 'q_m_air_extrait': '0.05', 'R_dim': '1', 'theta_amont': '20', 'T_air_lim': '5', 'Pfou_pc_brut': '1500', 'Pabs_pc': '500'}
COOLER = {**WATER_HEATER, 'service': 'cooling', 'theta_amont': '26', 'T_air_lim': '45'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'water-heater-limited-by-the-air': WATER_HEATER,
    'water-heater-with-enough-air': {**WATER_HEATER, 'q_m_air_extrait': '0.08'},
    'heating': {**WATER_HEATER, 'service': 'heating', 'Pfou_pc_brut': '2100', 'Pabs_pc': '600'},
    'cooling': COOLER,
    'two-equal-machines': {**WATER_HEATER, 'R_dim': '2'},
    'maker-gives-no-limit': {**WATER_HEATER, 'T_air_lim': '-99'},
    'maker-gives-no-limit-for-cooling': {**COOLER, 'T_air_lim': '99'},
    'limit-below-freezing': {**WATER_HEATER, 'T_air_lim': '-3'},
    'air-exactly-at-the-limit': {**WATER_HEATER, 'theta_amont': '5'},
    'air-colder-than-the-limit': {**WATER_HEATER, 'theta_amont': '3.5'},
    'cooling-with-air-warmer-than-the-limit': {**COOLER, 'theta_amont': '46'},
    'no-air': {**WATER_HEATER, 'q_m_air_extrait': '0'},
    'cop-of-one': {**WATER_HEATER, 'Pfou_pc_brut': '500'},
    'cop-below-one': {**WATER_HEATER, 'Pfou_pc_brut': '470'},
    'cop-below-one-and-air-at-the-limit': {**WATER_HEATER, 'Pfou_pc_brut': '470', 'theta_amont': '5'},
    'cooling-with-an-efficiency-below-one': {**COOLER, 'Pfou_pc_brut': '470'},
    'cooling-with-an-efficiency-of-one': {**COOLER, 'Pfou_pc_brut': '500'},
    'machine-that-delivers-nothing': {**WATER_HEATER, 'Pfou_pc_brut': '0'},
    'cooling-machine-that-delivers-nothing': {**COOLER, 'Pfou_pc_brut': '0'},
    'refused-negative-flow': {**WATER_HEATER, 'q_m_air_extrait': '-0.05'},
    'refused-no-machine': {**WATER_HEATER, 'R_dim': '0'},
    'refused-half-a-machine': {**WATER_HEATER, 'R_dim': '1.5'},
    'refused-negative-power': {**WATER_HEATER, 'Pfou_pc_brut': '-1500'},
    'refused-machine-without-electricity': {**WATER_HEATER, 'Pabs_pc': '0'},
}
