from samples import pick

DRAWN = ('theta_b1_drawn', 'theta_b2_drawn', 'theta_b3_drawn', 'theta_b4_drawn')
PREV = ('theta_b1_prev', 'theta_b2_prev', 'theta_b3_prev', 'theta_b4_prev')


def draw(rng):
    lower, upper = pick(rng, 40, 600, 0), pick(rng, 40, 300, 0)
    needed = pick(rng, 26, 50)
    drawn = sorted((pick(rng, 15, 75) for _ in DRAWN), key=float)
    if rng.random() < 0.3:
        drawn = sorted((pick(rng, float(needed) + 4, 90) for _ in DRAWN), key=float)
    return {
        'appoint_ch': rng.choice(['independent', 'connected']),
        'Q_req_ch': rng.choice(['0', pick(rng, 100, 1500, 0), pick(rng, 1500, 9000, 0)]),
        'theta_ch_max': needed,
        'theta_amb': pick(rng, 5, 25),
        'dtheta_reg_bcl_ch': rng.choice(['0', pick(rng, 2, 10), pick(rng, 10, 40)]),
        'z_ech_ch': rng.choice(['1', '2', '2', '2', '3', '4']),
        'V_1': lower, 'V_2': lower, 'V_3': upper, 'V_4': upper,
        **dict(zip(DRAWN, drawn)),
        **dict(zip(PREV, sorted((pick(rng, 15, 80) for _ in PREV), key=float))),
    }


# An installation for a house: 500 litres, warm after a sunny day in spring
WARM = {
    'appoint_ch': 'independent', 'Q_req_ch': '1500', 'theta_ch_max': '32', 'theta_amb': '16', 'dtheta_reg_bcl_ch': '5', 'z_ech_ch': '2',
    'V_1': '125', 'V_2': '125', 'V_3': '125', 'V_4': '125',
    'theta_b1_drawn': '36', 'theta_b2_drawn': '41', 'theta_b3_drawn': '52', 'theta_b4_drawn': '55',
    'theta_b1_prev': '39', 'theta_b2_prev': '43', 'theta_b3_prev': '54', 'theta_b4_prev': '56',
}
JOINED = {**WARM, 'appoint_ch': 'connected'}
# With this demand and 500 litres the coil needs exactly 1 K, so 33 °C
EXACT = {**JOINED, 'Q_req_ch': '3000', 'theta_b1_drawn': '33', 'theta_b2_drawn': '33'}
COOL = {'theta_b1_drawn': '20', 'theta_b2_drawn': '27'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'tank-gives-everything': {**WARM, 'Q_req_ch': '900'},
    'tank-gives-a-part': {**WARM, 'Q_req_ch': '3000'},
    'connected-tank-gives-everything': {**JOINED, 'Q_req_ch': '900'},
    'connected-tank-has-too-little-and-gives-nothing': {**JOINED, 'Q_req_ch': '3000'},
    'only-the-zone-of-the-coil-is-warm-enough': {**WARM, 'theta_b1_drawn': '24', 'Q_req_ch': '1200'},
    'tank-too-cool': {**WARM, **COOL},
    'connected-tank-too-cool': {**JOINED, **COOL},
    'water-exactly-as-warm-as-needed': {**EXACT, 'appoint_ch': 'independent'},
    'no-demand': {**WARM, 'Q_req_ch': '0'},
    'no-demand-connected': {**JOINED, 'Q_req_ch': '0'},
    'no-demand-and-a-cool-tank-connected': {**JOINED, **COOL, 'Q_req_ch': '0'},
    'below-the-control-value': {**WARM, 'dtheta_reg_bcl_ch': '28'},
    'exactly-at-the-control-value': {**WARM, 'dtheta_reg_bcl_ch': '27'},
    'control-value-does-not-count-if-connected': {**JOINED, 'Q_req_ch': '900', 'dtheta_reg_bcl_ch': '60'},
    'draws-cooled-the-zone-below-the-control-value': {**WARM, 'dtheta_reg_bcl_ch': '26'},
    'no-control-value': {**WARM, 'dtheta_reg_bcl_ch': '0'},
    'coil-in-the-lowest-zone': {**WARM, 'z_ech_ch': '1', 'Q_req_ch': '600'},
    'coil-in-zone-3': {**WARM, 'z_ech_ch': '3', 'Q_req_ch': '6000'},
    'coil-in-the-top-zone': {**WARM, 'z_ech_ch': '4', 'Q_req_ch': '9000'},
    'coil-in-the-lowest-zone-sees-that-zone': {**WARM, 'z_ech_ch': '1', 'Q_req_ch': '600', 'theta_b1_prev': '20'},
    'coil-in-zone-3-sees-that-zone': {**WARM, 'z_ech_ch': '3', 'theta_b3_prev': '20'},
    'coil-in-the-top-zone-sees-that-zone': {**WARM, 'z_ech_ch': '4', 'theta_b4_prev': '20'},
    'unequal-zones': {**WARM, 'V_1': '175', 'V_2': '175', 'V_3': '75', 'V_4': '75', 'Q_req_ch': '3000'},
    'tank-of-100-litres': {**WARM, 'V_1': '25', 'V_2': '25', 'V_3': '25', 'V_4': '25'},
    'tank-of-3000-litres': {**WARM, 'V_1': '750', 'V_2': '750', 'V_3': '750', 'V_4': '750', 'Q_req_ch': '9000'},
    'refused-negative-demand': {**WARM, 'Q_req_ch': '-1'},
    'refused-negative-control-value': {**WARM, 'dtheta_reg_bcl_ch': '-1'},
    'refused-zone-0': {**WARM, 'z_ech_ch': '0'},
    'refused-zone-5': {**WARM, 'z_ech_ch': '5'},
    'refused-zone-between-two': {**WARM, 'z_ech_ch': '1.5'},
    'refused-zone-1-without-water': {**WARM, 'V_1': '0'},
    'refused-zone-2-without-water': {**WARM, 'V_2': '0'},
    'refused-zone-3-without-water': {**WARM, 'V_3': '0'},
    'refused-zone-4-without-water': {**WARM, 'V_4': '0'},
}
