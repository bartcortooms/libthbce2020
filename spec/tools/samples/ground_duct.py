from samples import pick

DUCT = {'theta_ext': '-4', 'we': '0.003', 'theta_sol': '9', 'q_m_air_neuf': ['0.05'], 'Aut_ch': ['1'], 'calculation': 'Th-C', 'n_d': '1', 'L': '35', 'd_i': '0.2', 'e_p': '0.006', 'lambda_tube': '0.4',
        'type_gest_PC': 'outdoor-and-outlet', 'theta_ext_arret_PC_hiver': '12', 'theta_ext_arret_PC_ete': '22', 'delta_by_pass_PC': '0'}


def duct(**changed):
    return {**DUCT, **{name: value if isinstance(value, list) else str(value) for name, value in changed.items()}}


def draw(rng):
    units = rng.choice([1, 1, 2, 3])
    summer = rng.random() < 0.5
    return duct(theta_ext=pick(rng, 5, 38) if summer else pick(rng, -15, 20), we=pick(rng, 0, 0.016, 4), theta_sol=pick(rng, 3, 20),
                q_m_air_neuf=[rng.choice(['0', *(pick(rng, 0.01, 0.2, 3) for _ in range(5))]) for _ in range(units)],
                Aut_ch=['0'] * units if summer else [rng.choice(['0', '1']) for _ in range(units)], calculation=rng.choice(['Th-B', *['Th-C', 'Th-D'] * 3]),
                n_d=rng.choice([1, 1, 2, 5]), L=pick(rng, 10, 80, 0).replace('.0', ''), d_i=rng.choice(['0.1', '0.16', '0.2', '0.315']), e_p=rng.choice(['0', '0.004', '0.006', '0.02']),
                lambda_tube=rng.choice(['0.17', '0.4', '1.6']), type_gest_PC=rng.choice(['outdoor', 'outdoor-and-outlet']), theta_ext_arret_PC_hiver=pick(rng, 5, 18), theta_ext_arret_PC_ete=pick(rng, 12, 26),
                delta_by_pass_PC=rng.choice(['0', '1']))


SUMMER = {'theta_ext': '31', 'we': '0.011', 'theta_sol': '14', 'Aut_ch': ['0']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-day': duct(),
    'summer-day': duct(**SUMMER),
    'summer-comfort': duct(**SUMMER, calculation='Th-D'),
    'bbio-has-no-duct': duct(calculation='Th-B'),
    'mild-winter-day': duct(theta_ext='13'),
    'winter-day-at-the-limit': duct(theta_ext='12', theta_sol='15'),
    'winter-day-just-below-the-limit': duct(theta_ext='11.5', theta_sol='15'),
    'winter-day-above-the-limit': duct(theta_ext='12.5', theta_sol='15'),
    'ground-colder-than-winter-air': duct(theta_ext='11', theta_sol='8'),
    'the-same-with-a-control-by-outdoor-air': duct(theta_ext='11', theta_sol='8', type_gest_PC='outdoor'),
    'ground-as-warm-as-winter-air': duct(theta_ext='9'),
    'cool-summer-day': duct(**{**SUMMER, 'theta_ext': '19'}),
    'summer-day-at-the-limit': duct(**{**SUMMER, 'theta_ext': '22'}),
    'summer-day-just-above-the-limit': duct(**{**SUMMER, 'theta_ext': '22.5'}),
    'ground-warmer-than-summer-air': duct(**{**SUMMER, 'theta_ext': '23', 'theta_sol': '24'}),
    'the-same-in-summer-with-a-control-by-outdoor-air': duct(**{**SUMMER, 'theta_ext': '23', 'theta_sol': '24'}, type_gest_PC='outdoor'),
    'ground-as-warm-as-summer-air': duct(**{**SUMMER, 'theta_sol': '31'}),
    'no-bypass-in-winter': duct(theta_ext='25', type_gest_PC='outdoor', theta_ext_arret_PC_hiver='100', theta_ext_arret_PC_ete='0'),
    'no-bypass-in-summer': duct(**{**SUMMER, 'theta_ext': '2'}, type_gest_PC='outdoor', theta_ext_arret_PC_hiver='100', theta_ext_arret_PC_ete='0'),
    'two-units-one-heating': duct(q_m_air_neuf=['0.05', '0.03'], Aut_ch=['0', '1']),
    'two-units-none-heating': duct(**{**SUMMER, 'Aut_ch': ['0', '0']}, q_m_air_neuf=['0.05', '0.03']),
    'one-unit-without-air': duct(q_m_air_neuf=['0.05', '0'], Aut_ch=['0', '1']),
    'no-air': duct(q_m_air_neuf=['0']),
    'almost-no-air': duct(q_m_air_neuf=['0.000001']),
    'three-pipes': duct(n_d='3', q_m_air_neuf=['0.15']),
    'short-duct-with-much-air': duct(L='8', q_m_air_neuf=['0.3']),
    'concrete-pipe': duct(d_i='0.3', e_p='0.05', lambda_tube='1.6'),
    'pipe-without-thickness': duct(e_p='0'),
    'indoor-control-without-effect': duct(delta_by_pass_PC='1'),
    'outdoor-humidity-just-below-0': duct(we='-0.0001'),
    'refused-no-units': duct(q_m_air_neuf=[], Aut_ch=[]),
    'refused-negative-flow': duct(q_m_air_neuf=['0.05', '-0.01'], Aut_ch=['1', '1']),
    'refused-half-a-season': duct(Aut_ch=['0.5']),
    'refused-half-a-bypass': duct(delta_by_pass_PC='0.5'),
    'refused-no-pipes': duct(n_d='0'),
    'refused-one-and-a-half-pipes': duct(n_d='1.5'),
    'refused-no-length': duct(L='0'),
    'refused-no-diameter': duct(d_i='0'),
    'refused-negative-thickness': duct(e_p='-0.001'),
    'refused-wall-without-conductivity': duct(lambda_tube='0'),
    'refused-negative-limit-in-winter': duct(theta_ext_arret_PC_hiver='-1'),
    'refused-negative-limit-in-summer': duct(theta_ext_arret_PC_ete='-1'),
    'limits-of-0-degrees': duct(theta_ext_arret_PC_hiver='0', theta_ext_arret_PC_ete='0'),
    'refused-no-exchange-with-the-air': duct(theta_ext='-1300'),
}

AT_THE_LIMIT = {
    'domain: d_i > 0 -> d_i >= 0': 'Refused either way: Eq. 725 divides by the diameter.',
    'domain: lambda_tube > 0 -> lambda_tube >= 0': 'Refused either way: Eq. 724 divides by the conductivity.',
    'domain: a_air > 0 -> a_air >= 0': 'The bracket of Eq. 725 is 0 only at temperatures without a finite decimal form.',
}
