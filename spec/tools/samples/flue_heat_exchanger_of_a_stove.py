from samples import pick


def draw(rng):
    poele = rng.choice(['wood-with-thermostat', 'wood-by-hand'])
    rooms = rng.randint(1, 4)
    parts = ['B'] + [rng.choice(['B', 'C']) for _ in range(rooms - 1)]
    areas = [pick(rng, 9, 16, 1) for _ in range(rooms)]
    part_b = sum(float(a) for a, p in zip(areas, parts) if p == 'B')
    part_c = sum(float(a) for a, p in zip(areas, parts) if p == 'C')
    part_b = int(part_b) + rng.choice([1, 1, 12])
    part_c = int(part_c) + rng.choice([1, 1, 20]) if part_c else rng.choice([0, 0, 15])
    # The kit BOOSTY belongs to alliance, so that assembly has another heater
    autre = rng.choice(['yes', 'no']) if poele == 'wood-with-thermostat' else 'yes'
    montage = rng.choice(['confort', 'alliance', 'sunwood'] if autre == 'yes' else ['confort', 'sunwood'])
    return {
        'poele': poele,
        'P_poele': rng.choice([pick(rng, 3, 12, 1), pick(rng, 5, 9, 1), '6', '8']),
        'conduit': rng.choice(['TI', 'IG', 'PGI']),
        'Tf_nom': pick(rng, 130, 340, 0),
        'S_B': str(part_b), 'S_hors': str(part_c), 'SHab_Tot': str(part_b + part_c + rng.randint(25, 60)),
        'partie': parts, 'SHab_Ch': areas, 'Pdep_Ch': [pick(rng, 0.1, 0.7, 2) for _ in range(rooms)],
        'Rat_t_autre_B': '0.5' if poele == 'wood-with-thermostat' else '0.75',
        'autre_en_B': autre,
        'montage': montage,
        'position': rng.choice(['2', '3', '4', '5', '6']),
        'P_Modul_R': pick(rng, 15, 90, 0), 'P_sou_base': pick(rng, 10, 30, 1), 'P_sou_pointe': pick(rng, 20, 60, 1),
        'gaines_sou': rng.choice(['default', 'project']), 'A_cond_sou_projet': pick(rng, 0, 12, 1), 'Ratfuitevc_sou_projet': rng.choice(['0', '1', pick(rng, 0, 1, 2)]),
    }


# A pellet stove of 7 kW, three bedrooms with warm air that are all of part B, electric radiators there too.
HOUSE = {
    'poele': 'wood-with-thermostat', 'P_poele': '7', 'conduit': 'PGI', 'Tf_nom': '180', 'S_B': '35', 'S_hors': '0', 'SHab_Tot': '90',
    'partie': ['B', 'B', 'B'], 'SHab_Ch': ['12', '11.5', '11.5'], 'Pdep_Ch': ['0.45', '0.4', '0.35'], 'Rat_t_autre_B': '0.5', 'autre_en_B': 'yes',
    'montage': 'confort', 'position': '4', 'P_Modul_R': '40', 'P_sou_base': '14', 'P_sou_pointe': '32',
    'gaines_sou': 'default', 'A_cond_sou_projet': '0', 'Ratfuitevc_sou_projet': '0',
}
BY_HAND = {**HOUSE, 'poele': 'wood-by-hand', 'Rat_t_autre_B': '0.75', 'conduit': 'TI', 'Tf_nom': '260'}
LARGE = {**HOUSE, 'S_B': '40', 'S_hors': '30', 'SHab_Tot': '140', 'partie': ['B', 'B', 'C'], 'SHab_Ch': ['12', '14', '16'], 'Pdep_Ch': ['0.5', '0.5', '0.8']}
# A PGI flue at 250 °C gives 0.5835 kW, half of 1.167 kW.
HALF = {**HOUSE, 'Tf_nom': '250', 'partie': ['B'], 'SHab_Ch': ['35'], 'Pdep_Ch': ['1.167']}
WARM = {**LARGE, 'Tf_nom': '300'}


def powers():
    cases = {}
    for flue in ('TI', 'IG', 'PGI'):
        for power, name in (('3', '3'), ('5.9', 'just-below-6'), ('6', '6'), ('8', '8'), ('8.1', 'just-above-8'), ('12', '12')):
            cases[f'{flue.lower()}-with-a-stove-of-{name}-kw'] = {**HOUSE, 'conduit': flue, 'P_poele': power, 'Tf_nom': '240'}
    return cases


# Cases chosen for a reason. The name says which.
NAMED = {
    'pellet-stove-and-three-bedrooms': HOUSE,
    'table-350-no-other-heater': {**HOUSE, 'autre_en_B': 'no'},
    'table-350-and-rooms-out-of-reach': {**HOUSE, 'autre_en_B': 'no', 'S_hors': '20', 'SHab_Tot': '120'},
    'table-352-warm-air-in-both-parts': LARGE,
    'table-353-stove-by-hand': BY_HAND,
    'table-354-stove-by-hand-both-parts': {**LARGE, 'poele': 'wood-by-hand', 'Rat_t_autre_B': '0.75'},
    'refused-warm-air-only-out-of-reach': {**LARGE, 'partie': ['C'], 'SHab_Ch': ['16'], 'Pdep_Ch': ['0.8']},
    'a-room-of-part-b-without-warm-air': {**HOUSE, 'S_B': '50'},
    'share-exactly-half': HALF,
    'share-above-half': {**HALF, 'Pdep_Ch': ['1.1']},
    'share-above-half-without-other-heater': {**HALF, 'Pdep_Ch': ['1.1'], 'autre_en_B': 'no'},
    'share-between-half-and-three-quarters-by-hand': {**HALF, 'Pdep_Ch': ['0.9'], 'poele': 'wood-by-hand', 'Rat_t_autre_B': '0.75'},
    'share-above-three-quarters-by-hand': {**HALF, 'Pdep_Ch': ['0.7'], 'poele': 'wood-by-hand', 'Rat_t_autre_B': '0.75'},
    'share-between-half-and-one-in-both-parts': {**WARM, 'Pdep_Ch': ['0.3', '0.3', '0.4']},
    'share-above-one-in-both-parts': {**WARM, 'Pdep_Ch': ['0.2', '0.2', '0.2']},
    **{f'fan-at-setting-{n}': {**HOUSE, 'position': n} for n in '2356'},
    'alliance': {**HOUSE, 'montage': 'alliance'},
    'alliance-with-ducts-of-the-project': {**HOUSE, 'montage': 'alliance', 'gaines_sou': 'project', 'A_cond_sou_projet': '7.5', 'Ratfuitevc_sou_projet': '0.8'},
    'confort-with-ducts-of-the-project': {**HOUSE, 'gaines_sou': 'project', 'A_cond_sou_projet': '7.5', 'Ratfuitevc_sou_projet': '0.8'},
    'refused-share-above-1': {**HOUSE, 'Ratfuitevc_sou_projet': '1.1'},
    'refused-negative-share': {**HOUSE, 'Ratfuitevc_sou_projet': '-0.1'},
    'refused-negative-duct-area': {**HOUSE, 'A_cond_sou_projet': '-1'},
    'refused-alliance-without-its-heater': {**HOUSE, 'montage': 'alliance', 'autre_en_B': 'no'},
    'alliance-normal-flow-needs-more': {**HOUSE, 'montage': 'alliance', 'P_sou_base': '40'},
    'sunwood': {**HOUSE, 'montage': 'sunwood'},
    **powers(),
    'refused-stove-without-night-rooms': {**LARGE, 'S_B': '0', 'partie': ['C'], 'SHab_Ch': ['16'], 'Pdep_Ch': ['0.8']},
    'fans-without-power': {**HOUSE, 'P_Modul_R': '0', 'P_sou_base': '0', 'P_sou_pointe': '0'},
    'refused-stove-below-3-kw': {**HOUSE, 'P_poele': '2.9'},
    'refused-stove-above-12-kw': {**HOUSE, 'P_poele': '12.1'},
    'refused-smoke-too-cool': {**HOUSE, 'Tf_nom': '50'},
    'refused-no-rooms': {**HOUSE, 'partie': [], 'SHab_Ch': [], 'Pdep_Ch': []},
    'refused-room-without-area': {**HOUSE, 'SHab_Ch': ['12', '0', '11.5']},
    'one-room-without-loss': {**HOUSE, 'Pdep_Ch': ['0.45', '0', '0.35']},
    'refused-rooms-without-loss': {**HOUSE, 'Pdep_Ch': ['0', '0', '0']},
    'refused-negative-loss': {**HOUSE, 'Pdep_Ch': ['0.45', '-0.1', '0.35']},
    'refused-bedrooms-larger-than-part-b': {**HOUSE, 'S_B': '34.9'},
    'refused-bedrooms-larger-than-zone-c': {**LARGE, 'S_hors': '15.9'},
    'refused-no-day-room': {**HOUSE, 'S_hors': '55'},
    'refused-negative-zone-c': {**HOUSE, 'S_hors': '-1'},
    'refused-stove-by-hand-without-main-heating': {**BY_HAND, 'autre_en_B': 'no'},
    'refused-negative-fan': {**HOUSE, 'P_Modul_R': '-1'},
    'refused-negative-supply-fan': {**HOUSE, 'P_sou_base': '-1'},
    'refused-negative-supply-fan-at-high-flow': {**HOUSE, 'P_sou_pointe': '-1'},
    'refused-stove-that-does-all': {**HOUSE, 'Rat_t_autre_B': '0'},
    'refused-stove-that-does-nothing': {**HOUSE, 'Rat_t_autre_B': '1'},
}

AT_THE_LIMIT = {
    'domain: S_ch_B <= S_B * (1 + rounding) -> S_ch_B < S_B * (1 + rounding)': 'Only bedrooms that are larger than part B by exactly a billionth of it tell them apart.',
    'domain: sum_over(room, Pdep_Ch) > 0 -> sum_over(room, Pdep_Ch) >= 0': 'Refused either way: Eq. 2569 divides by it.',
    'domain: Pmoy_Ech > 0 -> Pmoy_Ech >= 0': 'No temperature with a finite number of digits gives exactly 0.',
}
