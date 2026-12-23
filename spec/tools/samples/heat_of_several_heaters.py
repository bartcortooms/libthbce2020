from samples import pick


def draw(rng):
    numbers = rng.sample(range(1, 6), rng.choice([1, 2, 2, 3]))
    given = [rng.choice(['0', pick(rng, 1, 6000, 0), pick(rng, 1, 6000, 0)]) for _ in numbers]
    together = round(sum(float(heat) for heat in given), 1)
    return {
        'id_fonction': rng.choice(['heating', 'heating', 'hot-water']),
        'id_type_priorite': rng.choice(['without-priority', 'cascade', 'cascade']),
        'id_relance_ch': rng.choice(['0', '1']),
        'id_priorite': [str(number) for number in numbers],
        'Q_req_tot_ar': rng.choice([str(together + 0), str(round(together + rng.uniform(1, 3000), 1))]),
        'Q_fou': given,
        'Q_cef_50': [str(round(float(heat) * rng.choice([1, 0.3]) + 5, 1)) for heat in given],
        'Q_cef_engen': [rng.choice(['0', str(round(float(heat) * 1.1, 1))]) for heat in given],
    }


COLD = {'id_fonction': 'heating', 'id_type_priorite': 'cascade', 'id_relance_ch': '0', 'id_priorite': ['1', '2'], 'Q_req_tot_ar': '9200', 'Q_fou': ['5250.5', '3000'], 'Q_cef_50': ['1700', '3000'], 'Q_cef_engen': ['0', '0']}
BOILER = {**COLD, 'id_priorite': ['2', '1'], 'Q_fou': ['3949.5', '5250.5'], 'Q_cef_50': ['35', '1700'], 'Q_cef_engen': ['4200', '0']}
RESTART = {**COLD, 'id_relance_ch': '1'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'cold-hour-with-heat-still-missing': COLD,
    'boiler-as-backup-named-first': BOILER,
    'restart-with-an-electric-backup': RESTART,
    'restart-with-a-boiler': {**BOILER, 'id_relance_ch': '1'},
    'restart-of-three': {**RESTART, 'id_priorite': ['3', '9', '4'], 'Q_fou': ['2000', '1500', '2500.5'], 'Q_cef_50': ['600', '1500', '900'], 'Q_cef_engen': ['0', '0', '10']},
    'restart-of-a-single-heater': {**RESTART, 'id_priorite': ['1'], 'Q_fou': ['5250.5'], 'Q_cef_50': ['1700'], 'Q_cef_engen': ['0']},
    'single-heater-restart-asked-again': {**RESTART, 'id_priorite': ['1'], 'Q_req_tot_ar': '3000', 'Q_fou': ['2500'], 'Q_cef_50': ['1000'], 'Q_cef_engen': ['0']},
    'restart-without-priority': {**RESTART, 'id_type_priorite': 'without-priority'},
    'same-number-without-priority': {**RESTART, 'id_type_priorite': 'without-priority', 'id_priorite': ['1', '1']},
    'hot-water-during-a-restart': {**RESTART, 'id_fonction': 'hot-water', 'Q_req_tot_ar': '8250.5'},
    'everything-given': {**COLD, 'Q_req_tot_ar': '8250.5'},
    'nothing-asked': {**COLD, 'Q_req_tot_ar': '0', 'Q_fou': ['0', '0'], 'Q_cef_50': ['12', '0'], 'Q_cef_engen': ['0', '0']},
    'refused-no-heater': {**COLD, 'id_priorite': [], 'Q_fou': [], 'Q_cef_50': [], 'Q_cef_engen': []},
    'refused-two-last-heaters': {**COLD, 'id_priorite': ['2', '2']},
    'a-remainder-of-rounding': {**COLD, 'Q_req_tot_ar': '8250.5', 'Q_fou': ['5250.5', '3000.000000001']},
    'refused-negative-demand': {**COLD, 'Q_req_tot_ar': '-1', 'Q_fou': ['0', '0']},
    'refused-more-than-asked': {**COLD, 'Q_req_tot_ar': '8250'},
    'refused-negative-heat': {**COLD, 'Q_fou': ['5250.5', '-1']},
    'refused-negative-electricity': {**COLD, 'Q_cef_50': ['-1', '3000']},
    'refused-negative-fuel': {**COLD, 'Q_cef_engen': ['0', '-1']},
    'refused-half-a-restart': {**COLD, 'id_relance_ch': '0.5'},
    'refused-number-0': {**COLD, 'id_priorite': ['0', '1']},
    'refused-half-a-number': {**COLD, 'id_priorite': ['1.5', '2']},
}
