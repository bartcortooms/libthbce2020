def draw(rng):
    kind = rng.choice(['heating', 'hot-water', 'heating-and-hot-water', 'heating-and-hot-water'])
    season = rng.choice(['0', '1', '1'])
    water = '0' if kind == 'heating' else rng.choice(['0', '1', str(round(rng.random(), 3))])
    rooms = '0' if kind == 'hot-water' or season == '0' else rng.choice(['0', '1', str(round(rng.random(), 3))])
    return {
        'id_fougen': kind,
        'Aut_ch': season,
        'tau_charge_ecs': water,
        'R_fonctecs': water,
        'tau_charge_ch': rooms,
        'R_pui_dispo': str(round(1 - float(water), 3)),
    }


BOTH = {'id_fougen': 'heating-and-hot-water', 'Aut_ch': '1', 'tau_charge_ecs': '0.3', 'R_fonctecs': '0.3', 'tau_charge_ch': '0.5', 'R_pui_dispo': '0.7'}
REST = {**BOTH, 'tau_charge_ecs': '0', 'R_fonctecs': '0', 'tau_charge_ch': '0', 'R_pui_dispo': '1'}
ROOMS = {**REST, 'id_fougen': 'heating', 'tau_charge_ch': '0.62'}
WATER = {**BOTH, 'id_fougen': 'hot-water', 'tau_charge_ch': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'hot-water-and-heating': BOTH,
    'full-hour-for-both': {**BOTH, 'tau_charge_ch': '1'},
    'hot-water-all-hour': {**BOTH, 'tau_charge_ecs': '1', 'R_fonctecs': '1', 'tau_charge_ch': '0', 'R_pui_dispo': '0'},
    'time-below-the-load': {**BOTH, 'R_fonctecs': '0.2', 'R_pui_dispo': '0.8'},
    'machine-for-heating': ROOMS,
    'machine-for-heating-at-rest': {**ROOMS, 'tau_charge_ch': '0'},
    'machine-for-heating-out-of-season': {**ROOMS, 'Aut_ch': '0', 'tau_charge_ch': '0'},
    'refused-machine-for-heating-that-heats-out-of-season': {**ROOMS, 'Aut_ch': '0'},
    'machine-for-hot-water': WATER,
    'machine-for-hot-water-at-rest': {**REST, 'id_fougen': 'hot-water'},
    'machine-for-both-at-rest-in-winter': REST,
    'machine-for-both-at-rest-in-summer': {**REST, 'Aut_ch': '0'},
    'refused-time-above-the-load': {**BOTH, 'tau_charge_ecs': '0.1', 'R_fonctecs': '0.5', 'tau_charge_ch': '0.2', 'R_pui_dispo': '0.5'},
    'refused-time-that-does-not-add-up': {**BOTH, 'R_pui_dispo': '0.6'},
    'refused-negative-time': {**BOTH, 'R_fonctecs': '-0.1', 'R_pui_dispo': '1', 'tau_charge_ch': '0'},
    'refused-heating-machine-that-makes-hot-water': {**ROOMS, 'tau_charge_ecs': '0.1'},
    'refused-water-machine-that-heats': {**WATER, 'tau_charge_ch': '0.1'},
    'refused-heating-out-of-season': {**BOTH, 'Aut_ch': '0'},
    'refused-half-a-season': {**BOTH, 'Aut_ch': '0.5'},
    'refused-load-for-hot-water-above-1': {**BOTH, 'tau_charge_ecs': '1.1'},
    'refused-negative-load-for-hot-water': {**BOTH, 'tau_charge_ecs': '-0.1', 'R_fonctecs': '0'},
    'refused-load-for-heating-above-1': {**BOTH, 'tau_charge_ch': '1.1'},
    'refused-negative-load-for-heating': {**BOTH, 'tau_charge_ch': '-0.1', 'R_fonctecs': '0.1'},
    'refused-more-than-an-hour': {**BOTH, 'R_pui_dispo': '1.1'},
    'refused-negative-part-of-the-hour': {**BOTH, 'R_pui_dispo': '-0.1', 'R_fonctecs': '0.1'},
}

AT_THE_LIMIT = {
    'domain: abs(R_pui_dispo + R_fonctecs - 1) <= 1e-09 -> abs(R_pui_dispo + R_fonctecs - 1) < 1e-09': 'The limit is a room for rounding. Ordinary numbers cannot hold a difference of exactly 1e-9.',
}
