from samples import pick

SIDES = {'south': [(0, 45), (315, 360)], 'west': [(46, 134)], 'north': [(135, 225)], 'east': [(226, 314)]}
LISTS = ('H_ges_b', 'F_s1_b', 'F_s2_b', 'F_s3_b', 'F_tvc_b', 'Flt1_b', 'Flt2_b', 'Flt3_b', 'type_baie_l', 'A_b', 'alpha_b', 'beta_b')


def draw(rng):
    size = rng.choice([0, 1, 1, 2, 3, 4, 5, 6])
    # Often one type, one side or one slope for the whole group, because some properties concern such groups only.
    types = [rng.choice('012')] * size if rng.random() < 0.3 else [rng.choice('012') for _ in range(size)]
    side = rng.choice(list(SIDES)) if rng.random() < 0.2 else None
    slopes = rng.choice([['90'], ['90'], ['0'], ['0', '20', '45', '59'], ['60', '75', '90'], ['0', '30', '59', '60', '90', '90', '90']])

    def each(low, high, digits):
        return [pick(rng, low, high, digits) for _ in range(size)]

    def bearing():
        if rng.random() < 0.2 and not side:
            return rng.choice(['0', '45', '90', '135', '180', '225', '270', '315', '360'])
        return pick(rng, *rng.choice(SIDES[side] if side else [(0, 360)]), 0)
    return {
        'H_ges_b': each(-2, 15, 1), 'F_s1_b': each(0, 900, 0), 'F_s2_b': each(0, 200, 0), 'F_s3_b': each(0, 100, 0), 'F_tvc_b': each(-90, 10, 1),
        'Flt1_b': each(0, 60000, 0), 'Flt2_b': each(0, 20000, 0), 'Flt3_b': each(0, 6000, 0), 'type_baie_l': types,
        'A_b': ['0' if rng.random() < 0.05 else pick(rng, 0.2, 8, 1) for _ in range(size)],
        'alpha_b': [bearing() for _ in range(size)], 'beta_b': [rng.choice(slopes) for _ in range(size)],
    }


# A house: two windows to the south, one to the north, west and east, and a roof window that faces south at 45°.
ORDINARY = {
    'H_ges_b': ['7.8', '2.6', '1.8', '2.4', '2.7', '1.5'], 'F_s1_b': ['840', '280', '30', '45', '60', '310'],
    'F_s2_b': ['120', '40', '5', '6', '9', '45'], 'F_s3_b': ['0', '0', '0', '12', '0', '0'], 'F_tvc_b': ['0', '0', '0', '0', '0', '-14.5'],
    'Flt1_b': ['52000', '17000', '0', '0', '2500', '21000'], 'Flt2_b': ['9000', '3000', '1800', '2400', '2600', '2900'],
    'Flt3_b': ['5000', '1600', '700', '900', '1000', '300'], 'type_baie_l': ['2'] * 6, 'A_b': ['6', '2', '1.5', '2', '2', '1.5'],
    'alpha_b': ['0', '20', '180', '90', '270', '0'], 'beta_b': ['90', '90', '90', '90', '90', '45'],
}
# A sports hall with windows in two facades and rooflights spread evenly, and the window of its office.
HALL = {
    'H_ges_b': ['16', '30', '10', '2'], 'F_s1_b': ['900', '3000', '800', '150'], 'F_s2_b': ['80', '300', '75', '20'], 'F_s3_b': ['0'] * 4,
    'F_tvc_b': ['0', '-150', '0', '0'], 'Flt1_b': ['40000', '160000', '45000', '7000'], 'Flt2_b': ['10000', '50000', '12000', '2000'],
    'Flt3_b': ['4000', '0', '3000', '900'], 'type_baie_l': ['0', '1', '0', '2'], 'A_b': ['10', '15', '5', '2'],
    'alpha_b': ['180', '0', '270', '90'], 'beta_b': ['90', '0', '90', '90'],
}


def some(base, *which):
    return {k: [v[i] for i in which] for k, v in base.items()}


def first(name, value, base=ORDINARY):
    return {**base, name: [value, *base[name][1:]]}


def around(slopes, directions):
    """Windows of 1, 2, 4, 8 ... m², so that every area shows which windows are in it."""
    size = len(directions)
    return {**{k: ['0'] * size for k in LISTS}, 'type_baie_l': ['2'] * size, 'A_b': [str(2 ** i) for i in range(size)],
            'alpha_b': directions, 'beta_b': slopes}


# Cases chosen for a reason. The name says which.
NAMED = {
    'house-with-a-roof-window': ORDINARY,
    'hall-with-every-type-of-window': HALL,
    'light-of-type-0-only': some(HALL, 0, 2),
    'light-of-type-1-only': some(HALL, 1),
    'light-of-type-2-only': some(HALL, 3),
    'every-limit-between-directions': around(['90'] * 10, ['0', '45', '46', '134', '135', '225', '226', '314', '315', '360']),
    'thirty-degrees-east-of-south': around(['90'] * 2, ['330', '100']),
    'every-limit-between-slopes': around(['0', '1', '59', '60', '89', '90'], ['0', '90', '180', '270', '0', '90']),
    'roof-windows-only': some(ORDINARY, 5),
    'flat-windows-only': some(HALL, 1, 1),
    'small-south-window-under-a-large-roof-window': {**some(ORDINARY, 0, 5), 'A_b': ['1', '20'], 'beta_b': ['90', '30']},
    'vertical-windows-only': some(ORDINARY, 0, 1, 2, 3, 4),
    'no-windows': {k: [] for k in LISTS},
    'window-without-area': first('A_b', '0'),
    'only-a-window-without-area': {**some(ORDINARY, 0), 'A_b': ['0']},
    'sunspace-that-gives-heat': first('H_ges_b', '-9.5'),
    'refused-negative-area': first('A_b', '-1'),
    'refused-window-facing-down': first('beta_b', '100'),
    'refused-negative-direction': first('alpha_b', '-30'),
    'refused-direction-above-360': first('alpha_b', '361'),
    'refused-fourth-type': first('type_baie_l', '3'),
    'refused-negative-sunlight': first('F_s1_b', '-5'),
    'refused-negative-light': first('Flt2_b', '-5'),
    'slope-of-60-on-every-side': around(['60'] * 4, ['0', '90', '180', '270']),
}
