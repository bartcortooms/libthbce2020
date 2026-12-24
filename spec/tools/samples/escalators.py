from samples import pick

MACHINES = {
    'Slowspeed': 'no', 'ScVeille': 'yes', 'Pnoload_m': '4000', 'Pnoload_d': '3000', 'Pslowspeed_m': '1500', 'Pslowspeed_d': '1200',
    'Pstandby': '250', 'H_m': '12', 'H_d': '8', 'theta': '30', 'Vnom': '0.5',
}
SHOPS = {'C': '1', 'i_occ_zone': '1', 'Usage': '17', 'NB': '400', 'Uk': '0.8', 'Uk_annuel': '2500'}
OFFICES = {'C': '1', 'i_occ_zone': '1', 'Usage': '3', 'NB': '150', 'Uk': '0.4', 'Uk_annuel': '2000'}


def building(*zones, **changed):
    """The escalators of a shopping centre. Each zone is given as what differs from the shops."""
    rows = [{**SHOPS, **row} for row in zones or ({},)]
    return {**MACHINES, **changed, **{name: [row[name] for row in rows] for name in SHOPS}}


def draw(rng):
    zones = [{
        'C': rng.choice(['1', '1', '1', '0']), 'Usage': rng.choice(['17', '22', '3', *map(str, range(2, 29))]), 'NB': pick(rng, 5, 900, 0),
        'i_occ_zone': rng.choice(['1', '1', '0']), 'Uk': rng.choice(['0', *[pick(rng, 0.1, 1, 2)] * 3]), 'Uk_annuel': str(rng.randint(800, 6000))} for _ in range(rng.choice([1, 1, 2, 3]))]
    if all(row['C'] == '0' for row in zones):
        zones[0]['C'] = '1'
    flat = rng.random() < 0.15
    return building(
        *zones, Slowspeed=rng.choice(['yes', 'no', 'no']), ScVeille=rng.choice(['yes', 'yes', 'no']),
        Pnoload_m=pick(rng, 1000, 9000, 0), Pnoload_d=rng.choice(['0', pick(rng, 500, 8000, 0)]), Pslowspeed_m=pick(rng, 300, 3000, 0), Pslowspeed_d=pick(rng, 0, 2500, 0),
        Pstandby=pick(rng, 0, 900, 0), H_m='0' if flat else pick(rng, 3, 25), H_d='0' if flat else pick(rng, 0, 20), theta=rng.choice(['27.3', '30', '35']), Vnom=rng.choice(['0.5', '0.65', '0.75']))


# Cases chosen for a reason. The name says which.
NAMED = {
    'shops': building(),
    'shops-and-offices': building({}, OFFICES),
    'offices-out-of-reach': building({}, {**OFFICES, 'C': '0'}),
    'machines-that-slow-down': building(Slowspeed='yes'),
    'only-machines-up': building(Pnoload_d='0', H_d='0'),
    'closed-with-a-known-standby': building({'Uk': '0'}),
    'closed-with-an-unknown-standby': building({'Uk': '0'}, ScVeille='no'),
    'open-with-an-unknown-standby': building(ScVeille='no'),
    'closed-machines-that-slow-down': building({'Uk': '0'}, Slowspeed='yes'),
    'only-people-out-of-reach-move': building({'Uk': '0'}, {**OFFICES, 'C': '0'}),
    'one-of-two-zones-is-closed': building({'Uk': '0'}, OFFICES),
    'so-many-people-that-the-way-down-is-free': building({'NB': '9000'}, H_d='20', Slowspeed='yes'),
    'moving-walkway': building(H_m='0', H_d='0', theta='0', Vnom='0.75'),
    'moving-walkway-in-a-closed-hour': building({'Uk': '0'}, H_m='0', H_d='0', theta='0'),
    'zone-without-people': building({}, {**OFFICES, 'NB': '0'}),
    'machines-without-power': building(Pnoload_m='0', Pnoload_d='0', Pslowspeed_m='0', Pslowspeed_d='0', Pstandby='0'),
    'all-traffic-in-one-hour': building({'NB': '3', 'Uk': '1', 'Uk_annuel': '1'}),
    'limits-of-the-table': building(theta='90', Vnom='2.5'),
    'speed-of-zero': building(Vnom='0'),
    'refused-too-steep': building(theta='91'),
    'refused-negative-slope': building(theta='-1'),
    'refused-too-fast': building(Vnom='2.6'),
    'refused-negative-speed': building(Vnom='-0.5'),
    'refused-negative-height-up': building(H_m='-1'),
    'refused-negative-height-down': building(H_d='-1'),
    'refused-negative-power-up': building(Pnoload_m='-1'),
    'refused-negative-power-down': building(Pnoload_d='-1'),
    'refused-negative-slow-power-up': building(Pslowspeed_m='-1'),
    'refused-negative-slow-power-down': building(Pslowspeed_d='-1'),
    'refused-negative-standby': building(Pstandby='-1'),
    'refused-half-connected': building({'C': '0.5'}),
    'refused-half-occupied': building({'i_occ_zone': '0.5'}),
    'refused-negative-people': building({}, {**OFFICES, 'NB': '-1'}),
    'refused-negative-traffic': building({'Uk': '-0.1'}),
    'refused-hour-above-the-year': building({'Uk': '2', 'Uk_annuel': '1'}),
    'refused-no-zone-within-reach': building({'C': '0'}),
    'refused-no-timetable': building({'Uk': '0', 'Uk_annuel': '0'}),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: sum_over(zone, C * NB * Uk_annuel) > 0 -> sum_over(zone, C * NB * Uk_annuel) >= 0': 'At zero Eq. 2320 divides by it, so the component refuses either way.',
}
