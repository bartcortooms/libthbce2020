from samples import pick


def draw(rng):
    day = rng.random() < 0.6
    air = pick(rng, -8, 32)
    return {
        'R_dim': rng.choice(['1', '1', '2', '3']), 'S_capteur': pick(rng, 5, 120, 0), 'Rat_capt_masq': rng.choice(['0', '0', '20', '50']),
        'beta': rng.choice(['0', '15', '30', '60', '90']), 'U_e': pick(rng, 0, 40), 'K_theta': pick(rng, 0.8, 1, 2), 'eta_0': pick(rng, 0.6, 1.1, 2),
        'b_u': pick(rng, 0, 0.06, 3), 'b_1': pick(rng, 5, 20), 'b_2': pick(rng, 0, 5), 'gamma': pick(rng, 0.01, 1.1, 2) if day else pick(rng, -1.1, 0, 2),
        'I_sr': pick(rng, 0, 950, 0) if day else '0', 'V_vent': pick(rng, 0, 9), 'theta_e': air, 'T_eciel': str(round(float(air) - rng.uniform(2, 20), 1)),
        'theta_sortie_PAC_1': str(round(float(air) + rng.uniform(-9, 12), 1)),
    }


# Invented numbers: 40 m2 of collectors for one machine.
SUN = {
    'R_dim': '1', 'S_capteur': '40', 'Rat_capt_masq': '0', 'beta': '30', 'U_e': '20', 'K_theta': '1', 'eta_0': '0.9', 'b_u': '0.03', 'b_1': '12', 'b_2': '3',
    'gamma': '0.6', 'I_sr': '500', 'V_vent': '2', 'theta_e': '10', 'T_eciel': '-2', 'theta_sortie_PAC_1': '6',
}
NIGHT = {**SUN, 'gamma': '-0.3', 'I_sr': '0'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'collectors-that-lose-nothing-and-take-nothing': {**SUN, 'V_vent': '0', 'b_1': '0', 'b_2': '0', 'b_u': '0', 'K_theta': '0', 'eta_0': '0'},
    'highest-optical-efficiency': {**SUN, 'eta_0': '2'},
    'a-day-with-sun': SUN,
    'a-clear-night': NIGHT,
    'a-night-with-upright-collectors': {**NIGHT, 'beta': '90'},
    'a-night-with-flat-collectors': {**NIGHT, 'beta': '0'},
    'sun-just-below-one-hundredth-of-a-degree': {**NIGHT, 'gamma': '0.00017'},
    'sun-just-above-one-hundredth-of-a-degree': {**NIGHT, 'gamma': '0.00018'},
    'half-of-the-collectors-hidden': {**SUN, 'Rat_capt_masq': '50'},
    'all-collectors-hidden': {**SUN, 'Rat_capt_masq': '100'},
    'no-collectors': {**SUN, 'S_capteur': '0'},
    'pipes-without-loss': {**SUN, 'U_e': '0'},
    'three-machines': {**SUN, 'R_dim': '3'},
    'liquid-warmer-than-the-air': {**SUN, 'theta_sortie_PAC_1': '25'},
    'wind-that-takes-more-than-the-sun-gives': {**SUN, 'V_vent': '40'},
    'refused-no-machine': {**SUN, 'R_dim': '0'},
    'refused-half-a-machine': {**SUN, 'R_dim': '1.5'},
    'refused-collectors-that-look-down': {**SUN, 'beta': '91'},
    'refused-more-hidden-than-there-is': {**SUN, 'Rat_capt_masq': '101'},
    'refused-angle-factor-above-1': {**SUN, 'K_theta': '1.1'},
    'refused-optical-efficiency-above-2': {**SUN, 'eta_0': '2.1'},
    'refused-negative-loss': {**SUN, 'b_1': '-1'},
    'refused-negative-sunlight': {**SUN, 'I_sr': '-1'},
}
# Limits at which no case can tell the two forms apart, and why.
AT_THE_LIMIT = {
    'Q_er: gamma * degrees / pi() > H_day -> gamma * degrees / pi() >= H_day': 'The limit in radians holds pi, so no decimal number stands exactly at it.',
}
