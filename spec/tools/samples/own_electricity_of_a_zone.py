from samples import pick


def draw(rng):
    building = rng.choice([0, *[rng.randint(500, 30000)] * 6])
    zone = rng.choice([0, building, *[rng.randint(0, building)] * 4])
    return {'TAC': rng.choice(['0', '1', *[pick(rng, 0, 1)] * 4]), 'E_elec_prod_PV': str(rng.choice([0, *[rng.randint(1, 20000)] * 4])), 'W_elec_tous_usages_bat': str(building),
            'W_elec_tous_usages_zn': str(zone), 'Q_ef_prelec': [str(rng.choice([0, rng.randint(1, 5000)])) for _ in range(rng.randint(0, 3))]}


HOUR = {'TAC': '0.8', 'E_elec_prod_PV': '6000', 'W_elec_tous_usages_bat': '8000', 'W_elec_tous_usages_zn': '2000', 'Q_ef_prelec': ['1000', '500']}
# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'zone-with-both': HOUR,
    'sun-only': {**HOUR, 'Q_ef_prelec': []},
    'more-than-the-zone-uses': {**HOUR, 'E_elec_prod_PV': '0', 'Q_ef_prelec': ['4000']},
    'whole-building': {**HOUR, 'W_elec_tous_usages_zn': '8000'},
    'whole-building-but-for-rounding': {**HOUR, 'W_elec_tous_usages_zn': '8000.000008'},
    'nobody-uses-electricity': {**HOUR, 'TAC': '0', 'W_elec_tous_usages_bat': '0', 'W_elec_tous_usages_zn': '0'},
    'night': {**HOUR, 'E_elec_prod_PV': '0', 'Q_ef_prelec': [], 'TAC': '0'},
    'refused-share-above-1': {**HOUR, 'TAC': '1.1'},
    'refused-negative-share': {**HOUR, 'TAC': '-0.1'},
    'refused-panels-that-take-electricity': {**HOUR, 'E_elec_prod_PV': '-1'},
    'refused-zone-that-makes-electricity': {**HOUR, 'W_elec_tous_usages_zn': '-1'},
    'refused-zone-larger-than-the-building': {**HOUR, 'W_elec_tous_usages_zn': '8001'},
    'refused-generator-that-takes-electricity': {**HOUR, 'Q_ef_prelec': ['-1']},
}
