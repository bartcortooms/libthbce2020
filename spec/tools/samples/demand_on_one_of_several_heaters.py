from samples import pick


def draw(rng):
    service = rng.choice(['heating', 'hot-water'])
    mode = rng.choice(['without-priority', 'cascade', 'cascade'])
    numbers = rng.sample(range(1, 6), rng.choice([1, 2, 2, 3]))
    season = rng.choice(['0', '1', '1'])
    fresh = rng.choice(['0', pick(rng, 50, 9000), pick(rng, 50, 9000)])
    whole = rng.choice([fresh, str(round(float(fresh) + rng.uniform(1, 3000), 1))])
    kind = rng.choice([service, 'heating-and-hot-water', 'heating-and-hot-water', *(['heating-and-cooling'] if service == 'heating' else [])])
    return {
        'id_fonction': service,
        'id_type_priorite': mode,
        'id_fougen': kind,
        'i_a_refroidi': '0' if kind == service else rng.choice(['0', '0', '1']),
        'i_a_refroidi_autre': [rng.choice(['0', '0', '1']) for _ in numbers[1:]],
        'id_hivernal': rng.choice(['all-year', 'winter', 'summer']),
        'id_priorite': str(numbers[0]),
        'id_priorite_autre': [str(number) for number in numbers[1:]],
        'R_dim': rng.choice(['1', '1', '2', '3']),
        'P_ngen': pick(rng, 1000, 12000, 0),
        'R_dim_autre': [rng.choice(['1', '1', '2']) for _ in numbers[1:]],
        'P_ngen_autre': [pick(rng, 1000, 12000, 0) for _ in numbers[1:]],
        'en_service': season if service == 'heating' else rng.choice(['0', '1', '1', '1']),
        'Aut_ch': season,
        'IMOIS': str(rng.randint(1, 12)),
        'Q_req_tot_ar': whole,
        'Q_req_tot_sr': fresh,
        'Q_rest_prec': rng.choice(['0', whole, str(round(float(whole) * rng.random(), 1))]),
        'R_fonctecs': rng.choice(['0', '1', str(round(rng.random(), 3)), str(round(rng.random(), 3))]),
    }


PUMP = {
    'i_a_refroidi': '0', 'i_a_refroidi_autre': ['0'],
    'id_fonction': 'heating', 'id_type_priorite': 'cascade', 'id_fougen': 'heating-and-hot-water', 'id_hivernal': 'all-year',
    'id_priorite': '1', 'id_priorite_autre': ['2'], 'R_dim': '1', 'P_ngen': '6000', 'R_dim_autre': ['1'], 'P_ngen_autre': ['3000'],
    'en_service': '1', 'Aut_ch': '1', 'IMOIS': '1', 'Q_req_tot_ar': '7200.5', 'Q_req_tot_sr': '6800.5', 'Q_rest_prec': '0', 'R_fonctecs': '0.25',
}
BACKUP = {**PUMP, 'id_fougen': 'heating', 'id_priorite': '2', 'id_priorite_autre': ['1'], 'P_ngen': '3000', 'P_ngen_autre': ['6000'], 'Q_rest_prec': '1950.5', 'R_fonctecs': '0'}
WATER = {**PUMP, 'id_fonction': 'hot-water', 'Q_req_tot_ar': '1500', 'Q_req_tot_sr': '1200', 'R_fonctecs': '0'}
ELEMENT = {**WATER, 'id_fougen': 'hot-water', 'id_priorite': '2', 'id_priorite_autre': ['1'], 'P_ngen': '3000', 'P_ngen_autre': ['6000'], 'Q_rest_prec': '400'}
SHARED = {**PUMP, 'i_a_refroidi_autre': ['0', '0'], 'id_type_priorite': 'without-priority', 'R_dim': '2', 'P_ngen': '4000', 'R_dim_autre': ['1', '3'], 'P_ngen_autre': ['3000', '1500'], 'id_priorite_autre': ['1', '1']}
SHARED_WATER = {**SHARED, 'id_fonction': 'hot-water', 'R_fonctecs': '0'}
REST_ONLY = {**SHARED_WATER, 'Q_req_tot_sr': '0', 'Q_req_tot_ar': '620'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'heat-pump-that-also-made-hot-water': PUMP,
    'backup-gets-what-is-left': BACKUP,
    'backup-with-nothing-left-to-give': {**BACKUP, 'Q_rest_prec': '0'},
    'third-of-three': {**BACKUP, 'i_a_refroidi_autre': ['0', '0'], 'id_priorite': '7', 'id_priorite_autre': ['1', '3'], 'R_dim_autre': ['1', '1'], 'P_ngen_autre': ['6000', '2000'], 'Q_rest_prec': '310.5'},
    'second-of-three': {**BACKUP, 'i_a_refroidi_autre': ['0', '0'], 'id_priorite_autre': ['3', '1'], 'R_dim_autre': ['1', '1'], 'P_ngen_autre': ['6000', '2000'], 'Q_rest_prec': '310.5'},
    'order-that-begins-with-2': {**PUMP, 'id_priorite': '2', 'id_priorite_autre': ['5'], 'Q_rest_prec': '3'},
    'heat-pump-busy-with-hot-water-all-hour': {**PUMP, 'R_fonctecs': '1'},
    'backup-when-the-heat-pump-had-no-time': {**BACKUP, 'Q_rest_prec': '7200.5'},
    'heating-without-demand': {**PUMP, 'Q_req_tot_ar': '0', 'Q_req_tot_sr': '0'},
    'heating-out-of-season': {**PUMP, 'en_service': '0', 'Aut_ch': '0', 'Q_req_tot_sr': '0', 'Q_req_tot_ar': '310'},
    'single-heater': {**PUMP, 'i_a_refroidi_autre': [], 'id_priorite_autre': [], 'R_dim_autre': [], 'P_ngen_autre': []},
    'hot-water-by-the-heat-pump': WATER,
    'hot-water-that-the-element-finishes': ELEMENT,
    'hot-water-in-summer': {**WATER, 'Aut_ch': '0', 'IMOIS': '7'},
    'hot-water-in-summer-without-demand': {**WATER, 'Aut_ch': '0', 'IMOIS': '7', 'Q_req_tot_ar': '0', 'Q_req_tot_sr': '0'},
    'hot-water-in-winter-without-demand': {**WATER, 'Q_req_tot_ar': '0', 'Q_req_tot_sr': '0'},
    'element-without-demand': {**ELEMENT, 'Q_rest_prec': '0'},
    'day-without-hot-water': {**WATER, 'en_service': '0'},
    **{f'winter-heater-in-month-{month}': {**ELEMENT, 'id_hivernal': 'winter', 'IMOIS': str(month)} for month in (5, 6, 9, 10)},
    **{f'summer-heater-in-month-{month}': {**ELEMENT, 'id_hivernal': 'summer', 'IMOIS': str(month)} for month in (4, 5, 10, 11)},
    'winter-value-of-a-heater-for-both': {**WATER, 'id_hivernal': 'winter', 'Aut_ch': '0', 'IMOIS': '7'},
    'three-heaters-that-share': SHARED,
    'hot-water-that-is-shared': SHARED_WATER,
    'shared-rest-without-new-demand': REST_ONLY,
    'shared-rest-out-of-season': {**REST_ONLY, 'Aut_ch': '0', 'IMOIS': '7'},
    'shared-rest-for-a-heater-of-hot-water': {**REST_ONLY, 'id_fougen': 'hot-water'},
    'smallest-powers': {**SHARED, 'P_ngen': '1', 'P_ngen_autre': ['1', '1']},
    'reversible-heat-pump-that-heats': {**PUMP, 'id_fougen': 'heating-and-cooling', 'R_fonctecs': '0'},
    'heat-pump-that-cools': {**PUMP, 'id_fougen': 'heating-and-cooling', 'R_fonctecs': '0', 'i_a_refroidi': '1'},
    'backup-of-a-heat-pump-that-cools': {**BACKUP, 'Q_rest_prec': '7200.5', 'i_a_refroidi_autre': ['1']},
    'shared-with-one-that-cools': {**SHARED, 'i_a_refroidi_autre': ['1', '0']},
    'shared-by-one-that-cools': {**SHARED, 'i_a_refroidi': '1'},
    'shared-and-all-cool': {**SHARED, 'i_a_refroidi': '1', 'i_a_refroidi_autre': ['1', '1']},
    'shared-hot-water-of-machines-that-cool': {**SHARED_WATER, 'i_a_refroidi': '1', 'i_a_refroidi_autre': ['1', '0']},
    'hot-water-in-december': {**WATER, 'IMOIS': '12'},
    'refused-half-a-flag': {**PUMP, 'i_a_refroidi': '0.5'},
    'refused-half-a-flag-elsewhere': {**PUMP, 'i_a_refroidi_autre': ['0.5']},
    'refused-electric-heater-that-cools': {**BACKUP, 'i_a_refroidi': '1'},
    'refused-water-heater-that-cools': {**ELEMENT, 'i_a_refroidi': '1'},
    'refused-hot-water-from-an-air-conditioner': {**WATER, 'id_fougen': 'heating-and-cooling'},
    'refused-same-number': {**PUMP, 'id_priorite_autre': ['1']},
    'refused-number-0': {**PUMP, 'id_priorite': '0'},
    'refused-half-a-number': {**PUMP, 'id_priorite_autre': ['1.5']},
    'refused-half-a-number-of-its-own': {**PUMP, 'id_priorite': '1.5'},
    'refused-number-0-elsewhere': {**BACKUP, 'id_priorite_autre': ['0']},
    'refused-wrong-service': {**BACKUP, 'id_fougen': 'hot-water'},
    'refused-season-that-differs': {**PUMP, 'Aut_ch': '0'},
    'refused-half-a-season': {**WATER, 'Aut_ch': '0.5'},
    'refused-half-a-service': {**WATER, 'en_service': '0.5'},
    'refused-month-0': {**WATER, 'IMOIS': '0'},
    'refused-month-13': {**WATER, 'IMOIS': '13'},
    'refused-half-a-month': {**WATER, 'IMOIS': '3.5'},
    'refused-no-power': {**SHARED, 'P_ngen': '0.5'},
    'refused-no-power-elsewhere': {**SHARED, 'P_ngen_autre': ['3000', '0.5']},
    'refused-half-a-heater': {**SHARED, 'R_dim': '0.5'},
    'refused-half-another-heater': {**SHARED, 'R_dim_autre': ['1', '0.5']},
    'refused-negative-demand': {**PUMP, 'Q_req_tot_sr': '-1'},
    'refused-less-with-the-rest': {**PUMP, 'Q_req_tot_ar': '6800'},
    'refused-more-left-than-asked': {**BACKUP, 'Q_rest_prec': '7201'},
    'refused-negative-rest': {**BACKUP, 'Q_rest_prec': '-1'},
    'refused-more-than-an-hour': {**PUMP, 'R_fonctecs': '1.01'},
    'refused-negative-time': {**PUMP, 'R_fonctecs': '-0.01'},
}

AT_THE_LIMIT = {
    'n_avant: id_priorite_autre < id_priorite -> id_priorite_autre <= id_priorite': 'Equal numbers are refused in a cascade, and without priority the count has no effect.',
}
