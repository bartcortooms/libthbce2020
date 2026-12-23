from samples import pick


NONE = (0, 0, 'no')


def park(*areas, week=(NONE,), weekend=None, **changed):
    """One hour of an indoor car park under offices, on a Tuesday from 9 to 10. The ranges are those with detection."""
    weekend = weekend or [NONE] * len(week)
    week, weekend = ([(*r, 'yes')[:3] for r in ranges] for ranges in (week, weekend))
    return {
        'Type': 'int', 'Typeusage': '0', 'Npl': '40', 'par_defaut': 'no', 'Pecins_saisi': '1800', 'Ex': '0', 'NbjO': '1', 'jsem': '2', 'h_jour': '10',
        **changed, 'detection_se': [e for _, _, e in week], 'detection_we': [e for _, _, e in weekend],
        'PlagDse_debut': [str(a) for a, _, _ in week], 'PlagDse_fin': [str(b) for _, b, _ in week],
        'PlagDwe_debut': [str(a) for a, _, _ in weekend], 'PlagDwe_fin': [str(b) for _, b, _ in weekend], 'SREF_z': list(areas or ('2000',))}


def draw(rng):
    def ranges(count):
        return [rng.choice([NONE, (0, 0), (5, 9, 'no')]) if rng.random() < 0.2 else tuple(sorted(rng.sample(range(24), 2))) for _ in range(count)]
    count = rng.choice([0, 1, 1, 2, 3])
    return park(
        *[pick(rng, 50, 4000, 0) for _ in range(rng.choice([1, 1, 2, 3]))], week=ranges(count), weekend=ranges(count), Type=rng.choice(['int', 'ext', 'ext']),
        Typeusage=rng.choice('012'), Npl=pick(rng, 5, 400, 0), par_defaut=rng.choice(['yes', 'no', 'no']), Pecins_saisi=pick(rng, 100, 9000, 0),
        Ex=rng.choice('01'), NbjO='0' if rng.random() < 0.08 else '1', jsem=str(rng.randint(1, 7)), h_jour=str(rng.randint(1, 24)))


SHOPS, HOMES = {'Typeusage': '1'}, {'Typeusage': '2'}
OUT = {'Type': 'ext'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'offices-from-9-to-10': park(),
    'offices-from-8-to-9': park(h_jour='9'),
    'offices-from-18-to-19': park(h_jour='19'),
    'offices-from-19-to-20': park(h_jour='20'),
    'offices-on-friday': park(jsem='5'),
    'offices-on-saturday': park(jsem='6'),
    'offices-on-saturday-after-midnight': park(jsem='6', h_jour='1'),
    'offices-on-saturday-before-midnight': park(jsem='6', h_jour='24'),
    'shops-from-6-to-7': park(**SHOPS, h_jour='7'),
    'shops-from-7-to-8': park(**SHOPS, h_jour='8'),
    'shops-from-21-to-22': park(**SHOPS, h_jour='22'),
    'shops-from-22-to-23': park(**SHOPS, h_jour='23'),
    'shops-on-saturday': park(**SHOPS, jsem='6'),
    'shops-on-saturday-from-7-to-8': park(**SHOPS, jsem='6', h_jour='8'),
    'shops-on-saturday-from-21-to-22': park(**SHOPS, jsem='6', h_jour='22'),
    'shops-on-sunday': park(**SHOPS, jsem='7'),
    'homes-after-midnight': park(**HOMES, h_jour='1'),
    'homes-from-22-to-23': park(**HOMES, h_jour='23'),
    'homes-before-midnight': park(**HOMES, h_jour='24'),
    'homes-on-sunday-before-midnight': park(**HOMES, jsem='7', h_jour='24'),
    'closed-with-the-light-on': park(jsem='7', Ex='1'),
    'closed-outdoors-with-the-light-on-at-noon': park(**OUT, jsem='7', Ex='1', h_jour='12'),
    'closed-day': park(**HOMES, NbjO='0', week=[(8, 18)]),
    'closed-day-with-the-light-on': park(**HOMES, NbjO='0', Ex='1', week=[(8, 18)]),
    'outdoors-in-the-morning': park(**HOMES, **OUT, h_jour='8'),
    'outdoors-by-day': park(**HOMES, **OUT, h_jour='13'),
    'outdoors-in-the-evening': park(**HOMES, **OUT, h_jour='21'),
    'default-power-indoors': park(par_defaut='yes'),
    'default-power-outdoors': park(**HOMES, **OUT, par_defaut='yes', h_jour='19'),
    'default-power-ignores-the-given-one': park(par_defaut='yes', Pecins_saisi='0'),
    'detection-starts': park(**HOMES, week=[(20, 23)], h_jour='21'),
    'detection-has-not-started': park(**HOMES, week=[(20, 23)], h_jour='20'),
    'no-detection-before-midnight': park(**HOMES, week=[(20, 23)], h_jour='24'),
    'detection-in-its-last-hour': park(**HOMES, week=[(9, 12)], h_jour='12'),
    'detection-has-ended': park(**HOMES, week=[(9, 12)], h_jour='13'),
    'detection-for-one-hour': park(**HOMES, week=[(9, 10)]),
    'range-without-an-hour': park(**HOMES, week=[(9, 9)]),
    'midnight-to-midnight-is-no-range': park(**HOMES, week=[(0, 0)], h_jour='1'),
    'detection-from-midnight-to-one': park(**HOMES, week=[(0, 1)], h_jour='1'),
    'no-detection-after-midnight': park(**HOMES, h_jour='1'),
    'detection-from-22-to-1-in-its-last-hour': park(**HOMES, week=[(22, 23), (0, 1)], h_jour='1'),
    'detection-from-22-to-1-has-ended': park(**HOMES, week=[(22, 23), (0, 1)], h_jour='2'),
    'range-that-does-not-exist': park(**HOMES, week=[(8, 12, 'no')]),
    'range-that-does-not-exist-on-saturday': park(**HOMES, week=[(8, 12)], weekend=[(8, 12, 'no')], jsem='6'),
    'detection-in-the-third-range': park(**HOMES, week=[(0, 5), (6, 7), (9, 10)]),
    'detection-in-two-ranges-at-once': park(**HOMES, week=[(8, 12), (9, 10)]),
    'detection-only-in-the-week': park(**HOMES, week=[(8, 12)], jsem='6'),
    'detection-only-at-weekends': park(**HOMES, week=[NONE], weekend=[(8, 12)], jsem='6'),
    'detection-on-friday': park(**HOMES, week=[(8, 12)], jsem='5'),
    'detection-while-closed': park(week=[(0, 23)], h_jour='23', Ex='1'),
    'detection-outdoors': park(**HOMES, **OUT, week=[(18, 23)], h_jour='22'),
    'no-ranges': park(week=()),
    'offices-and-flats-share': park('1500', '500'),
    'smallest-light': park(Pecins_saisi='1', Npl='1'),
    'refused-other-kind': park(Typeusage='3'),
    'refused-no-spaces': park(Npl='0.5'),
    'refused-no-power': park(Pecins_saisi='0.9'),
    'refused-half-on': park(Ex='0.5'),
    'refused-half-open': park(NbjO='0.5'),
    'refused-day-0': park(jsem='0'),
    'refused-day-8': park(jsem='8'),
    'refused-half-a-day': park(jsem='2.5'),
    'refused-midnight-as-0': park(h_jour='0'),
    'refused-hour-25': park(h_jour='25'),
    'refused-half-an-hour': park(h_jour='9.5'),
    'refused-four-ranges': park(week=[(0, 1), (3, 4), (6, 7), (9, 10)]),
    'refused-range-past-midnight': park(week=[(22, 5)]),
    'refused-weekend-range-past-midnight': park(weekend=[(22, 5)]),
    'refused-range-until-24': park(week=[(20, 24)]),
    'refused-weekend-range-until-24': park(weekend=[(20, 24)]),
    'refused-range-before-midnight': park(week=[(-1, 5)]),
    'refused-weekend-range-before-midnight': park(weekend=[(-1, 5)]),
    'refused-half-hours': park(week=[('8.5', 12)]),
    'refused-half-hours-at-the-end': park(week=[(8, '12.5')]),
    'refused-weekend-half-hours': park(weekend=[('8.5', 12)]),
    'refused-weekend-half-hours-at-the-end': park(weekend=[(8, '12.5')]),
    'refused-zone-without-floor': park('1000', '0'),
    'refused-no-zone': {**park(), 'SREF_z': []},
}
