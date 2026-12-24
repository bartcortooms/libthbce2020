from samples import pick


def draw(rng):
    count = rng.choice([1, 2, 5, 8])
    boards = float(pick(rng, 200, 900, 0))
    standby = rng.choice([0, float(pick(rng, 5, 60, 0))])
    supply = rng.choice([0.95, 1, float(pick(rng, 0.7, 0.99, 2)), float(pick(rng, 0.7, 0.99, 2))])
    alone = standby + boards / supply
    full = round(alone + rng.choice([0, 1]) * float(pick(rng, 100, 900, 0)) + rng.choice([0, 1, 5]))
    season = rng.random() < 0.9
    asked = rng.choice([0, count * standby * rng.uniform(0.2, 1), count * alone * rng.uniform(0.1, 1), count * alone * rng.uniform(0.1, 1),
                        count * full * rng.uniform(0.6, 1.4), count * full * rng.uniform(0.6, 1.4)]) if season else 0
    return {
        'Q_req': str(round(asked)), 'Aut_ch': '1' if season else '0', 'R_dim': str(count), 'P_w_max_Qrad_pc': str(full), 'P_w_max_CM_pc': format(boards, 'g'),
        'P_w_Qrad_veille': format(standby, 'g'), 'eta_alim': format(supply, 'g'),
    }


# Four radiators of 1000 W each: computers of 460 W behind a supply of 92 % take 500 W, router and sensors 20 W, the element 480 W. The numbers are invented.
# On standby they use 80 Wh in an hour. Without the element they give at most 2080 Wh, with it 4000 Wh.
WORK = {'Q_req': '1500', 'Aut_ch': '1', 'R_dim': '4', 'P_w_max_Qrad_pc': '1000', 'P_w_max_CM_pc': '460', 'P_w_Qrad_veille': '20', 'eta_alim': '0.92'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'computers-alone': WORK,
    'computers-and-element': {**WORK, 'Q_req': '3000'},
    'no-heat-asked': {**WORK, 'Q_req': '0'},
    'less-asked-than-the-standby': {**WORK, 'Q_req': '50'},
    'just-the-standby': {**WORK, 'Q_req': '80'},
    'just-above-the-standby': {**WORK, 'Q_req': '80.5'},
    'just-all-computers': {**WORK, 'Q_req': '2080'},
    'just-above-all-computers': {**WORK, 'Q_req': '2080.5'},
    'just-full-power': {**WORK, 'Q_req': '4000'},
    'more-than-full-power': {**WORK, 'Q_req': '5200'},
    'outside-the-season': {**WORK, 'Q_req': '0', 'Aut_ch': '0'},
    'supply-as-the-reference': {**WORK, 'P_w_max_CM_pc': '475', 'eta_alim': '0.95'},
    'supply-better-than-the-reference': {**WORK, 'P_w_max_CM_pc': '490', 'eta_alim': '0.98'},
    'supply-without-losses': {**WORK, 'eta_alim': '1', 'Q_req': '3000'},
    'poor-supply': {**WORK, 'P_w_max_CM_pc': '350', 'eta_alim': '0.7'},
    'no-standby-power': {**WORK, 'P_w_Qrad_veille': '0'},
    'no-standby-power-and-no-demand': {**WORK, 'P_w_Qrad_veille': '0', 'Q_req': '0'},
    'one-radiator': {**WORK, 'R_dim': '1', 'Q_req': '700'},
    'without-an-element': {**WORK, 'P_w_max_Qrad_pc': '520', 'Q_req': '2500'},
    'whole-weaker-than-its-parts': {**WORK, 'P_w_max_Qrad_pc': '450', 'Q_req': '2500'},
    'nothing-but-standby': {**WORK, 'P_w_max_Qrad_pc': '20', 'P_w_max_CM_pc': '0', 'Q_req': '60'},
    'without-computers': {**WORK, 'P_w_max_CM_pc': '0'},
    'refused-negative-demand': {**WORK, 'Q_req': '-1'},
    'refused-demand-outside-the-season': {**WORK, 'Aut_ch': '0'},
    'refused-season-that-is-no-mark': {**WORK, 'Aut_ch': '0.5', 'Q_req': '0'},
    'refused-half-a-radiator': {**WORK, 'R_dim': '0.5'},
    'refused-radiator-without-power': {**WORK, 'P_w_max_Qrad_pc': '0', 'P_w_Qrad_veille': '0'},
    'refused-computers-with-negative-power': {**WORK, 'P_w_max_CM_pc': '-1'},
    'refused-negative-standby': {**WORK, 'P_w_Qrad_veille': '-1'},
    'refused-standby-above-full-power': {**WORK, 'P_w_Qrad_veille': '1001'},
    'refused-supply-that-gives-nothing': {**WORK, 'eta_alim': '0'},
    'refused-supply-that-makes-electricity': {**WORK, 'eta_alim': '1.01'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: P_w_max_Qrad_pc > 0 -> P_w_max_Qrad_pc >= 0': 'Refused either way: the load is divided by it.',
    'domain: eta_alim > 0 -> eta_alim >= 0': 'Refused either way: Eq. 3136 divides by it.',
    'mode: Q_fou_max <= W_aux_veille -> Q_fou_max < W_aux_veille': 'At the limit both modes give the same: the computers use 0.',
    'mode: Q_fou_max <= P_max_CMseules * one_hour -> Q_fou_max < P_max_CMseules * one_hour': 'At the limit both modes give the same: all computers work and the element uses 0.',
}
