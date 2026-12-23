from samples import pick

LISTS = ['Rouv_b', 'Aouvmax_b', 'Rprot', 'Typo_PM', 'alpha_b', 'beta_b']


def windows(*rows):
    """One row for each window, in the order of LISTS."""
    return {name: [row[i] for row in rows] for i, name in enumerate(LISTS)}


# A house on a summer evening, open to the south and the north, with the shutters up.
BASE = {
    'Usage_number': '1', 'flats_crossed': 'no', 'tall': 'no', 'dz_ouv': '5',
    **windows(('0.5', '2', '0', '1', '0', '90'), ('0.5', '2', '0', '1', '180', '90')),
    'V_ventc': '2', 'theta_ext': '20', 'q_m_aeration': [], 'theta_i_fin': '27',
}
OFFICE = {**BASE, 'Usage_number': '3'}


def window(rng, facing, opening):
    facade = rng.random() < 0.8
    return (
        opening if rng.random() < 0.5 else rng.choice(['0', '1', pick(rng, 0, 1, 2)]), rng.choice(['1', '2', pick(rng, 0, 4, 1)]),
        rng.choice(['0', '0', '1', pick(rng, 0, 1, 2)]), rng.choice('012345'),
        facing if rng.random() < 0.6 else rng.choice(['0', '45', '90', '180', '270', '315', '330', '-90', '360', str(rng.randint(-180, 360))]),
        '90' if facade and rng.random() < 0.8 else (str(rng.randint(60, 90)) if facade else rng.choice(['0', '30', '45', '59'])),
    )


def draw(rng):
    facing, opening = str(rng.choice([0, 30, 90, 200, 320])), rng.choice(['0', '0.35', '1', '1'])
    rows = [window(rng, facing, opening) for _ in range(rng.choice([0, 1, 2, 3, 3, 4, 5]))]
    if rng.random() < 0.2:
        # Two sides opposite each other, open equally wide.
        turn = rng.choice([0, 20, -30])
        rows = [('0.4', '3', '0', '2', str(turn), '90'), ('1', '1.2', '0', '4', str(180 + turn), '75')]
    tall = rng.choice(['no', 'no', 'houses', 'tall-rooms'])
    outside = rng.choice(['19', '26', pick(rng, 8, 34, 1)])
    return {
        'Usage_number': '1' if tall == 'houses' else rng.choice(['1', '1', '2', '2', '3', str(rng.randint(3, 28))]), 'flats_crossed': rng.choice(['no', 'yes']),
        'tall': tall, 'dz_ouv': rng.choice(['4', '15', pick(rng, 2, 18, 1), pick(rng, 4, 15, 1)]), **windows(*rows),
        'V_ventc': rng.choice(['0', '3', pick(rng, 0, 3, 1), pick(rng, 0, 12, 1)]), 'theta_ext': outside,
        'q_m_aeration': [pick(rng, 0, 0.3, 3) for _ in range(rng.choice([0, 0, 0, 1, 2]))],
        'theta_i_fin': rng.choice([outside, '26', pick(rng, 18, 32, 1), pick(rng, 18, 32, 1)]),
    }


SOUTH = ('1', '2', '0', '5', '0', '90')
NAMED = {
    'house-open-on-two-opposite-sides': BASE,
    'the-same-without-wind': {**BASE, 'V_ventc': '0'},
    'the-same-in-a-storm': {**BASE, 'V_ventc': '12'},
    'the-same-as-an-office': OFFICE,
    'office-in-a-storm': {**OFFICE, 'V_ventc': '12'},
    'flat-that-air-crosses': {**BASE, 'Usage_number': '2', 'flats_crossed': 'yes'},
    'flat-that-it-does-not-cross': {**BASE, 'Usage_number': '2'},
    'house-open-on-one-side': {**BASE, **windows(SOUTH), 'V_ventc': '6'},
    'two-sides-that-face-nearly-the-same-way': {**BASE, **windows(('1', '1', '0', '5', '20', '90'), ('1', '1', '0', '5', '70', '90'))},
    'four-sides': {**BASE, **windows(SOUTH, ('1', '2', '0', '5', '90', '90'), ('1', '1', '0', '5', '180', '90'), ('1', '3', '0', '5', '270', '90'))},
    'window-between-south-east-and-south': {**BASE, **windows(('1', '2', '0', '5', '330', '90'), ('1', '2', '0', '5', '150', '90'))},
    'east-as-a-negative-angle': {**BASE, **windows(('1', '2', '0', '5', '-90', '90'), ('1', '2', '0', '5', '90', '90'))},
    'due-south-as-360': {**BASE, **windows(('1', '2', '0', '5', '360', '90'), ('1', '2', '0', '5', '180', '90'))},
    'facade-and-roof-window': {**BASE, **windows(SOUTH, ('1', '1', '0', '5', '0', '30'))},
    'slope-of-sixty-degrees-is-a-facade': {**BASE, **windows(SOUTH, ('1', '2', '0', '5', '180', '60'))},
    'roof-windows-only': {**BASE, **windows(('1', '1', '0', '5', '0', '30'), ('1', '1', '0', '5', '180', '30'))},
    'closed-insulating-shutter': {**BASE, **windows(('1', '2', '1', '0', '0', '90'), ('0.5', '2', '0', '1', '180', '90'))},
    'shutter-half-closed-leaves-enough': {**OFFICE, **windows(('0.3', '2', '0.5', '1', '0', '90'))},
    'shutter-leaves-less-than-asked': {**OFFICE, **windows(('0.9', '2', '0.8', '3', '0', '90'))},
    'tall-house': {**BASE, 'tall': 'houses', 'dz_ouv': '5.4', 'V_ventc': '0'},
    'tall-rooms-above-fifteen-metres': {**OFFICE, 'tall': 'tall-rooms', 'dz_ouv': '17', 'V_ventc': '0'},
    'exactly-four-metres-is-not-tall': {**BASE, 'tall': 'houses', 'dz_ouv': '4', 'V_ventc': '0'},
    'airing-counts-more': {**OFFICE, 'q_m_aeration': ['0.1', '0.15']},
    'airing-counts-less': {**BASE, 'q_m_aeration': ['0.01']},
    'everything-shut': {**BASE, **windows(('0', '2', '0', '1', '0', '90'))},
    'no-window-that-can-open': {**BASE, **windows()},
    # Two windows 45° apart, the first exactly on the limit between two groups. They then share a group in one way of grouping, and Sors is 0.
    **{f'windows-facing-{turn}-and-{turn + 45}': {**BASE, **windows(('1', '2', '0', '5', str(turn), '90'), ('1', '1', '0', '5', str(turn + 45), '90'))}
       for turn in (-180, -45, 0, 45, 90, 135, 180, 225, 270, 315)},
    'opening-without-area': {**BASE, 'Aouvmax_b': ['0', '2']},
    'no-difference-in-height': {**BASE, 'dz_ouv': '0'},
    'airing-without-flow': {**BASE, 'q_m_aeration': ['0']},
    'refused-outdoor-air-at-absolute-zero': {**BASE, 'theta_ext': '-273'},
    'refused-room-at-absolute-zero': {**BASE, 'theta_i_fin': '-273'},
    'refused-opening-above-one': {**BASE, 'Rouv_b': ['1.1', '0.5']},
    'refused-negative-wind': {**BASE, 'V_ventc': '-1'},
    'refused-slope-above-ninety': {**BASE, 'beta_b': ['100', '90']},
    'refused-tall-house-that-is-an-office': {**OFFICE, 'tall': 'houses'},
    'refused-lists-of-different-length': {**BASE, 'Rprot': ['0']},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: theta_ext > -T_0 -> theta_ext >= -T_0': 'Refused either way: the density divides by the temperature in kelvins.',
}
