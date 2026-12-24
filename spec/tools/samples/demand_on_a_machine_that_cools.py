from samples import pick


def draw(rng):
    numbers = rng.sample(range(1, 6), rng.choice([1, 1, 2, 2, 3]))
    whole = rng.choice(['0', pick(rng, 50, 9000), pick(rng, 50, 9000)])
    return {
        'id_type_priorite': rng.choice(['without-priority', 'cascade']),
        'id_fougen': rng.choice(['cooling', 'heating-and-cooling', 'heating-and-cooling']),
        'id_priorite_fr': str(numbers[0]),
        'id_priorite_fr_autre': [str(number) for number in numbers[1:]],
        'R_dim': rng.choice(['1', '1', '2', '3']),
        'P_ngen_fr': pick(rng, 1000, 12000, 0),
        'R_dim_autre': [rng.choice(['1', '1', '2']) for _ in numbers[1:]],
        'P_ngen_fr_autre': [pick(rng, 1000, 12000, 0) for _ in numbers[1:]],
        'Aut_fr': rng.choice(['0', '1', '1', '1']),
        'Aut_ch': rng.choice(['0', '1']),
        'Q_req_tot_ar_fr': whole,
        'Q_rest_prec': rng.choice(['0', whole, str(round(float(whole) * rng.random(), 1))]),
        'R_fonctecs': rng.choice(['0', '0', '0', '1', str(round(rng.random(), 3))]),
    }


ALONE = {
    'id_type_priorite': 'without-priority', 'id_fougen': 'heating-and-cooling', 'id_priorite_fr': '1', 'id_priorite_fr_autre': [], 'R_dim': '1', 'P_ngen_fr': '3500',
    'R_dim_autre': [], 'P_ngen_fr_autre': [], 'Aut_fr': '1', 'Aut_ch': '0', 'Q_req_tot_ar_fr': '2800.5', 'Q_rest_prec': '0', 'R_fonctecs': '0',
}
NOTHING = {'Q_req_tot_ar_fr': '0'}
FIRST = {**ALONE, 'id_type_priorite': 'cascade', 'id_priorite_fr_autre': ['2'], 'R_dim_autre': ['1'], 'P_ngen_fr_autre': ['2000']}
SECOND = {**FIRST, 'id_priorite_fr': '2', 'id_priorite_fr_autre': ['1'], 'P_ngen_fr': '2000', 'P_ngen_fr_autre': ['3500'], 'Q_rest_prec': '640.5'}
SHARED = {**ALONE, 'R_dim': '2', 'R_dim_autre': ['1', '3'], 'P_ngen_fr_autre': ['3000', '1500'], 'id_priorite_fr_autre': ['1', '1']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'air-conditioner-alone': ALONE,
    'alone-in-a-cascade': {**ALONE, 'id_type_priorite': 'cascade'},
    'both-seasons-and-a-demand': {**ALONE, 'Aut_ch': '1'},
    'both-seasons-without-demand': {**ALONE, **NOTHING, 'Aut_ch': '1'},
    'cooling-season-without-demand': {**ALONE, **NOTHING},
    'machine-that-only-cools-without-demand': {**ALONE, **NOTHING, 'id_fougen': 'cooling', 'Aut_ch': '1'},
    'demand-that-waits-outside-the-season': {**ALONE, 'Aut_fr': '0', 'Aut_ch': '1'},
    'machine-that-only-cools-outside-the-season': {**ALONE, 'id_fougen': 'cooling', 'Aut_fr': '0'},
    'after-hot-water': {**ALONE, 'R_fonctecs': '0.35'},
    'hot-water-took-the-whole-hour': {**ALONE, 'R_fonctecs': '1', 'Aut_ch': '1'},
    'first-of-two': FIRST,
    'second-of-two': SECOND,
    'second-of-two-with-nothing-left': {**SECOND, 'Q_rest_prec': '0'},
    'second-with-nothing-left-in-both-seasons': {**SECOND, 'Q_rest_prec': '0', 'Aut_ch': '1'},
    'second-when-the-first-had-no-time': {**SECOND, 'Q_rest_prec': '2800.5'},
    'third-of-three': {**SECOND, 'id_priorite_fr': '7', 'id_priorite_fr_autre': ['1', '3'], 'R_dim_autre': ['1', '1'], 'P_ngen_fr_autre': ['3500', '2500'], 'Q_rest_prec': '310.5'},
    'order-that-begins-with-2': {**FIRST, 'id_priorite_fr': '2', 'id_priorite_fr_autre': ['5'], 'Q_rest_prec': '3'},
    'three-machines-that-share': SHARED,
    'shared-without-demand-in-both-seasons': {**SHARED, **NOTHING, 'Aut_ch': '1'},
    'smallest-powers': {**SHARED, 'P_ngen_fr': '1', 'P_ngen_fr_autre': ['1', '1']},
    'refused-same-number': {**FIRST, 'id_priorite_fr_autre': ['1']},
    'refused-number-0': {**FIRST, 'id_priorite_fr': '0'},
    'refused-half-a-number': {**FIRST, 'id_priorite_fr': '1.5'},
    'refused-number-0-elsewhere': {**SECOND, 'id_priorite_fr_autre': ['0']},
    'refused-half-a-number-elsewhere': {**FIRST, 'id_priorite_fr_autre': ['2.5']},
    'refused-half-a-season': {**ALONE, 'Aut_fr': '0.5'},
    'refused-half-a-heating-season': {**ALONE, 'Aut_ch': '0.5'},
    'refused-no-power': {**SHARED, 'P_ngen_fr': '0.5'},
    'refused-no-power-elsewhere': {**SHARED, 'P_ngen_fr_autre': ['3000', '0.5']},
    'refused-half-a-machine': {**SHARED, 'R_dim': '0.5'},
    'refused-half-another-machine': {**SHARED, 'R_dim_autre': ['1', '0.5']},
    'refused-demand-for-heat': {**ALONE, 'Q_req_tot_ar_fr': '-1', 'Q_rest_prec': '-1'},
    'refused-more-left-than-asked': {**SECOND, 'Q_rest_prec': '2801'},
    'refused-negative-rest': {**SECOND, 'Q_rest_prec': '-1'},
    'refused-more-than-an-hour': {**ALONE, 'R_fonctecs': '1.01'},
    'refused-negative-time': {**ALONE, 'R_fonctecs': '-0.01'},
}

AT_THE_LIMIT = {
    'n_avant: id_priorite_fr_autre < id_priorite_fr -> id_priorite_fr_autre <= id_priorite_fr': 'Equal numbers are refused in a cascade, and without priority the count has no effect.',
}
