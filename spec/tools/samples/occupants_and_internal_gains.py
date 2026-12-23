from samples import pick

# Rat_loc, is_hab, N_occ_nom, Q_max_occ, w_max_occ, Q_max_proc, w_max_proc. Invented round numbers.
NAMES = ['Rat_loc', 'is_hab', 'N_occ_nom', 'Q_max_occ', 'w_max_occ', 'Q_max_proc', 'w_max_proc']
HOUSE = [['1', 1, '0', '90', '0.05', '6', '0']]
FLATS = [['0.8', 1, '0', '90', '0.05', '6', '0.001'], ['0.2', 0, '0', '90', '0.05', '1', '0']]
OFFICES = [['0.5', 0, '0.1', '90', '0.05', '15', '0'], ['0.3', 0, '0.4', '100', '0.06', '10', '0.002'], ['0.2', 0, '0', '90', '0.05', '0', '0']]
FACTORS = ['t_a_occ', 't_s_occ', 't_a_ch', 't_s_ch', 't_a_w', 't_s_w']


def hour(usage, area, rooms, group=None, dwellings=1, occupied=1, factors=None, **changed):
    """One hour. `factors` holds one line of six numbers per kind of room."""
    lines = factors or [[1] * 6 for _ in rooms]
    given = {'Usage_number': usage, 'A_z': area, 'A_gr': group or area, 'Nb_lgt': dwellings, 'i_occ_zone': occupied,
             **{name: [str(room[i]) for room in rooms] for i, name in enumerate(NAMES)},
             **{name: [str(line[i]) for line in lines] for i, name in enumerate(FACTORS)}, **changed}
    return {name: value if isinstance(value, list) else str(value) for name, value in given.items()}


def draw(rng):
    usage = rng.choice(['1', '1', '2', '2', '3', str(rng.randint(3, 28))])
    dwellings = rng.randint(1, 6)
    low, high = (12, 180) if usage == '1' else (5, 130)
    area = round(dwellings * rng.uniform(low, high)) if usage in '12' else rng.randint(50, 900)
    shares = {'1': [['1']], '2': [['0.9', '0.1'], ['0.75', '0.25'], ['1']]}.get(usage, [['0.6', '0.3', '0.1'], ['0.7', '0.3']])
    shares = rng.choice(shares)
    same = rng.random() < 0.5
    rooms = [[share, int(i == 0), pick(rng, 0.02, 0.6, 2), '90' if same else pick(rng, 60, 120, 0), '0.05' if same else pick(rng, 0.03, 0.08, 3),
              pick(rng, 1, 18), rng.choice(['0', '0.001', '0.003'])] for i, share in enumerate(shares)]
    factors = [[rng.choice([0.5, 1, 1]), pick(rng, 0.1, 1), rng.choice([0.5, 1, 1]), pick(rng, 0.1, 1), rng.choice([0.5, 1, 1]), pick(rng, 0.1, 1)] for _ in rooms]
    return hour(usage, area, rooms, max(1, round(area * rng.choice([1, 0.25, 0.6]))), dwellings, int(rng.random() < 0.85), factors)


# Cases chosen for a reason. The name says which.
NAMED = {
    'house-of-90-m2-awake': hour('1', 90, HOUSE),
    'house-of-90-m2-asleep': hour('1', 90, HOUSE, factors=[['1', '0.7', '1', '0.2', '1', '1']]),
    'house-of-90-m2-nobody-in': hour('1', 90, HOUSE, occupied=0, factors=[['1', '0.1', '1', '0.2', '1', '1']]),
    'house-below-30-m2': hour('1', 25, HOUSE),
    'house-of-exactly-30-m2': hour('1', 30, HOUSE),
    'house-of-exactly-70-m2': hour('1', 70, HOUSE),
    'two-houses-of-90-m2': hour('1', 180, HOUSE, dwellings=2),
    'part-of-a-house': hour('1', 100, HOUSE, group=40),
    'ten-flats-with-a-hall': hour('2', 750, FLATS, dwellings=10),
    'group-of-a-building-with-flats': hour('2', 750, FLATS, group=250, dwellings=10),
    'flats-below-10-m2': hour('2', 100, FLATS, dwellings=10),
    'flats-of-exactly-50-m2': hour('2', 125, FLATS, dwellings=2),
    'offices-with-three-kinds-of-rooms': hour('3', 400, OFFICES, group=100),
    'offices-at-night-with-machines-on': hour('3', 400, OFFICES, occupied=0, factors=[[1, 0, 1, '0.1', 1, 0]] * 3),
    'circulation-in-another-order': hour('2', 750, FLATS[::-1], dwellings=10),
    'refused-shares-that-leave-a-gap': hour('3', 400, OFFICES[:2]),
    'refused-group-larger-than-the-zone': hour('1', 90, HOUSE, group=100),
    'refused-no-dwelling': hour('1', 90, HOUSE, dwellings=0),
    'refused-no-dwelling-room': hour('1', 90, [['1', 0, '0', '90', '0.05', '6', '0']]),
    'refused-three-kinds-of-rooms-in-flats': hour('2', 400, [['0.5', 1, *FLATS[0][2:]], ['0.3', 0, *FLATS[1][2:]], ['0.2', 0, *FLATS[1][2:]]]),
    'refused-half-occupied': hour('3', 400, OFFICES, occupied='0.5'),
    'refused-factor-above-one': hour('1', 90, HOUSE, factors=[[1, '1.5', 1, 1, 1, 1]]),
    'refused-negative-density': hour('3', 400, [['1', 0, '-0.1', '90', '0.05', '6', '0']]),
    'group-without-floor': hour('1', 90, HOUSE, group='0'),
    'kind-of-room-without-area': hour('3', 400, [['1', *OFFICES[0][1:]], ['0', *OFFICES[1][1:]]]),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'N_max_house: A_lgt_house < A_house_1 -> A_lgt_house <= A_house_1': 'Both formulas give the same number of people here.',
    'N_max_house: A_lgt_house <= A_house_2 -> A_lgt_house < A_house_2': 'Both formulas give the same number of people here.',
    'N_max_flat: A_lgt_flat < A_flat_1 -> A_lgt_flat <= A_flat_1': 'Both formulas give the same number of people here.',
    'N_max_flat: A_lgt_flat <= A_flat_2 -> A_lgt_flat < A_flat_2': 'Both formulas give the same number of people here.',
    'N_adeq: N_max < 1.75 -> N_max <= 1.75': 'Both formulas give 1.75 here.',
    'domain: A_z > 0 * A_z -> A_z >= 0 * A_z': 'Refused either way: the group is divided by the zone.',
    'domain: Nb_lgt > 0 -> Nb_lgt >= 0': 'Refused either way: the area is divided by it.',
    'domain: abs(sum_over(local, Rat_loc) - 1) <= 1 / 900 -> abs(sum_over(local, Rat_loc) - 1) < 1 / 900': 'No sum of decimal shares differs from 1 by exactly 1/900.',
}
