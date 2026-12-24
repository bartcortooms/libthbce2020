from samples import pick

SOURCES = ['outdoor-inside', 'outdoor-outside', 'indoor', 'extract', 'water']


def draw(rng):
    return {'Type_source_chaleur': rng.choice(SOURCES), 'V_tot_IdCET': pick(rng, 50, 400, 0), 'theta_WH': pick(rng, 45, 62)}


USUAL = {'Type_source_chaleur': 'outdoor-inside', 'V_tot_IdCET': '200', 'theta_WH': '53.4'}

NAMED = {
    'outdoor-air': USUAL,
    'outdoor-air-machine-outside': {**USUAL, 'Type_source_chaleur': 'outdoor-outside'},
    'indoor-air': {**USUAL, 'Type_source_chaleur': 'indoor', 'V_tot_IdCET': '270'},
    'extracted-air': {**USUAL, 'Type_source_chaleur': 'extract', 'theta_WH': '55'},
    'ground-water': {**USUAL, 'Type_source_chaleur': 'water', 'theta_WH': '52.5'},
    'refused-no-tank': {**USUAL, 'V_tot_IdCET': '0'},
    'refused-as-cold-as-the-cold-water': {**USUAL, 'theta_WH': '10'},
    'hardly-warmer-than-the-cold-water': {**USUAL, 'theta_WH': '10.1'},
}
