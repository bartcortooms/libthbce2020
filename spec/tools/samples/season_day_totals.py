from samples import pick

NAMES = ['i_occ_zone', 'dtheta_op_inc_cons_ch', 'dtheta_op_inc_cons_fr', 'dtheta_op_inc_C1_fr', 'Q_sys_ch', 'Q_sys_fr', 'Q_req_gen_ch', 'Q_req_gen_fr']


def day(calculation, *rows):
    """Rows of (number of hours, then one value for each of NAMES)."""
    hours = [row[1:] for row in rows for _ in range(row[0])]
    return {'calculation': calculation, **{name: [str(row[i]) for row in hours] for i, name in enumerate(NAMES)}}


def draw(rng):
    rows = []
    for _ in range(rng.choice([24, 24, 24, 23, 25])):
        there, state = rng.random() < 0.7, rng.choice(['cold', 'warm', 'warm', 'fine'])
        cold = pick(rng, 0, 9) if there and state == 'cold' else '0'
        warm = round(rng.uniform(0, 6), 1) if there and state == 'warm' else 0
        need = pick(rng, 0, 3000, 0) if state == 'cold' else '0'
        chill = '-' + pick(rng, 1, 2000, 0) if state == 'warm' else '0'
        rows.append((1, int(there), cold, warm, round(max(0, warm - rng.choice([0, 0.8, 2])), 1), need, chill,
                     round(float(need) * 1.1), round(float(chill) * 1.05)))
    return day(rng.choice(['Th-B', 'Th-C', 'Th-D']), *rows)


COLD = ((9, 1, '3.5', 0, 0, 1800, 0, 1950, 0), (8, 0, 0, 0, 0, 900, 0, 1010, 0), (7, 1, '1.2', 0, 0, 1100, 0, 1230, 0))
WARM = ((10, 1, 0, '1.5', '0.4', 0, -350, 0, -390), (6, 0, 0, 0, 0, 0, -800, 0, -860), (8, 1, 0, 3, '1.9', 0, -1200, 0, -1290))

# Cases chosen for a reason. The name says which.
NAMED = {
    'cold-day-in-Th-B': day('Th-B', *COLD),
    'cold-day-in-Th-C': day('Th-C', *COLD),
    'cold-day-in-Th-D': day('Th-D', *COLD),
    'warm-day-in-Th-B': day('Th-B', *WARM),
    'warm-day-in-Th-C': day('Th-C', *WARM),
    'warm-above-the-setpoint-only': day('Th-B', (24, 1, 0, '0.7', 0, 0, -120, 0, -130)),
    'day-of-23-hours': day('Th-B', *COLD[:2], (6, *COLD[2][1:])),
    'day-of-25-hours': day('Th-B', *COLD[:2], (8, *COLD[2][1:])),
    'nobody-there': day('Th-C', (24, 0, 0, 0, 0, 400, 0, 440, 0)),
    'refused-22-hours': day('Th-B', (22, *COLD[0][1:])),
    'refused-negative-heating-need': day('Th-B', (24, 1, 0, 0, 0, -5, 0, 0, 0)),
}
