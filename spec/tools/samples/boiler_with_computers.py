from samples import pick


def draw(rng):
    count = rng.choice([1, 1, 2, 3, 6])
    power = float(pick(rng, 1.5, 12, 1))
    full = float(pick(rng, 35, 55, 0))
    last = full + rng.choice([0, 3, 8, 12])
    # A line that meets the nominal power at the first limit and falls to a tenth of it at the second, or one that misses both
    slope = -round(power * 900 / max(last - full, 1)) + rng.choice([0, 0, -20])
    height = max(0, round(power * 1000 - slope * full) + rng.choice([0, 0, -400, 300]))
    temperature = rng.choice([full, last, full - rng.uniform(1, 15), full + rng.uniform(0, 1) * (last - full), full + rng.uniform(0, 1) * (last - full), last + rng.uniform(0.5, 6)])
    works = rng.random() < 0.92
    asked = rng.choice([0, 0.1, 0.4, 0.8, 1, 1.5]) * count * power * 1000 if works else 0
    return {
        'Q_req_ecs': str(round(asked)), 'theta_aval': format(round(temperature, 1), 'g'), 'en_service': '1' if works else '0', 'R_dim': str(count),
        'P_nom_chaudiere': format(power, 'g'), 'P_aux_electronique': format(float(pick(rng, 10, 80, 0)), 'g'), 'P_aux_circulation': rng.choice(['0', '25', '60']),
        'theta_max_Pmax': format(full, 'g'), 'theta_max': format(last, 'g'), 'alpha_Pfou': str(slope), 'beta_Pfou': str(height),
    }


# Two boilers of 4 kW. Up to 45 °C they give 8000 Wh in an hour. The line falls by 300 W for each kelvin, so at 55 °C 1000 W of each are left. The numbers are invented.
WORK = {'Q_req_ecs': '5000', 'theta_aval': '40', 'en_service': '1', 'R_dim': '2', 'P_nom_chaudiere': '4', 'P_aux_electronique': '30', 'P_aux_circulation': '45',
        'theta_max_Pmax': '45', 'theta_max': '55', 'alpha_Pfou': '-300', 'beta_Pfou': '17500'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'enough-power': WORK,
    'too-little-power': {**WORK, 'Q_req_ecs': '9500'},
    'just-enough-power': {**WORK, 'Q_req_ecs': '8000'},
    'nothing-asked': {**WORK, 'Q_req_ecs': '0'},
    'reduced-power': {**WORK, 'theta_aval': '50', 'Q_req_ecs': '6000'},
    'at-the-first-limit': {**WORK, 'theta_aval': '45', 'Q_req_ecs': '9000'},
    'at-the-first-limit-of-a-line-that-misses-the-nominal-power': {**WORK, 'theta_aval': '45', 'Q_req_ecs': '9000', 'beta_Pfou': '17000'},
    'just-above-the-first-limit': {**WORK, 'theta_aval': '45.1', 'Q_req_ecs': '9000'},
    'at-the-second-limit': {**WORK, 'theta_aval': '55'},
    'just-above-the-second-limit': {**WORK, 'theta_aval': '55.1'},
    'too-warm-and-nothing-asked': {**WORK, 'theta_aval': '60', 'Q_req_ecs': '0'},
    'both-limits-equal': {**WORK, 'theta_max': '45', 'theta_aval': '45'},
    'line-below-0': {**WORK, 'theta_aval': '54', 'beta_Pfou': '16000'},
    'line-above-the-nominal-power': {**WORK, 'theta_aval': '46', 'beta_Pfou': '18500', 'Q_req_ecs': '12000'},
    'line-that-rises': {**WORK, 'theta_aval': '50', 'alpha_Pfou': '20', 'beta_Pfou': '1500', 'Q_req_ecs': '6000'},
    'line-at-height-0': {**WORK, 'theta_aval': '50', 'alpha_Pfou': '40', 'beta_Pfou': '0', 'Q_req_ecs': '6000'},
    'highest-second-limit': {**WORK, 'theta_max': '100', 'theta_aval': '50'},
    'level-line': {**WORK, 'theta_aval': '50', 'alpha_Pfou': '0', 'beta_Pfou': '2500'},
    'one-boiler': {**WORK, 'R_dim': '1', 'theta_aval': '50'},
    'three-boilers-with-reduced-power': {**WORK, 'R_dim': '3', 'theta_aval': '52', 'Q_req_ecs': '7000'},
    'switched-off': {**WORK, 'en_service': '0', 'Q_req_ecs': '0'},
    'without-auxiliaries': {**WORK, 'P_aux_electronique': '0', 'P_aux_circulation': '0'},
    'boiler-without-power': {**WORK, 'P_nom_chaudiere': '0'},
    'widest-limits': {**WORK, 'theta_max_Pmax': '0', 'theta_max': '100', 'theta_aval': '30'},
    'refused-negative-demand': {**WORK, 'Q_req_ecs': '-1'},
    'refused-demand-while-switched-off': {**WORK, 'en_service': '0'},
    'refused-service-that-is-no-mark': {**WORK, 'en_service': '0.5', 'Q_req_ecs': '0'},
    'refused-half-a-boiler': {**WORK, 'R_dim': '0.5'},
    'refused-negative-power': {**WORK, 'P_nom_chaudiere': '-1'},
    'refused-negative-electronics': {**WORK, 'P_aux_electronique': '-1'},
    'refused-negative-pumps': {**WORK, 'P_aux_circulation': '-1'},
    'refused-limits-in-the-wrong-order': {**WORK, 'theta_max': '44'},
    'refused-first-limit-below-0': {**WORK, 'theta_max_Pmax': '-1'},
    'refused-second-limit-above-100': {**WORK, 'theta_max': '100.5'},
    'refused-line-that-starts-below-0': {**WORK, 'beta_Pfou': '-1'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {}
