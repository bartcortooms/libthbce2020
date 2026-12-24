from samples import pick

SHARES = {1: ['1'], 2: ['0.4', '0.6'], 3: ['0.5', '0', '0.5']}


def draw(rng):
    groups = rng.choice([1, 1, 2, 3])
    rest = rng.random() < 0.25
    return {
        'R_ecs_fr': pick(rng, 0.64, 0.77, 4), 'Q_req_fr_gr': [rng.choice(['0', pick(rng, 0, 40000, 0), pick(rng, 0, 40000, 0)]) for _ in range(groups)],
        'Q_w_bruts_gr': [rng.choice(['0', pick(rng, 0, 50000, 0), pick(rng, 0, 50000, 0)]) for _ in range(groups)], 'Rat_bes_fr': SHARES[groups],
        'EER_LR': '0' if rest else pick(rng, 1, 6, 2), 'Q_cons': rng.choice(['0', pick(rng, 0, 400, 0)]) if rest else pick(rng, 100, 20000, 0),
    }


FIRST = {'R_ecs_fr': '0.7', 'Q_req_fr_gr': ['20000'], 'Q_w_bruts_gr': ['10000'], 'Rat_bes_fr': ['1'], 'EER_LR': '3.2', 'Q_cons': '6250'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'a-part-comes-with-the-hot-water': FIRST,
    'all-comes-with-the-hot-water': {**FIRST, 'Q_w_bruts_gr': ['40000']},
    'exactly-all': {**FIRST, 'Q_req_fr_gr': ['7000']},
    'no-hot-water': {**FIRST, 'Q_w_bruts_gr': ['0']},
    'no-cold-asked': {**FIRST, 'Q_req_fr_gr': ['0'], 'EER_LR': '0', 'Q_cons': '150'},
    'cooler-past-its-limits': {**FIRST, 'EER_LR': '0', 'Q_cons': '150'},
    'cooler-at-rest-that-uses-nothing': {**FIRST, 'EER_LR': '0', 'Q_cons': '0'},
    'cold-left-over-from-the-hour-before': {**FIRST, 'Q_req_fr_gr': ['0'], 'Q_cons': '900'},
    'two-groups-that-do-not-help-each-other': {**FIRST, 'Q_req_fr_gr': ['20000', '3000'], 'Q_w_bruts_gr': ['2000', '30000'], 'Rat_bes_fr': ['0.87', '0.13']},
    'three-groups-at-rest': {**FIRST, 'Q_req_fr_gr': ['0', '0', '0'], 'Q_w_bruts_gr': ['5000', '0', '0'], 'Rat_bes_fr': ['0.2', '0.3', '0.5'], 'EER_LR': '0', 'Q_cons': '200'},
    'refused-ratio-of-1': {**FIRST, 'R_ecs_fr': '1'},
    'refused-ratio-of-0': {**FIRST, 'R_ecs_fr': '0'},
    'refused-negative-cold': {**FIRST, 'Q_req_fr_gr': ['-1']},
    'refused-negative-hot-water': {**FIRST, 'Q_w_bruts_gr': ['-1']},
    'refused-shares-that-are-not-one': {**FIRST, 'Rat_bes_fr': ['0.9']},
    'refused-negative-share': {**FIRST, 'Q_req_fr_gr': ['1', '1'], 'Q_w_bruts_gr': ['1', '1'], 'Rat_bes_fr': ['-0.1', '1.1']},
    'refused-negative-efficiency': {**FIRST, 'EER_LR': '-1'},
    'refused-negative-electricity': {**FIRST, 'Q_cons': '-1'},
}
# Limits at which no case can tell the two forms apart, and why.
AT_THE_LIMIT = {
    'domain: abs(sum_over(group, Rat_bes_fr) - 1) <= 1e-09 -> abs(sum_over(group, Rat_bes_fr) - 1) < 1e-09': 'The margin is there for rounding, so ordinary numbers can fall on either side of it.',
}
