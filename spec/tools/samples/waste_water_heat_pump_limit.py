from samples import pick


def draw(rng):
    absorbed = rng.randint(1000, 12000)
    cop = rng.choice([pick(rng, 1.1, 5), pick(rng, 1.1, 5), pick(rng, 1.1, 5), pick(rng, 0.7, 1)])
    return {'systeme': rng.choice(['ers', 'ers', 'facteur-7']), 'P_max_source': str(rng.choice([0, 1, 1, 1, 1]) * rng.randint(100, 60000)), 'R_dim': str(rng.randint(1, 3)),
            'Pfou_pc_brut': str(round(absorbed * float(cop))), 'Pabs_pc': str(absorbed)}


HOUR = {'systeme': 'ers', 'P_max_source': '6000', 'R_dim': '1', 'Pfou_pc_brut': '16000', 'Pabs_pc': '4000'}
SEVEN = {**HOUR, 'systeme': 'facteur-7'}
# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'vat-limits-the-machine': HOUR,
    'vat-holds-just-enough-for-full-load': {**HOUR, 'P_max_source': '12000'},
    'vat-holds-more-than-enough': {**HOUR, 'P_max_source': '40000'},
    'vat-without-heat': {**HOUR, 'P_max_source': '0'},
    'three-machines-on-one-vat': {**HOUR, 'R_dim': '3'},
    'machine-with-a-cop-of-one': {**HOUR, 'Pfou_pc_brut': '4000'},
    'machine-with-a-cop-below-one': {**HOUR, 'Pfou_pc_brut': '3000'},
    'machine-that-gives-nothing': {**HOUR, 'Pfou_pc_brut': '0'},
    'tank-of-facteur-7': SEVEN,
    'tank-of-facteur-7-for-three-machines': {**SEVEN, 'R_dim': '3'},
    'tank-of-facteur-7-without-heat': {**SEVEN, 'P_max_source': '0'},
    'tank-of-facteur-7-with-a-cop-below-one': {**SEVEN, 'Pfou_pc_brut': '3000'},
    'refused-negative-heat-of-the-source': {**HOUR, 'P_max_source': '-1'},
    'refused-half-a-machine': {**HOUR, 'R_dim': '1.5'},
    'refused-no-machine': {**HOUR, 'R_dim': '0'},
    'refused-negative-heat': {**HOUR, 'Pfou_pc_brut': '-1'},
    'refused-no-electricity': {**HOUR, 'Pabs_pc': '0'},
}
