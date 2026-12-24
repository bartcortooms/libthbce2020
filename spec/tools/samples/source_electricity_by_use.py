def draw(rng):
    if rng.random() < 0.05:
        # An air conditioner with time for hot water, which it cannot make: the domain refuses it.
        time = round(rng.uniform(0.01, 0.4), 3)
        return {**COOLER, **IDLE, 'Aut_ch': '1', 'tau_charge_ch': '1', 'R_fonctecs': str(time), 'R_pui_dispo': str(round(1 - time, 3))}
    if rng.random() < 0.25:
        # Hot water first, then cooling, in one hour. The time for hot water may be below its load.
        load = round(rng.uniform(0.5, 0.95), 3)
        time = rng.choice([load, round(load / 4, 3)])
        return {**THREE, 'Aut_ch': rng.choice(['0', '1']), 'i_a_refroidi': '1', 'tau_charge_ch': '0', 'tau_charge_fr': str(round(rng.random(), 3)), 'tau_charge_ecs': str(load), 'R_fonctecs': str(time), 'R_pui_dispo': str(round(1 - time, 3))}
    kind = rng.choice(['heating', 'cooling', 'hot-water', 'heating-and-hot-water', 'heating-and-hot-water', 'heating-and-cooling', 'all-three', 'all-three'])
    season = rng.choice(['0', '1', '1'])
    summer = rng.choice(['0', '1', '1'])
    cools = summer == '1' and kind in ('cooling', 'heating-and-cooling', 'all-three') and rng.random() < 0.7
    water = '0' if kind in ('heating', 'cooling', 'heating-and-cooling') else rng.choice(['0', '1', str(round(rng.random(), 3))])
    rooms = '0' if kind in ('hot-water', 'cooling') or season == '0' or cools else rng.choice(['0', '1', str(round(rng.random(), 3))])
    return {
        'id_fougen': kind,
        'Aut_ch': season,
        'Aut_fr': summer,
        'i_a_refroidi': '1' if cools else '0',
        'tau_charge_fr': rng.choice(['0', '1', *(str(round(rng.random(), 3)) for _ in range(4))]) if cools else '0',
        'tau_charge_ecs': water,
        'R_fonctecs': water,
        'tau_charge_ch': rooms,
        'R_pui_dispo': str(round(1 - float(water), 3)),
    }


BOTH = {'Aut_fr': '0', 'i_a_refroidi': '0', 'tau_charge_fr': '0', 'id_fougen': 'heating-and-hot-water', 'Aut_ch': '1', 'tau_charge_ecs': '0.3', 'R_fonctecs': '0.3', 'tau_charge_ch': '0.5', 'R_pui_dispo': '0.7'}
REST = {**BOTH, 'tau_charge_ecs': '0', 'R_fonctecs': '0', 'tau_charge_ch': '0', 'R_pui_dispo': '1'}
ROOMS = {**REST, 'id_fougen': 'heating', 'tau_charge_ch': '0.62'}
WATER = {**BOTH, 'id_fougen': 'hot-water', 'tau_charge_ch': '0'}
COOLER = {**REST, 'id_fougen': 'heating-and-cooling', 'Aut_ch': '0', 'Aut_fr': '1', 'i_a_refroidi': '1', 'tau_charge_fr': '0.4'}
THREE = {**BOTH, 'id_fougen': 'all-three', 'Aut_fr': '1'}
IDLE = {'i_a_refroidi': '0', 'tau_charge_fr': '0'}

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
    'air-conditioner-that-cools': COOLER,
    'air-conditioner-asked-for-cold-that-gives-none': {**COOLER, 'tau_charge_fr': '0'},
    'air-conditioner-at-rest-in-summer': {**COOLER, **IDLE},
    'air-conditioner-at-rest-in-winter': {**COOLER, **IDLE, 'Aut_ch': '1', 'Aut_fr': '0'},
    'air-conditioner-at-rest-in-both-seasons': {**COOLER, **IDLE, 'Aut_ch': '1'},
    'air-conditioner-at-rest-in-no-season': {**COOLER, **IDLE, 'Aut_fr': '0'},
    'air-conditioner-that-heats': {**COOLER, **IDLE, 'Aut_ch': '1', 'tau_charge_ch': '0.6'},
    'machine-that-only-cools': {**COOLER, 'id_fougen': 'cooling'},
    'machine-that-only-cools-at-rest': {**COOLER, **IDLE, 'id_fougen': 'cooling'},
    'machine-that-only-cools-at-rest-in-both-seasons': {**COOLER, **IDLE, 'id_fougen': 'cooling', 'Aut_ch': '1'},
    'machine-that-only-cools-at-rest-in-winter': {**COOLER, **IDLE, 'id_fougen': 'cooling', 'Aut_ch': '1', 'Aut_fr': '0'},
    'all-three-hot-water-and-cooling': {**THREE, 'tau_charge_ch': '0', 'i_a_refroidi': '1', 'tau_charge_fr': '0.5'},
    'all-three-hot-water-and-heating': THREE,
    'all-three-at-rest-in-summer': {**THREE, 'Aut_ch': '0', 'tau_charge_ecs': '0', 'R_fonctecs': '0', 'tau_charge_ch': '0', 'R_pui_dispo': '1'},
    'refused-cold-without-being-asked': {**COOLER, 'i_a_refroidi': '0'},
    'refused-heat-and-cold': {**COOLER, 'Aut_ch': '1', 'tau_charge_ch': '0.2'},
    'refused-cold-out-of-season': {**COOLER, 'Aut_fr': '0'},
    'refused-heater-that-cools': {**ROOMS, 'Aut_fr': '1', 'i_a_refroidi': '1', 'tau_charge_ch': '0'},
    'refused-cooler-that-heats': {**COOLER, **IDLE, 'id_fougen': 'cooling', 'Aut_ch': '1', 'tau_charge_ch': '0.2'},
    'refused-air-conditioner-with-hot-water': {**COOLER, **IDLE, 'tau_charge_ecs': '0.2', 'R_fonctecs': '0.2', 'R_pui_dispo': '0.8'},
    'refused-air-conditioner-with-time-for-hot-water': {**COOLER, **IDLE, 'Aut_ch': '1', 'tau_charge_ch': '1', 'R_fonctecs': '0.4', 'R_pui_dispo': '0.6'},
    'air-conditioner-at-full-load': {**COOLER, 'tau_charge_fr': '1'},
    'refused-half-a-flag': {**COOLER, 'i_a_refroidi': '0.5', 'tau_charge_fr': '0'},
    'refused-half-a-cooling-season': {**COOLER, **IDLE, 'Aut_fr': '0.5'},
    'refused-load-for-cooling-above-1': {**COOLER, 'tau_charge_fr': '1.1'},
    'refused-negative-load-for-cooling': {**COOLER, 'tau_charge_fr': '-0.1'},
    'refused-time-for-cooling-that-does-not-add-up': {**COOLER, 'R_pui_dispo': '0.6'},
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
