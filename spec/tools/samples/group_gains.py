from samples import pick


def draw(rng):
    windows = rng.random() > 0.1
    total = pick(rng, 90, 900)
    return {
        'A_tparois': total, 'A_baies': pick(rng, 2, 60) if windows else '0', 'A_mq': pick(rng, 0, 700),
        'H_ges': pick(rng, -5, 90) if windows else '0',
        'F_s1': '0' if rng.random() < 0.3 else pick(rng, 0, 6000), 'F_s3': rng.choice(['0', pick(rng, 0, 300)]),
        'phi_int_conv': pick(rng, 0, 900), 'phi_int_occ_conv': pick(rng, 0, 400), 'phi_recup_conv': pick(rng, -50, 300),
        'F_ecl_c': pick(rng, 0, 200), 'phi_int_rad': pick(rng, 0, 900), 'phi_int_occ_rad': pick(rng, 0, 400),
        'phi_recup_rad': pick(rng, -50, 300), 'F_ecl_r': pick(rng, 0, 200), 'phi_sys_rad': pick(rng, -3000, 3000),
    }


ORDINARY = {
    'A_tparois': '450', 'A_baies': '20', 'A_mq': '250', 'H_ges': '28', 'F_s1': '1200', 'F_s3': '15',
    'phi_int_conv': '180', 'phi_int_occ_conv': '90', 'phi_recup_conv': '25', 'F_ecl_c': '30',
    'phi_int_rad': '170', 'phi_int_occ_rad': '95', 'phi_recup_rad': '10', 'F_ecl_r': '35', 'phi_sys_rad': '1000',
}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-day-with-heating': ORDINARY,
    'summer-day-with-cooling': {**ORDINARY, 'F_s1': '2600', 'phi_sys_rad': '-1500'},
    'night-without-sunlight': {**ORDINARY, 'F_s1': '0', 'F_s3': '0'},
    'only-sunlight': {**{k: '0' for k in ORDINARY}, 'A_tparois': '450', 'A_baies': '20', 'A_mq': '250', 'H_ges': '28', 'F_s1': '1000'},
    'only-lighting': {**{k: '0' for k in ORDINARY}, 'A_tparois': '450', 'A_baies': '20', 'A_mq': '250', 'H_ges': '28',
                      'F_ecl_c': '50', 'F_ecl_r': '90'},
    'no-windows': {**ORDINARY, 'A_baies': '0', 'H_ges': '0', 'F_s1': '0', 'F_s3': '0'},
    'no-heavy-walls': {**ORDINARY, 'A_mq': '0'},
    'no-light-walls': {**ORDINARY, 'A_mq': '430'},
    'heavy-area-above-the-room': {**ORDINARY, 'A_mq': '500'},
    'windows-that-lose-more-than-they-receive': {**ORDINARY, 'A_baies': '3', 'H_ges': '40'},
    'negative-glazing-conductance': {**ORDINARY, 'H_ges': '-4'},
    'refused-only-windows': {**ORDINARY, 'A_baies': '450'},
    'refused-negative-heavy-area': {**ORDINARY, 'A_mq': '-1'},
    'refused-negative-window-area': {**ORDINARY, 'A_baies': '-1'},
    'refused-loss-through-absent-windows': {**ORDINARY, 'A_baies': '0'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: A_tparois > A_baies -> A_tparois >= A_baies': 'Refused either way: a formula divides by the area without the windows.',
}
