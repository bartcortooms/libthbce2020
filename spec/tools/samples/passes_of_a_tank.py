from samples import pick


def draw(rng):
    kind = rng.choice(['base-only', 'backup-inside', 'backup-inside', 'second-tank', 'second-tank', 'second-tank', 'separate-heater'])
    return {'type_prod_stockage': kind, 'V_tot': pick(rng, 50, 3000, 0),
            'V_tot_secondaire': pick(rng, 50, 1500, 0) if kind == 'second-tank' or rng.random() < 0.3 else '0',
            'f_aux': rng.choice(['0.5', '0.5', '0.33', '0.4', pick(rng, 0.05, 0.95, 2)])}


ONE = {'type_prod_stockage': 'base-only', 'V_tot': '200', 'V_tot_secondaire': '0', 'f_aux': '0.5'}
INSIDE = {**ONE, 'type_prod_stockage': 'backup-inside', 'V_tot': '300'}
TWO = {**ONE, 'type_prod_stockage': 'second-tank', 'V_tot': '500', 'V_tot_secondaire': '200'}

NAMED = {
    'one-heater': ONE,
    'separate-heater': {**ONE, 'type_prod_stockage': 'separate-heater'},
    'backup-that-warms-half': INSIDE,
    'backup-that-warms-a-third': {**INSIDE, 'f_aux': '0.33'},
    'backup-that-warms-two-fifths': {**INSIDE, 'f_aux': '0.4'},
    'backup-that-warms-three-fifths': {**INSIDE, 'f_aux': '0.6'},
    'backup-that-warms-a-tenth': {**INSIDE, 'f_aux': '0.1'},
    'backup-that-warms-nine-tenths': {**INSIDE, 'f_aux': '0.9'},
    'two-tanks': TWO,
    'two-equal-tanks': {**TWO, 'V_tot_secondaire': '500'},
    'second-tank-larger-than-the-first': {**TWO, 'V_tot': '200', 'V_tot_secondaire': '750'},
    'one-heater-ignores-the-rest': {**ONE, 'V_tot_secondaire': '80', 'f_aux': '0.2'},
    'backup-inside-ignores-a-second-tank': {**INSIDE, 'V_tot_secondaire': '80'},
    'two-tanks-ignore-the-share-of-a-backup': {**TWO, 'f_aux': '0'},
    'refused-empty-tank': {**ONE, 'V_tot': '0'},
    'refused-empty-second-tank': {**TWO, 'V_tot_secondaire': '0'},
    'refused-negative-second-tank': {**ONE, 'V_tot_secondaire': '-1'},
    'refused-backup-that-warms-nothing': {**INSIDE, 'f_aux': '0'},
    'refused-backup-that-warms-everything': {**INSIDE, 'f_aux': '1'},
}

AT_THE_LIMIT = {}

AT_THE_LIMIT = {
    'domain: V_tot_secondaire > 0 -> V_tot_secondaire >= 0': 'A second tank of 0 L is refused either way: Eq. 1950 divides by its zone.',
    'domain: f_aux > 0 -> f_aux >= 0': 'A share of 0 is refused either way: Eq. 1950 divides by it.',
    'domain: f_aux < 1 -> f_aux <= 1': 'A share of 1 is refused either way: Eq. 1950 divides by what it leaves.',
}
