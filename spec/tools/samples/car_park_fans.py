from samples import pick

HOMES, SHOPS = {'1', '2', '8', '9', '10', '11'}, {'13', '15', '16', '17', '20', '21', '22', '28'}


def park(*areas, **changed):
    """One hour of a closed car park under offices, with fans whose flows are known."""
    return {
        'Usage_number': '3', 'Type': 'int', 'Vent': 'yes', 'IsParamVentilationDefaut': '0', 'Dvent1_saisi': '30000', 'Dvent2_saisi': '60000',
        'Pvent1_saisi': '900', 'Pvent2_saisi': '4000', 'Pvent600_saisi': '55', 'Reg': '1', 'Net': '2', 'Npl': '80', 'NbjO': '1', 'h_jour': '10',
        **changed, 'SREF_z': list(areas or ('2000',))}


def draw(rng):
    flow, power = rng.randint(2, 60) * 500, rng.randint(5, 200) * 10
    return park(
        *[pick(rng, 50, 4000, 0) for _ in range(rng.choice([1, 1, 2, 3]))], Usage_number=rng.choice(['2', '3', '17', *map(str, range(1, 29))]),
        Type='ext' if rng.random() < 0.05 else 'int', Vent='no' if rng.random() < 0.05 else 'yes', IsParamVentilationDefaut=rng.choice(['0', '0', '1']),
        Dvent1_saisi=str(flow), Dvent2_saisi=str(flow * rng.choice([1, 2, 3])), Pvent1_saisi=str(power), Pvent2_saisi=str(power * rng.choice([1, 3, 6])),
        Pvent600_saisi=pick(rng, 10, 90, 0), Reg=rng.choice(['0', '1', '1']), Net=str(rng.randint(1, 5)), Npl=rng.choice([pick(rng, 5, 400, 0), pick(rng, 5, 400)]),
        NbjO='0' if rng.random() < 0.08 else '1', h_jour=str(rng.randint(8, 22) if rng.random() < 0.8 else rng.randint(1, 24)))


FLATS = {'Usage_number': '2'}
MALL = {'Usage_number': '17'}
DEFAULT = {'IsParamVentilationDefaut': '1'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'offices-in-the-morning': park(),
    'offices-with-default-fans': park(**DEFAULT),
    'offices-at-the-first-speed': park(Dvent1_saisi='90000', Dvent2_saisi='120000'),
    'offices-at-13-h': park(h_jour='13'),
    'offices-at-night': park(h_jour='24'),
    'offices-after-midnight': park(h_jour='1'),
    'shops-need-more-than-the-second-speed': park(**MALL, Npl='400', Dvent1_saisi='20000', Dvent2_saisi='30000'),
    'shops-from-7-to-8': park(**MALL, h_jour='8'),
    'homes-from-7-to-8': park(**FLATS, h_jour='8'),
    'offices-from-7-to-8': park(h_jour='8'),
    'homes-from-6-to-7': park(**FLATS, h_jour='7'),
    'homes-with-a-control': park(**FLATS),
    'homes-without-a-control': park(**FLATS, Reg='0', h_jour='3'),
    'homes-with-default-power': park(**FLATS, **DEFAULT),
    'homes-with-a-control-on-a-closed-day': park(**FLATS, NbjO='0'),
    'homes-without-a-control-on-a-closed-day': park(**FLATS, NbjO='0', Reg='0'),
    'offices-on-a-closed-day': park(NbjO='0'),
    'open-car-park': park(Type='ext'),
    'open-car-park-of-homes-without-a-control': park(**FLATS, Type='ext', Reg='0'),
    'no-fans': park(Vent='no'),
    'offices-and-flats-share': park('1500', '500'),
    'one-floor': park(Net='1'),
    'part-of-a-space': park(Npl='33.4'),
    'one-space': park(Npl='1', **DEFAULT),
    # 6 spaces on 1 floor: 6 m by 12 m, so 18 m driven in 0.0018 h, and 0.35 × 6 × 0.308 × 0.0118 / 0.000025 = 305.2896 m³/h.
    'exact-numbers-small-car-park': park(Npl='6', Net='1', Dvent1_saisi='100', Dvent2_saisi='500'),
    'fans-with-one-speed': park(Dvent2_saisi='30000', Pvent2_saisi='900'),
    'smallest-fans': park(Dvent1_saisi='1', Dvent2_saisi='1', Pvent1_saisi='1', Pvent2_saisi='1', Pvent600_saisi='1'),
    'numbers-not-used-may-not-fit': park(**DEFAULT, Dvent1_saisi='0', Pvent1_saisi='9000', Pvent600_saisi='0'),
    'refused-half-a-floor': park(Net='1.5'),
    'refused-no-floor': park(Net='0'),
    'refused-no-spaces': park(Npl='0.9'),
    'refused-midnight-as-0': park(h_jour='0'),
    'refused-hour-25': park(h_jour='25'),
    'refused-half-an-hour': park(h_jour='9.5'),
    'refused-second-speed-below-the-first': park(Dvent2_saisi='29000'),
    'refused-second-power-below-the-first': park(Pvent2_saisi='800'),
    'refused-no-flow': park(Dvent1_saisi='0'),
    'refused-no-power': park(Pvent1_saisi='0'),
    'refused-no-power-in-homes': park(**FLATS, Pvent600_saisi='0.5'),
    'refused-zone-without-floor': park('1000', '0'),
    'refused-no-zone': {**park(), 'SREF_z': []},
    'refused-half-open': park(NbjO='0.5'),
    'refused-half-a-flag': park(IsParamVentilationDefaut='0.5'),
    'refused-half-a-control': park(Reg='0.5'),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'Pvent_autres: Dvent1 > Dreq -> Dvent1 >= Dreq': 'Dreq comes from a square root and decimal constants, so whether it equals a given flow depends on rounding.',
}
