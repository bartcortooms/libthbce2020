from samples import pick


def draw(rng):
    n = rng.randint(1, 4)
    return {
        'L_colonne': [rng.choice(['0', pick(rng, 0.5, 12), pick(rng, 0.5, 12)]) for _ in range(n)], 'L_souf': rng.choice(['0', pick(rng, 1, 15), pick(rng, 1, 15)]),
        'SHAB': pick(rng, 60, 200, 0), 'Cletres': rng.choice(['A', 'B', 'C', 'DEF']), 'Ratfuitevc': rng.choice(['0', '0.25', '1', pick(rng, 0, 1, 2)])}


HOUSE = {'L_colonne': ['4', '5.5', '7'], 'L_souf': '6', 'SHAB': '100', 'Cletres': 'DEF', 'Ratfuitevc': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'nothing-known-of-the-ducts': HOUSE,
    'class-A': {**HOUSE, 'Cletres': 'A'},
    'class-B': {**HOUSE, 'Cletres': 'B'},
    'class-C': {**HOUSE, 'Cletres': 'C'},
    'a-quarter-in-the-heated-rooms': {**HOUSE, 'Ratfuitevc': '0.25'},
    'all-in-the-heated-rooms': {**HOUSE, 'Ratfuitevc': '1'},
    'no-duct-behind-the-box': {**HOUSE, 'L_souf': '0'},
    'column-without-a-duct': {**HOUSE, 'L_colonne': ['0', '3']},
    'refused-no-columns': {**HOUSE, 'L_colonne': []},
    'refused-negative-length-of-a-column': {**HOUSE, 'L_colonne': ['-1']},
    'refused-negative-length': {**HOUSE, 'L_souf': '-1'},
    'refused-no-living-area': {**HOUSE, 'SHAB': '0'},
    'refused-share-above-one': {**HOUSE, 'Ratfuitevc': '1.1'},
    'refused-share-below-zero': {**HOUSE, 'Ratfuitevc': '-0.1'},
}
