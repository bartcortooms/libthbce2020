from samples import pick

HOUR = {'theta_ext': '16', 'q_m_air_neuf': ['0.0625'], 'Aut_ch': ['1'], 'type_gest_PC': 'indoor-and-outdoor', 'theta_int_by_pass_PC_hiver': '23', 'theta_ext_by_pass_PC_hiver': '14',
        'theta_int_by_pass_PC_ete': '21', 'theta_ext_by_pass_PC_ete': '12', 'theta_i_fin': ['24']}


def hour(**changed):
    return {**HOUR, **{name: value if isinstance(value, list) else str(value) for name, value in changed.items()}}


def draw(rng):
    units = rng.choice([1, 1, 2, 3])
    return hour(theta_ext=rng.choice([pick(rng, -10, 35), pick(rng, 10, 24)]), q_m_air_neuf=[rng.choice(['0', *(pick(rng, 0.01, 0.2, 3) for _ in range(4))]) for _ in range(units)],
                Aut_ch=[rng.choice(['0', '0', '1']) for _ in range(units)], type_gest_PC=rng.choice(['no-bypass', *['indoor-and-outdoor'] * 4]), theta_int_by_pass_PC_hiver=pick(rng, 18, 25),
                theta_ext_by_pass_PC_hiver=pick(rng, 8, 18), theta_int_by_pass_PC_ete=pick(rng, 18, 25), theta_ext_by_pass_PC_ete=pick(rng, 8, 18), theta_i_fin=[pick(rng, 17, 29) for _ in range(units)])


TWO = {'q_m_air_neuf': ['0.06', '0.02'], 'Aut_ch': ['0', '0'], 'theta_i_fin': ['20', '26']}

NAMED = {
    'warm-rooms-in-the-heating-season': hour(),
    'no-bypass': hour(type_gest_PC='no-bypass'),
    'rooms-not-warm-enough': hour(theta_i_fin=['22']),
    'the-same-in-the-rest-of-the-year': hour(theta_i_fin=['22'], Aut_ch=['0']),
    'too-cold-outdoors': hour(theta_ext='13'),
    'the-same-outdoors-in-the-rest-of-the-year': hour(theta_ext='13', Aut_ch=['0']),
    'too-cold-outdoors-in-the-rest-of-the-year': hour(theta_ext='11', Aut_ch=['0']),
    'rooms-not-warm-enough-in-the-rest-of-the-year': hour(theta_i_fin=['20'], Aut_ch=['0']),
    'hotter-outdoors': hour(theta_ext='30', Aut_ch=['0']),
    'outdoors-as-warm-as-the-rooms': hour(theta_ext='24'),
    'outdoors-at-the-limit': hour(theta_ext='14'),
    'rooms-at-the-limit': hour(theta_i_fin=['23']),
    'outdoors-at-the-limit-of-summer': hour(theta_ext='12', Aut_ch=['0']),
    'rooms-at-the-limit-of-summer': hour(theta_i_fin=['21'], Aut_ch=['0']),
    'two-units-weighted-by-air': hour(**TWO),
    'two-units-one-heating': hour(**{**TWO, 'Aut_ch': ['0', '1']}),
    'two-units-without-air': hour(**{**TWO, 'q_m_air_neuf': ['0', '0']}),
    'one-unit-without-air': hour(q_m_air_neuf=['0']),
    # Flows and temperatures without rounding in binary, so that the mean is exactly at the limit in any program.
    'two-units-with-a-mean-as-warm-as-outdoors': hour(theta_ext='24.25', q_m_air_neuf=['0.0625', '0.1875'], Aut_ch=['1', '0'], theta_i_fin=['22', '25']),
    'two-units-with-a-mean-at-the-limit': hour(q_m_air_neuf=['0.0625', '0.1875'], Aut_ch=['1', '0'], theta_i_fin=['17', '25']),
    'refused-no-units': hour(q_m_air_neuf=[], Aut_ch=[], theta_i_fin=[]),
    'refused-negative-flow': hour(q_m_air_neuf=['-0.01']),
    'refused-half-a-season': hour(Aut_ch=['0.5']),
}
