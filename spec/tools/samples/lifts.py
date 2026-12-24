from samples import pick

LIFT = {
    'TechMac': 'gearless', 'Q': '630', 'V': '1', 'H': '12', 'netage': '4', 'Cp_connu': 'yes', 'Cp_saisi': '0.45', 'veille_connue': 'both-steps',
    'Pti_saisi': '180', 'dP1_saisi': '100', 'T1_saisi': '60', 'dP2_saisi': '30', 'T2_saisi': '300',
}
ZONE = {'C': '1', 'Q_autres': '0', 'Usage': '2', 'NB': '40', 'Uk': '1', 'Uk_annuel': '5000'}
FLATS = {}
OFFICES = {'Usage': '3', 'NB': '60', 'Uk': '0.4', 'Uk_annuel': '2500'}


def lift(*zones, **changed):
    """One lift. Each zone is given as what differs from a block of flats with 40 people."""
    rows = [{**ZONE, **row} for row in zones or ({},)]
    return {**LIFT, **changed, **{name: [row[name] for row in rows] for name in ZONE}}


def draw(rng):
    zones = []
    for _ in range(rng.choice([1, 1, 2, 2, 3])):
        year = rng.randint(1000, 6000)
        zones.append({
            'C': rng.choice(['1', '1', '1', '0']), 'Q_autres': rng.choice(['0', '0', '320', '630', '1000']),
            'Usage': rng.choice(['2', '2', '3', *map(str, range(2, 29))]), 'NB': pick(rng, 5, 90), 'Uk': pick(rng, 0, 1, 2), 'Uk_annuel': str(year)})
    if all(row['C'] == '0' for row in zones):
        zones[0]['C'] = '1'
    floors = rng.randint(2, 12)
    power = rng.randint(60, 400)
    first = rng.randint(0, power // 2)
    return lift(
        *zones, TechMac=rng.choice(['geared', 'gearless', 'hydraulic', 'other']), Q=rng.choice(['320', '450', '630', '1000', '1275', '1600', '2500']),
        V=rng.choice(['0.4', '0.63', '1', '1.6', '2', '2.5']), H=str(round(floors * rng.uniform(2.5, 4), 1)), netage=str(floors),
        Cp_connu=rng.choice(['yes', 'yes', 'no']), Cp_saisi=rng.choice(['0.5', '0.45', '0.4', '0', '-1.2']),
        veille_connue=rng.choice(['nothing', 'power', 'first-step', 'both-steps', 'both-steps']),
        Pti_saisi=str(power), dP1_saisi=str(first), T1_saisi=rng.choice(['0', '30', '120', '900', '7200']),
        dP2_saisi=str(rng.randint(0, power - first)), T2_saisi=rng.choice(['0', '60', '600', '36000']))


# Cases chosen for a reason. The name says which.
NAMED = {
    'block-of-flats': lift(),
    'nothing-known-of-the-standby': lift(veille_connue='nothing', Cp_connu='no'),
    'only-the-power-known': lift(veille_connue='power'),
    'first-step-known': lift(veille_connue='first-step'),
    'geared': lift(TechMac='geared'),
    'other': lift(TechMac='other', Cp_connu='no'),
    'hydraulic-ignores-the-balance': lift(TechMac='hydraulic', V='0.63', Cp_saisi='0.5'),
    'counterweight-as-heavy-as-the-cabin': lift(Cp_saisi='0'),
    'counterweight-of-zero': lift(Cp_saisi='-1.2'),
    'smallest-cabin': lift(Q='75'),
    'light-at-the-first-limit': lift(Q='630', veille_connue='nothing'),
    'light-above-the-first-limit': lift(Q='631', veille_connue='nothing'),
    'light-at-the-second-limit': lift(Q='1275', veille_connue='nothing'),
    'light-above-the-second-limit': lift(Q='1276', veille_connue='nothing'),
    'faster-than-1-m-s': lift(V='1.6'),
    'exactly-2-m-s': lift(V='2', H='30', netage='10'),
    'exactly-2.5-m-s': lift(V='2.5', H='60', netage='19'),
    'too-short-to-reach-its-speed': lift({'NB': '20'}, V='2.5', H='5', netage='2'),
    'two-equal-lifts-in-one-zone': lift({'Q_autres': '630'}),
    'flats-above-offices': lift(FLATS, OFFICES),
    'flats-above-offices-with-another-lift-for-the-offices': lift(FLATS, {**OFFICES, 'Q_autres': '1000'}),
    'two-zones-of-offices': lift(OFFICES, OFFICES),
    'zone-without-any-lift': lift(FLATS, {**OFFICES, 'C': '0'}),
    'zone-with-another-lift': lift(FLATS, {**OFFICES, 'C': '0', 'Q_autres': '1000'}),
    'hotel': lift({'Usage': '8', 'NB': '80'}),
    'hour-in-which-nobody-moves': lift({'Uk': '0'}),
    'busy-hour-with-more-than-an-hour-of-motion': lift({'NB': '200', 'Uk': '4'}),
    'moves-in-most-of-the-night': lift({'Usage': '3', 'NB': '200'}, V='0.4', H='30'),
    'steps-that-never-come': lift(T1_saisi='90000', T2_saisi='0'),
    'steps-at-once': lift(T1_saisi='0', T2_saisi='0'),
    'standby-that-switches-everything-off': lift(dP1_saisi='150', dP2_saisi='30'),
    'no-waiting-power': lift(Pti_saisi='0', dP1_saisi='0', dP2_saisi='0'),
    'numbers-not-used-may-not-fit': lift(veille_connue='power', dP1_saisi='999'),
    'all-motion-in-one-hour': lift({'NB': '2', 'Uk': '3', 'Uk_annuel': '3'}),
    'other-zone-empty': lift(FLATS, {**OFFICES, 'NB': '0'}),
    'nobody-in-the-zones': lift({'NB': '0'}),
    'refused-one-floor': lift(netage='1'),
    'refused-half-a-floor': lift(netage='2.5'),
    'refused-no-height': lift(H='0'),
    'refused-no-speed': lift(V='0'),
    'refused-too-fast': lift(V='2.6'),
    'refused-too-small': lift(Q='74'),
    'refused-balance-too-high': lift(Cp_saisi='0.6'),
    'refused-negative-counterweight': lift(Cp_saisi='-1.3'),
    'refused-steps-larger-than-the-power': lift(dP1_saisi='160'),
    'refused-negative-power': lift(veille_connue='nothing', Pti_saisi='-1'),
    'refused-negative-first-step': lift(dP1_saisi='-1'),
    'refused-negative-second-step': lift(dP2_saisi='-1'),
    'refused-negative-time': lift(T1_saisi='-1'),
    'refused-negative-second-time': lift(T2_saisi='-1'),
    'refused-serves-nothing': lift({'C': '0', 'Q_autres': '630'}),
    'refused-half-served': lift({'C': '0.5'}),
    'refused-negative-other-lifts': lift({'Q_autres': '-100'}),
    'refused-negative-people': lift(FLATS, {**OFFICES, 'NB': '-1'}),
    'refused-no-timetable': lift({'Uk': '0', 'Uk_annuel': '0'}),
    'refused-negative-use': lift({'Uk': '-0.1'}),
    'refused-hour-above-the-year': lift({'Uk': '2', 'Uk_annuel': '1'}),
    'refused-too-many-people': lift({'NB': '5000'}),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: V > 0 -> V >= 0': 'Refused either way: Eq. 2291 divides by the speed.',
    'domain: U_annuel > 0 -> U_annuel >= 0': 'Refused either way: Eq. 2306 divides by it.',
    'domain: Tmobh < h_par_jour -> Tmobh <= h_par_jour': 'Refused either way: at 24 hours Eq. 2307 divides by zero.',
}
