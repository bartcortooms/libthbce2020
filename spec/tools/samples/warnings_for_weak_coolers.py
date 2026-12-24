from samples import pick


def draw(rng):
    asked = rng.choice(['0', pick(rng, 50, 9000, 0), pick(rng, 50, 9000, 0), pick(rng, 50, 9000, 0)])
    machines = rng.choice([1, 1, 2, 3])
    whole = rng.random() < 0.4
    given, left = [], float(asked)
    for place in range(machines):
        part = left if whole and place == machines - 1 else float(int(left * rng.choice([0, rng.random(), rng.random()])))
        given.append(str(round(part)))
        left -= part
    count = rng.choice([0, 1, 5, 6, 7, 71, 72, 73, rng.randint(0, 200)])
    short = 1 if count > 6 else rng.choice([0, 1])
    return {
        'Q_req_tot_ar_fr': asked,
        'Q_fou_fr': given,
        'id_relance_fr': rng.choice(['0', '0', '1']),
        'Nb_sousdim_fr_1': str(count),
        'id_sousdim_court_fr_1': str(short),
        'id_sousdim_long_fr_1': str(1 if count > 72 else rng.choice([0, short])),
    }


WEAK = {'Q_req_tot_ar_fr': '5000', 'Q_fou_fr': ['3500'], 'id_relance_fr': '0', 'Nb_sousdim_fr_1': '0', 'id_sousdim_court_fr_1': '0', 'id_sousdim_long_fr_1': '0'}
ENOUGH = {**WEAK, 'Q_fou_fr': ['3500', '1500']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'first-weak-hour': WEAK,
    'sixth-hour': {**WEAK, 'Nb_sousdim_fr_1': '5'},
    'seventh-hour': {**WEAK, 'Nb_sousdim_fr_1': '6'},
    'hour-72': {**WEAK, 'Nb_sousdim_fr_1': '71', 'id_sousdim_court_fr_1': '1'},
    'hour-73': {**WEAK, 'Nb_sousdim_fr_1': '72', 'id_sousdim_court_fr_1': '1'},
    'long-after-both-warnings': {**WEAK, 'Nb_sousdim_fr_1': '150', 'id_sousdim_court_fr_1': '1', 'id_sousdim_long_fr_1': '1'},
    'enough-again': {**ENOUGH, 'Nb_sousdim_fr_1': '30', 'id_sousdim_court_fr_1': '1'},
    'enough-after-the-long-warning': {**ENOUGH, 'Nb_sousdim_fr_1': '90', 'id_sousdim_court_fr_1': '1', 'id_sousdim_long_fr_1': '1'},
    'nothing-asked': {**WEAK, 'Q_req_tot_ar_fr': '0', 'Q_fou_fr': ['0'], 'Nb_sousdim_fr_1': '4'},
    'machines-out-of-season': {**WEAK, 'Q_fou_fr': ['0', '0'], 'Nb_sousdim_fr_1': '3'},
    'restart-counts': {**WEAK, 'id_relance_fr': '1', 'Nb_sousdim_fr_1': '6'},
    'rest-that-is-only-rounding': {**WEAK, 'Q_fou_fr': ['4999.999996'], 'Nb_sousdim_fr_1': '4'},
    'small-rest-that-counts': {**WEAK, 'Q_fou_fr': ['4999.9999'], 'Nb_sousdim_fr_1': '4'},
    'a-little-too-much-by-rounding': {**WEAK, 'Q_fou_fr': ['5000.000004'], 'Nb_sousdim_fr_1': '4'},
    'refused-no-machine': {**WEAK, 'Q_fou_fr': []},
    'refused-more-than-asked': {**WEAK, 'Q_fou_fr': ['5001']},
    'refused-negative-cold': {**WEAK, 'Q_fou_fr': ['3500', '-1']},
    'refused-demand-for-heat': {**WEAK, 'Q_req_tot_ar_fr': '-1', 'Q_fou_fr': ['0']},
    'refused-half-a-restart': {**WEAK, 'id_relance_fr': '0.5'},
    'refused-half-an-hour': {**WEAK, 'Nb_sousdim_fr_1': '0.5'},
    'refused-negative-count': {**WEAK, 'Nb_sousdim_fr_1': '-1'},
    'refused-half-a-warning': {**WEAK, 'id_sousdim_court_fr_1': '0.5'},
    'refused-half-a-long-warning': {**WEAK, 'id_sousdim_court_fr_1': '1', 'id_sousdim_long_fr_1': '0.5'},
    'refused-long-warning-alone': {**WEAK, 'id_sousdim_long_fr_1': '1'},
}
