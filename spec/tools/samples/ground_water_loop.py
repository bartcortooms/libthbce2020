from samples import pick


def loop(theta, ground, *units, control='outdoor-and-outlet', winter='12', summer='18', flow='0.6', power='40', length='120', inner='0.026', wall='0.003', conductivity='0.4'):
    """Each unit: fresh air in kg/s, heating season, efficiency in warming and in cooling."""
    air, season, warming, cooling = ([str(u[i]) for u in units] for i in range(4))
    return {'theta_ext': str(theta), 'theta_sol': str(ground), 'q_m_air_neuf': air, 'Aut_ch': season, 'epsilon_batt_PH_ch': warming, 'epsilon_batt_PH_fr': cooling,
            'Q_PH_max': str(flow), 'P_PH_max': str(power), 'L_puits': str(length), 'd_i': str(inner), 'e_p': str(wall), 'lambda_tube': str(conductivity),
            'type_gest_PH': control, 'theta_ext_arret_PH_hiver': str(winter), 'theta_ext_arret_PH_ete': str(summer)}


HOME = ('0.06', 1, '0.65', '0.65')
SUMMER = ('0.06', 0, '0.7', '0.6')


def draw(rng):
    season = rng.choice([0, 1])
    units = [(rng.choice(['0', pick(rng, 0.02, 0.25, 3), pick(rng, 0.02, 0.25, 3), pick(rng, 0.02, 0.25, 3)]), season if rng.random() < 0.9 else 1 - season, pick(rng, 0.3, 0.9, 2), pick(rng, 0.3, 0.9, 2))
             for _ in range(rng.choice([1, 1, 2, 3]))]
    air = sum(float(u[0]) for u in units)
    # Sometimes little water: then the air carries more heat per kelvin.
    flow = f'{max(0.05, air * 0.93 * rng.choice([rng.uniform(0.4, 1.0), rng.uniform(1, 6), rng.uniform(1, 6)])):.2f}'
    return loop(pick(rng, -8, 14) if season else pick(rng, 12, 36), pick(rng, 5, 18), *units, control=rng.choice(['outdoor', 'outdoor-and-outlet']), winter=pick(rng, 5, 15), summer=pick(rng, 14, 24),
                flow=flow, power=str(rng.randint(10, 150)), length=str(rng.randint(5, 30) * 10), inner=rng.choice(['0.02', '0.026', '0.032', '0.04']), wall=rng.choice(['0.002', '0.003', '0']), conductivity=rng.choice(['0.4', '0.35', '0.5']))


# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-day': loop(-3, 11, HOME),
    'hot-afternoon': loop(32, 14, SUMMER),
    'mild-winter-day': loop(12, 13, HOME),
    'mild-winter-day-below-the-limit': loop('11.5', 13, HOME),
    'cool-summer-day': loop(18, 14, SUMMER),
    'summer-day-between-the-two-limits': loop(15, 13, SUMMER),
    'ground-colder-than-the-winter-air': loop(10, 8, HOME),
    'ground-colder-than-the-winter-air-without-a-look-at-the-water': loop(10, 8, HOME, control='outdoor'),
    'ground-warmer-than-the-summer-air': loop(19, 21, SUMMER),
    'ground-warmer-than-the-summer-air-without-a-look-at-the-water': loop(19, 21, SUMMER, control='outdoor'),
    'air-as-warm-as-the-ground': loop(20, 20, SUMMER),
    'two-units': loop(32, 14, SUMMER, ('0.12', 0, '0.8', '0.5')),
    'units-in-two-seasons': loop(5, 11, HOME, ('0.12', 0, '0.8', '0.5')),
    'more-air-than-water': loop(32, 14, ('0.25', 0, '0.7', '0.6'), flow='0.2'),
    'coils-that-ask-more-than-the-water-can-give': loop(32, 14, ('0.25', 0, '0.7', '0.6'), flow='0.05'),
    'coils-that-ask-more-than-the-water-can-give-in-winter': loop(-5, 11, HOME, ('0.2', 1, '0.8', '0.5'), flow='0.08'),
    'no-air': loop(32, 14, ('0', 0, '0.7', '0.6')),
    'no-air-in-two-units': loop(32, 14, ('0', 0, '0.7', '0.6'), ('0', 0, '0.7', '0.6')),
    'one-unit-without-air': loop(32, 14, ('0', 0, '0.7', '0.6'), SUMMER),
    'coil-that-does-nothing': loop(32, 14, ('0.06', 0, '0', '0')),
    'pipe-without-a-wall': loop(32, 14, SUMMER, wall=0),
    'pump-without-power': loop(32, 14, SUMMER, power=0),
    'water-too-little-for-the-air': loop(32, 14, ('0.25', 0, '0.7', '0.9'), flow='0.2'),
    'refused-negative-air': loop(32, 14, ('-0.06', 0, '0.7', '0.6')),
    'refused-season': loop(32, 14, ('0.06', 2, '0.7', '0.6')),
    'refused-efficiency-in-warming': loop(32, 14, ('0.06', 0, '1.1', '0.6')),
    'refused-efficiency-in-cooling': loop(32, 14, ('0.06', 0, '0.7', '1.1')),
    'refused-negative-efficiency-in-warming': loop(32, 14, ('0.06', 0, '-0.1', '0.6')),
    'refused-negative-efficiency-in-cooling': loop(32, 14, ('0.06', 0, '0.7', '-0.1')),
    'refused-no-flow': loop(32, 14, SUMMER, flow=0),
    'no-pipe-in-the-ground': loop(32, 14, SUMMER, length=0, control='outdoor'),
    'refused-no-pipe-and-no-air': loop(32, 14, ('0', 0, '0.7', '0.6'), length=0),
    'refused-negative-length': loop(32, 14, SUMMER, length=-1),
    'refused-no-diameter': loop(32, 14, SUMMER, inner=0),
    'refused-no-conductivity': loop(32, 14, SUMMER, conductivity=0),
    'refused-negative-wall': loop(32, 14, SUMMER, wall='-0.001'),
    'refused-negative-power': loop(32, 14, SUMMER, power=-1),
}
