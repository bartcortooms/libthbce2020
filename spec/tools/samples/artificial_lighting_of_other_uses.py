LIGHT = [f'Flt{k}_{t}' for t in (0, 1, 2) for k in (1, 2, 3)]


def group(rooms, light=None, area='500', roof='no', on='1'):
    """rooms: (share, share with daylight, W/m2, W/m2 of the control, C1, lux, control, divided, hall)"""
    share, day, power, aux, c1, need, grad, split, hall = ([str(x) for x in column] for column in zip(*rooms, strict=True)) if rooms else ([],) * 9

    def reached(which):
        return str(round(sum(float(area) * float(s) * float(d) for s, d, h in zip(share, day, hall, strict=True) if h == which), 9))

    return {'A_gr': area, 'I_ecl': on, **dict.fromkeys(LIGHT, '0'), **(light or {}), 'baies_type_1': roof, 'Ratio_local': share, 'Ratio_ecl_nat': day, 'P_ecl_tot': power, 'P_ecl_aux': aux,
            'C1': c1, 'E_iref': need, 'Grad_ecl': grad, 'Fr_Grad_ecl': split, 'grand_volume': hall, 'A_eclnat_gv': reached('yes'), 'A_eclnat2': reached('no')}


def draw(rng):
    roof, rooms = rng.choice(['yes', 'no']), []
    for _ in range(rng.randint(1, 3)):
        hall = rng.choice(['yes', 'no'])
        rooms.append((rng.choice(['0.1', '0.2', '0.3']), '1' if hall == 'yes' and roof == 'yes' else rng.choice(['0', '0.15', '0.4', '0.6', '0.85', '1']), rng.choice(['2', '6', '10', '14']), rng.choice(['0', '0.3', '1']),
                      rng.choice(['0.5', '0.7', '0.9', '1']), rng.choice(['50', '70', '100', '200', '300', '500', '700', '900']), rng.choice('012334'), rng.choice('122'), hall))
    lux, area = rng.choice([0, 60, 150, 400, 900, 5000]), rng.randint(50, 2000)
    return group(rooms, {name: str(round(rng.uniform(0, lux * area * 0.5))) for name in LIGHT if roof == 'yes' or not name.endswith('_1')}, str(area), roof, rng.choice(['0', '1', '1', '1', '0.5']))


def lit(lux, need='300', grad='1', split='1', day='1', aux='0.5', power='8'):
    """An ordinary room with this daylight. K2vn is 255.2/423, so 42.3 lm of diffuse light on 25.52 m2 give 1 lux."""
    return group([('1', day, power, aux, '0.9', need, grad, split, 'no')], {'Flt2_2': f'{42.3 * lux * float(day):.6f}'.rstrip('0').rstrip('.')}, '25.52')


CLASS, HALL = ('0.6', '1', '8', '0.3', '0.9', '300', '2', '1', 'no'), ('0.4', '1', '9', '0.2', '1', '300', '3', '1', 'yes')
DAY = {'Flt1_2': '20000', 'Flt2_2': '50000', 'Flt3_2': '9000'}
OTHER, ROOF = {'Flt1_0': '15000', 'Flt2_0': '40000', 'Flt3_0': '8000'}, {'Flt1_1': '25000', 'Flt2_1': '60000', 'Flt3_1': '1000'}
CURVES = {'0': (50, 5000), '1': (50, 100, 400, 700, 1500, 2800, 3500), '2': (50, 100, 200, 299, 301, 450, 599, 601), '3': (50, 299, 301), '4': (50, 100, 200, 299, 301)}
NEEDS = {50: (40, 60, 90, 110), 70: (60, 80, 130, 150), 100: (90, 110, 190, 210), 700: (90, 650, 750), 900: (650, 800, 950)}


def wrong(name, value):
    return {**group([CLASS], DAY), name: value}


NAMED = {
    'classrooms-by-day': group([CLASS], DAY), 'classrooms-by-night': group([CLASS]), 'classrooms-while-nobody-is-there': group([CLASS], DAY, on='0'),
    'hall-with-other-windows': group([HALL], OTHER), 'hall-with-roof-windows': group([HALL], ROOF, roof='yes'), 'hall-with-both': group([HALL], {**OTHER, **ROOF}, roof='yes'),
    'hall-and-classrooms': group([HALL, CLASS], {**OTHER, **DAY}), 'hall-with-roof-windows-and-classrooms': group([HALL, CLASS], {**OTHER, **ROOF, **DAY}, roof='yes'),
    **{f'only-light-{name[3]}-of-type-{name[5]}': group([CLASS, HALL], {name: '60000'}, roof='yes' if name.endswith('_1') else 'no') for name in LIGHT},
    **{f'control-{grad}-at-{lux}-lux': lit(lux, grad=grad) for grad, values in CURVES.items() for lux in values},
    **{f'control-{grad}-for-{need}-lux-at-{lux}-lux': lit(lux, str(need), grad) for grad in '234' for need, values in NEEDS.items() for lux in values},
    **{f'control-{grad}-exactly-at-{lux}-lux': lit(lux, grad=grad) for grad, lux in (('2', 100), ('2', 300), ('2', 600), ('3', 300), ('4', 300))},
    **{f'daylight-on-{int(float(day) * 100)}-percent-split-{split}': lit(500, split=split, day=day) for day in ('0.15', '0.2', '0.4', '0.6', '0.7', '0.85') for split in '12'},
    **{f'hall-with-daylight-on-{day[2:]}-tenths-split-{split}': group([('0.5', day, '9', '0.2', '1', '300', '2', split, 'yes')], OTHER) for day in ('0.1', '0.5', '0.9') for split in '12'},
    'hall-with-roof-windows-and-an-entered-division': group([('0.5', '1', '9', '0.2', '1', '300', '2', '2', 'yes')], ROOF, roof='yes'),
    **{f'divided-control-{grad}-in-a-small-room-at-{lux}-lux': group([('0.25', '0.6', '8', '0.1', '0.9', '300', grad, '2', 'no'), HALL], {'Flt2_2': f'{42.3 * lux * 0.15:.6f}', **OTHER}, '25.52')
       for grad, values in (('0', (450,)), ('1', (450,)), ('2', (90, 200, 450, 650)), ('3', (90, 290, 310)), ('4', (90, 200, 310))) for lux in values},
    'dimmer-exactly-at-the-50-lux-needed': group([('1', '1', '8', '0.5', '0.9', '50', '2', '1', 'no')], {'Flt2_2': '3172.5'}, '38.28'), 'room-of-no-size': group([CLASS, ('0', '1', '8', '0.3', '0.9', '300', '2', '1', 'no')], DAY), 'lamps-that-are-never-on': group([('0.6', '1', '8', '0.3', '0', '300', '1', '1', 'no')], DAY),
    'control-of-homes-with-a-dark-part': lit(500, split='0', day='0.6', grad='2'),
    'room-without-daylight-beside-one-with': group([CLASS, ('0.2', '0', '6', '0', '0.7', '200', '2', '2', 'no')], DAY),
    'control-that-uses-more-than-the-lamps': lit(3000, aux='2'), 'room-without-lamps': lit(200, power='0', aux='0'), 'most-light-needed': lit(3000, '2800', '4'),
    'refused-no-floor': group([CLASS], DAY, area='0'), 'refused-no-rooms': group([], DAY), 'half-an-hour-by-day': group([CLASS], DAY, on='0.5'), 'half-an-hour-by-night': group([('1', '1', '8', '0', '0.9', '300', '1', '1', 'no')], on='0.5'), 'refused-less-than-no-hour': group([CLASS], DAY, on='-0.1'), 'refused-more-than-an-hour': group([CLASS], DAY, on='1.1'),
    **{f'refused-negative-light-{name[3]}-of-type-{name[5]}': wrong(name, '-1') for name in LIGHT},
    'refused-negative-share': wrong('Ratio_local', ['-0.1']), 'refused-share-above-one': wrong('Ratio_local', ['1.1']),
    'refused-negative-daylight': wrong('Ratio_ecl_nat', ['-0.1']), 'refused-daylight-above-one': wrong('Ratio_ecl_nat', ['1.1']),
    'refused-negative-power': wrong('P_ecl_tot', ['-1']), 'refused-negative-control': wrong('P_ecl_aux', ['-1']),
    'refused-negative-time': wrong('C1', ['-0.1']), 'refused-time-above-one': wrong('C1', ['1.1']),
    'refused-no-light-needed': wrong('E_iref', ['0']), 'refused-too-much-light-needed': wrong('E_iref', ['2801']),
    'refused-negative-area-of-halls': wrong('A_eclnat_gv', '-1'), 'refused-negative-area-of-rooms': wrong('A_eclnat2', '-1'),
}

MEET = 'The two pieces of the curve meet here.'
# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'facteur_pae: Ratio_ecl_nat > 0.7 -> Ratio_ecl_nat >= 0.7': 'Both lines give 0.25 here.',
    'facteur_pae: Ratio_ecl_nat > 0.2 -> Ratio_ecl_nat >= 0.2': 'Both lines give 0 here.',
    'C2_manuel(): e <= Ei_min -> e < Ei_min': MEET, 'C2_manuel(): e <= Ei_G -> e < Ei_G': MEET, 'C2_manuel(): e <= Ei_J -> e < Ei_J': MEET,
    'C2_extinction(): e <= Ei_min -> e < Ei_min': MEET,
    'C2_gradation(): e <= ref -> e < ref': MEET, 'C2_extinction(): ref <= Ei_min -> ref < Ei_min': 'For a need of exactly 100 lux the lamps are on up to 100 lux and off above, by both forms.',
}
