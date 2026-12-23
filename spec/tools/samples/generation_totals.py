from samples import pick


def several(rng, counts, low, high):
    return [rng.choice(['0', pick(rng, low, high), pick(rng, low, high)]) for _ in range(rng.choice(counts))]


def draw(rng):
    heaters = rng.choice([1, 2, 2, 3])
    count = rng.choice(['0', '0', '1', '5', '6', '7', '20', '71', '72', '73', str(rng.randint(0, 200))])
    return {
        'Q_cef_1_50': several(rng, [heaters], 1, 6000),
        'Q_cef_3_50': several(rng, [heaters], 1, 2400),
        'W_rechauffe': several(rng, [0, 0, 1, 2], 1, 300),
        'phi_vc': several(rng, [heaters], -20, 400),
        'phi_vc_sto': several(rng, [0, 1, 1, 2], 1, 120),
        'Q_rep_ch': rng.choice(['0', pick(rng, 1, 3000)]),
        'Q_rep_ecs': rng.choice(['0', '0', pick(rng, 1, 900)]),
        'id_relance_ch': rng.choice(['0', '0', '0', '1']),
        'Nb_sousdim_ch_1': count,
        'id_sousdim_court_ch_1': '1' if float(count) > 6 else rng.choice(['0', '0', '1']),
        'id_sousdim_long_ch_1': '1' if float(count) > 72 else '0',
    }


# Radiators and an electric tank.
HOUSE = {
    'Q_cef_1_50': ['1830.5', '0'], 'Q_cef_3_50': ['0', '900'], 'W_rechauffe': [], 'phi_vc': ['0', '0'], 'phi_vc_sto': ['52.5'],
    'Q_rep_ch': '0', 'Q_rep_ecs': '0', 'id_relance_ch': '0', 'Nb_sousdim_ch_1': '0', 'id_sousdim_court_ch_1': '0', 'id_sousdim_long_ch_1': '0',
}
WEAK = {**HOUSE, 'Q_cef_1_50': ['3000', '0'], 'Q_rep_ch': '450'}
WARNED = {'id_sousdim_court_ch_1': '1'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'house-with-radiators-and-a-tank': HOUSE,
    'radiators-that-are-too-weak': WEAK,
    'water-heater-that-is-too-weak': {**HOUSE, 'phi_vc_sto': [], 'Q_rep_ecs': '120', 'Nb_sousdim_ch_1': '3'},
    'both-too-weak-count-once': {**WEAK, 'phi_vc_sto': [], 'Q_rep_ecs': '120', 'Nb_sousdim_ch_1': '3'},
    'sixth-hour-in-a-row': {**WEAK, 'Nb_sousdim_ch_1': '5'},
    'seventh-hour-in-a-row': {**WEAK, 'Nb_sousdim_ch_1': '6'},
    'seventy-second-hour-in-a-row': {**WEAK, **WARNED, 'Nb_sousdim_ch_1': '71'},
    'seventy-third-hour-in-a-row': {**WEAK, **WARNED, 'Nb_sousdim_ch_1': '72'},
    'warning-that-stays': {**HOUSE, **WARNED, 'Nb_sousdim_ch_1': '9'},
    'long-warning-that-stays': {**HOUSE, **WARNED, 'id_sousdim_long_ch_1': '1'},
    'restart-ends-the-count': {**WEAK, **WARNED, 'Nb_sousdim_ch_1': '30', 'id_relance_ch': '1'},
    'restart-while-hot-water-is-missing': {**HOUSE, 'phi_vc_sto': [], 'Q_rep_ecs': '120', 'Nb_sousdim_ch_1': '5', 'id_relance_ch': '1'},
    'shared-loop-with-two-heaters': {**HOUSE, 'W_rechauffe': ['85.5', '40'], 'phi_vc': ['12', '30.5']},
    'refused-electricity-from-a-heater': {**HOUSE, 'Q_cef_1_50': ['-5', '0']},
    'refused-electricity-from-a-water-heater': {**HOUSE, 'Q_cef_3_50': ['0', '-5']},
    'refused-electricity-from-a-loop': {**HOUSE, 'W_rechauffe': ['-5']},
    'refused-negative-missing-heat': {**HOUSE, 'Q_rep_ch': '-5'},
    'refused-negative-missing-hot-water': {**HOUSE, 'Q_rep_ecs': '-5'},
    'refused-half-a-restart': {**HOUSE, 'id_relance_ch': '0.5'},
    'refused-negative-count': {**HOUSE, 'Nb_sousdim_ch_1': '-1'},
    'refused-half-an-hour': {**HOUSE, 'Nb_sousdim_ch_1': '2.5'},
    'refused-half-a-warning': {**HOUSE, 'id_sousdim_court_ch_1': '0.5'},
    'refused-half-a-long-warning': {**HOUSE, 'id_sousdim_long_ch_1': '0.5'},
}
