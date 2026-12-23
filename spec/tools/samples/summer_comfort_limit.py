from samples import pick

HOMES = ['1', '2', '19']


def hour(usage='2', end=15, rm='20', setpoint='26', corr='0', mode='Th-D', period='1', **changed):
    """One hour. `end` is its end in legal time, 0 for midnight."""
    given = {
        'Usage_number': usage, 'calculation': mode, 'Hleg': str(end), 'Hleg_deb': str((end - 1) % 24), 'theta_rm': rm,
        'is_confort_adaptatif': period, 'theta_iifr_plus': setpoint, 'dtheta_corr_syst': corr,
    }
    return {**given, **changed}


def draw(rng):
    usage = rng.choice(HOMES) if rng.random() < 0.5 else str(rng.randint(1, 28))
    end = rng.choice([6, 7, 22, 23]) if rng.random() < 0.4 else rng.randint(0, 23)
    rm = pick(rng, 15.8, 21.7) if rng.random() < 0.6 else pick(rng, -5, 30)
    return hour(
        usage, end, rm, rng.choice(['26', '26', '24', '28', '22.5']), pick(rng, 0.1, 3) if rng.random() < 0.5 else '0',
        rng.choice(['Th-D', 'Th-D', 'Th-D', 'Th-B', 'Th-C']), '1' if float(rm) >= 16 else rng.choice(['0', '1']))


# Cases chosen for a reason. The name says which.
NAMED = {
    'flat-in-the-afternoon': hour(),
    'flat-in-the-night': hour(end=3),
    'flat-hour-that-ends-at-6': hour(end=6),
    'flat-hour-from-6-to-7': hour(end=7),
    'flat-hour-that-ends-at-22': hour(end=22),
    'flat-hour-from-22-to-23': hour(end=23),
    'flat-hour-before-midnight-called-0': hour(end=0),
    'flat-hour-before-midnight-called-24': hour(Hleg='24', Hleg_deb='23'),
    'office-in-the-night': hour('3', end=3),
    'hotel-in-the-night': hour('8', end=3),
    'health-establishment-with-beds-in-the-night': hour('19', end=3),
    'health-establishment-night-part-in-the-night': hour('20', end=3),
    'maximum-reached': hour(rm='25'),
    'exactly-at-the-maximum': hour(rm='20', setpoint='25.4'),
    'cool-weather-keeps-the-setpoint': hour(rm='12', period='0'),
    'gap-just-outside-the-period': hour(rm='15.9', period='0'),
    'low-setpoint-outside-the-period': hour('19', rm='8', setpoint='22', period='0'),
    'fans-raise-the-limit': hour(corr='1.2'),
    'fans-at-night': hour(end=3, corr='0.8'),
    'gap-in-th-c': hour(mode='Th-C'),
    'damp-air-lowers-the-limit': hour(corr='-0.4'),
    'refused-half-an-hour': hour(Hleg='6.5', Hleg_deb='5.5'),
    'refused-start-and-end-do-not-fit': hour(Hleg='15', Hleg_deb='15'),
    'refused-indicator-of-one-half': hour(period='0.5'),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: Hleg_deb < one_day -> Hleg_deb <= one_day': 'Refused either way: no end of the hour fits a start of 24.',
}
