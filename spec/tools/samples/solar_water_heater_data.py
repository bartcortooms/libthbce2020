from samples import pick


def draw(rng):
    area = pick(rng, 1.8, 8)
    return {
        'A_IdCESI': area,
        'V_tot_IdCESI': pick(rng, 100, 500, 0),
        'P_np_IdCESI': pick(rng, 5, 90, 0),
        # Up to 0.79 times the area, now and then above 0.8 times it
        'A_C_star': pick(rng, 0.2 * float(area), (1 if rng.random() < 0.1 else 0.79) * float(area), 2),
        'U_C_star': pick(rng, 2, 12, 2),
        'U_S': pick(rng, 0.8, 4, 2),
        'f_aux_IdCESI': rng.choice(['0', '0.5', '1', pick(rng, 0.1, 0.9, 2), pick(rng, 0.1, 0.9, 2)]),
    }


# Invented numbers, not those of a product.
KIT = {'A_IdCESI': '4', 'V_tot_IdCESI': '300', 'P_np_IdCESI': '45', 'A_C_star': '2.4', 'U_C_star': '5', 'U_S': '2.1', 'f_aux_IdCESI': '0.4'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'ordinary-kit': KIT,
    'half-of-the-tank-under-the-heater': {**KIT, 'f_aux_IdCESI': '0.5'},
    'no-heater-in-the-tank': {**KIT, 'f_aux_IdCESI': '0'},
    'heater-warms-the-whole-tank': {**KIT, 'f_aux_IdCESI': '1'},
    'efficiency-exactly-1': {**KIT, 'A_C_star': '3.2'},
    'collectors-that-collect-nothing': {**KIT, 'A_C_star': '0'},
    'collectors-without-losses': {**KIT, 'U_C_star': '0'},
    'tank-without-losses': {**KIT, 'U_S': '0'},
    'pump-without-power': {**KIT, 'P_np_IdCESI': '0'},
    'refused-efficiency-above-1': {**KIT, 'A_C_star': '3.3'},
    'refused-no-collectors': {**KIT, 'A_IdCESI': '0'},
    'refused-negative-area': {**KIT, 'A_IdCESI': '-4', 'A_C_star': '0'},
    'refused-no-water': {**KIT, 'V_tot_IdCESI': '0'},
    'refused-negative-power': {**KIT, 'P_np_IdCESI': '-1'},
    'refused-negative-equivalent-area': {**KIT, 'A_C_star': '-0.1'},
    'refused-negative-loss-of-the-collectors': {**KIT, 'U_C_star': '-0.1'},
    'refused-negative-loss-of-the-tank': {**KIT, 'U_S': '-0.1'},
    'refused-negative-share': {**KIT, 'f_aux_IdCESI': '-0.1'},
    'refused-share-above-1': {**KIT, 'f_aux_IdCESI': '1.1'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: A_IdCESI > 0 -> A_IdCESI >= 0': 'Refused either way: the efficiency divides by it.',
}
