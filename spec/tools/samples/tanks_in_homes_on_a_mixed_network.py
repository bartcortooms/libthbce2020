from samples import pick

ZONES = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3']


def network(**changes):
    """Thirty flats with 80 litres each, heated for seven months, with a departure temperature that follows the weather."""
    return {'zone_climatique': 'H1b', 'V_uw_hebdo': ['14000', '9500'], 'Nb_LOGIX': '30', 'V_LOGIX': '80', 'UA_LOGIX': '1.2',
            'L_vc_LOGIX': '180', 'L_hvc_LOGIX': '60', 'U_vc_LOGIX': '0.25', 'U_hvc_LOGIX': '0.2', 'D': '0.04', 'Pcirc_ECS_LOGIX': '240', 'T_depLOGIX': '80',
            'Nb_moisCH': '7', 'gestion': 'outdoor-temperature', 'T_dep_CH_nom': '60', 'Chute_CH_nom': '15', 'theta_base_ext': '-9',
            'theta_ext': ['-12', '-9', '-2.5', '3', '6', '10', '13.5', '14', '14.5', '18', '27']} | changes


def draw(rng):
    flats = rng.randint(2, 60)
    return network(
        zone_climatique=rng.choice(ZONES), V_uw_hebdo=[str(round(flats * rng.uniform(150, 1100))) for _ in range(rng.randint(1, 3))], Nb_LOGIX=str(flats),
        V_LOGIX=rng.choice(['80', '120']), UA_LOGIX=pick(rng, 0.5, 2.5, 2), L_vc_LOGIX=str(rng.choice([0, 25, 90, 180, 340])), L_hvc_LOGIX=str(rng.choice([0, 12, 60, 150])),
        U_vc_LOGIX=pick(rng, 0.1, 0.5, 2), U_hvc_LOGIX=pick(rng, 0.1, 0.5, 2), D=pick(rng, 0.02, 0.08, 3), Pcirc_ECS_LOGIX=str(rng.randint(40, 600)), T_depLOGIX=str(rng.randint(65, 90)),
        Nb_moisCH=str(rng.choice([0, 3, 5.5, 6, 7, 8, 9, 12])), gestion=rng.choice(['constant', 'outdoor-temperature', 'outdoor-temperature']),
        T_dep_CH_nom=str(rng.randint(35, 75)), Chute_CH_nom=str(rng.choice([5, 7.5, 10, 15, 20, 30])), theta_base_ext=rng.choice(['-9', '-6', '-3', '-13']),
        theta_ext=[*(pick(rng, -14, 30) for _ in range(rng.randint(3, 12))), '8'])


# 24,500 litres a week in zone H1b are 3,500 × 28 / 43 litres at 55 °C a day. 3 × 7 × 43 × 80 / 28 = 2,580 litres a week fill one tank exactly three times.
NAMED = {
    'thirty-flats': network(),
    'constant-departure': network(gestion='constant'),
    'constant-departure-with-a-return-below-20': network(gestion='constant', T_dep_CH_nom='35', Chute_CH_nom='20'),
    'heating-all-year': network(Nb_moisCH='12'),
    'no-heating-month': network(Nb_moisCH='0'),
    'half-a-month': network(Nb_moisCH='6.5'),
    'no-pipes-outside': network(L_hvc_LOGIX='0'),
    'no-pipes-inside': network(L_vc_LOGIX='0'),
    'pipes-without-water': network(D='0'),
    'tanks-of-120-litres': network(V_LOGIX='120', Nb_LOGIX='12', V_uw_hebdo=['21000']),
    'draw-that-fills-the-tanks-exactly': network(Nb_LOGIX='1', V_uw_hebdo=['2580']),
    'a-little-less': network(Nb_LOGIX='1', V_uw_hebdo=['2579']),
    'no-water': network(V_uw_hebdo=['0']),
    'no-emitters': network(V_uw_hebdo=[]),
    'twenty-four-charges': network(Nb_LOGIX='1', V_uw_hebdo=['20639']),
    'refused-twenty-five-charges': network(Nb_LOGIX='1', V_uw_hebdo=['20640']),
    'drop-larger-than-the-line-allows': network(Chute_CH_nom='45'),
    'only-mild-hours': network(theta_ext=['12', '13', '14', '14.1']),
    'only-the-coldest-hours': network(theta_ext=['-9', '-15', '16']),
    **{f'zone-{z}': network(zone_climatique=z, V_uw_hebdo=['30000', '27000']) for z in ZONES},
    'printed-share-of-the-other-months': network(),
    'refused-no-hour-with-heating': network(theta_ext=['14.1', '20']),
    'refused-no-hours': network(theta_ext=[]),
    'refused-tank-of-100-litres': network(V_LOGIX='100'),
    'refused-no-tanks': network(Nb_LOGIX='0'),
    'refused-negative-losses-of-the-tank': network(UA_LOGIX='-0.1'),
    'refused-negative-water': network(V_uw_hebdo=['100', '-1']),
    'refused-negative-length-inside': network(L_vc_LOGIX='-1'),
    'refused-negative-length-outside': network(L_hvc_LOGIX='-1'),
    'refused-no-loss-inside': network(U_vc_LOGIX='0'),
    'refused-no-loss-outside': network(U_hvc_LOGIX='0', L_hvc_LOGIX='0'),
    'tank-without-losses-and-a-pump-without-power': network(UA_LOGIX='0', Pcirc_ECS_LOGIX='0'),
    'large-tanks-that-a-little-more-water-would-empty': network(V_LOGIX='120', Nb_LOGIX='1', V_uw_hebdo=['3900']),
    'return-above-20-in-every-hour': network(T_dep_CH_nom='70', Chute_CH_nom='5', theta_ext=['-7', '-2', '4']),
    'refused-negative-diameter': network(D='-0.01'),
    'refused-negative-power': network(Pcirc_ECS_LOGIX='-1'),
    'refused-cold-charge': network(T_depLOGIX='29'),
    'charge-of-30-degrees': network(T_depLOGIX='30'),
    'refused-thirteen-months': network(Nb_moisCH='13'),
    'refused-negative-months': network(Nb_moisCH='-1'),
    'refused-departure-below-20': network(T_dep_CH_nom='19'),
    'departure-of-20': network(T_dep_CH_nom='20', Chute_CH_nom='0'),
    'refused-return-below-0': network(gestion='constant', T_dep_CH_nom='30', Chute_CH_nom='30.5'),
    'return-of-0': network(gestion='constant', T_dep_CH_nom='30', Chute_CH_nom='30'),
    'refused-half-a-home': network(Nb_LOGIX='30.5'),
    'heating-warmer-than-the-charge': network(gestion='constant', T_depLOGIX='60', T_dep_CH_nom='75', Chute_CH_nom='10'),
    'refused-heating-much-warmer-than-the-charge': network(gestion='constant', T_depLOGIX='30', T_dep_CH_nom='80', Chute_CH_nom='10', Nb_moisCH='12', D='0.1'),
    'refused-the-same-with-pipes-outside-only': network(gestion='constant', T_depLOGIX='30', T_dep_CH_nom='80', Chute_CH_nom='10', Nb_moisCH='12', D='0.1', L_vc_LOGIX='0'),
    'refused-the-same-with-pipes-inside-only': network(gestion='constant', T_depLOGIX='30', T_dep_CH_nom='80', Chute_CH_nom='10', Nb_moisCH='12', D='0.1', L_hvc_LOGIX='0'),
    'refused-negative-drop': network(Chute_CH_nom='-1'),
    'refused-base-temperature-of-15': network(theta_base_ext='15'),
}
del NAMED['printed-share-of-the-other-months']

AT_THE_LIMIT = {
    'T_depCH: theta_ext < theta_base_ext -> theta_ext <= theta_base_ext': 'The line gives the nominal departure at the base temperature, so both forms agree there.',
    'domain: U_vc_LOGIX > 0 -> U_vc_LOGIX >= 0': 'Refused either way: Eq. 3170 divides by it.',
    'domain: U_hvc_LOGIX > 0 -> U_hvc_LOGIX >= 0': 'Refused either way: Eq. 3171 divides by it.',
    'domain: sum_over(hour, Id_CH) > 0 -> sum_over(hour, Id_CH) >= 0': 'Refused either way: Eqs. 3180 and 3181 divide by it.',
}
