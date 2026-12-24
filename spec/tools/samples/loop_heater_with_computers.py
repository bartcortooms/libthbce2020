from samples import pick


def draw(rng):
    count = rng.choice([1, 1, 2, 3])
    power = float(pick(rng, 1.5, 12, 1))
    leave = float(pick(rng, 50, 62, 1))
    mean = round(leave - 2.5, 1)
    full = round(mean + rng.choice([4, 1, 0, 0, -2, -5, -8, -14]), 1)
    last = round(full + rng.choice([0, 6, 10]), 1)
    slope = -round(power * 900 / max(last - full, 1)) + rng.choice([0, 0, -20])
    height = max(0, round(power * 1000 - slope * full) + rng.choice([0, 0, -400, 300]))
    works = rng.random() < 0.92
    lost = rng.choice([0.2, 0.7, 1, 1.4, 1.4]) * count * power * 1000 if works else 0
    inside = round(lost * rng.uniform(0.1, 0.9))
    networks = rng.choice([1, 2, 3])
    return {
        'Q_w_2nd_e': [str(rng.choice([400, 1500, 6200])) if works else '0' for _ in range(networks)] + rng.choice([[], ['0']]),
        'phi_pertes_vc_prim_e': str(inside), 'phi_pertes_hvc_prim_e': str(round(lost) - inside),
        'theta_depart_prim_e': format(leave, 'g'), 'theta_moy_prim_e': format(mean, 'g'), 'theta_retour_prim_e': format(round(leave - 5, 1), 'g'),
        'theta_cw': format(float(pick(rng, 5, 18, 1)), 'g'), 'id_encl': '1' if works else '0', 'R_dim': str(count), 'P_nom_chaudiere': format(power, 'g'),
        'P_aux_electronique': format(float(pick(rng, 10, 80, 0)), 'g'), 'P_aux_circulation': rng.choice(['0', '25', '60']),
        'theta_max_Pmax': format(full, 'g'), 'theta_max': format(last, 'g'), 'alpha_Pfou': str(slope), 'beta_Pfou': str(height),
    }


# A loop at 55, 52.5 and 50 °C that loses 3000 Wh in an hour, for two groups. Two boilers of 2 kW have their full power up to 53 °C, and lose 150 W each for every kelvin above it. The numbers are invented.
WORK = {'Q_w_2nd_e': ['4000', '2500'], 'phi_pertes_vc_prim_e': '1200', 'phi_pertes_hvc_prim_e': '1800', 'theta_depart_prim_e': '55', 'theta_moy_prim_e': '52.5', 'theta_retour_prim_e': '50',
        'theta_cw': '10', 'id_encl': '1', 'R_dim': '2', 'P_nom_chaudiere': '2', 'P_aux_electronique': '30', 'P_aux_circulation': '45',
        'theta_max_Pmax': '53', 'theta_max': '63', 'alpha_Pfou': '-150', 'beta_Pfou': '9950'}
WARM = {**WORK, 'theta_depart_prim_e': '60.5', 'theta_moy_prim_e': '58', 'theta_retour_prim_e': '55.5'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'enough-power': WORK,
    'too-little-power': {**WORK, 'phi_pertes_hvc_prim_e': '5000'},
    'just-enough-power': {**WORK, 'phi_pertes_hvc_prim_e': '2800'},
    'reduced-power': {**WARM, 'phi_pertes_hvc_prim_e': '2100'},
    'one-boiler-with-reduced-power': {**WARM, 'R_dim': '1'},
    'at-the-first-limit': {**WORK, 'theta_max_Pmax': '52.5', 'phi_pertes_hvc_prim_e': '5000'},
    'at-the-first-limit-of-a-line-that-misses-the-nominal-power': {**WORK, 'theta_max_Pmax': '52.5', 'beta_Pfou': '9000', 'phi_pertes_hvc_prim_e': '5000'},
    'at-the-second-limit': {**WARM, 'theta_max': '58'},
    'above-the-second-limit': {**WARM, 'theta_max': '57.9'},
    'only-the-return-is-cool-enough': {**WARM, 'theta_max': '56', 'theta_max_Pmax': '53'},
    'line-below-0': {**WARM, 'beta_Pfou': '8000'},
    'line-above-the-nominal-power': {**WARM, 'beta_Pfou': '11500', 'phi_pertes_hvc_prim_e': '9000'},
    'level-line': {**WARM, 'alpha_Pfou': '0', 'beta_Pfou': '600'},
    'line-at-height-0': {**WARM, 'beta_Pfou': '0'},
    'nothing-drawn': {**WORK, 'Q_w_2nd_e': ['0', '0'], 'phi_pertes_hvc_prim_e': '5000'},
    'nothing-drawn-and-enough-power': {**WORK, 'Q_w_2nd_e': ['0', '0']},
    'loop-that-takes-in-heat': {**WORK, 'phi_pertes_vc_prim_e': '-300', 'phi_pertes_hvc_prim_e': '100'},
    'loop-that-loses-nothing': {**WORK, 'phi_pertes_vc_prim_e': '0', 'phi_pertes_hvc_prim_e': '0'},
    'day-without-hot-water': {**WORK, 'id_encl': '0', 'Q_w_2nd_e': ['0', '0'], 'phi_pertes_vc_prim_e': '0', 'phi_pertes_hvc_prim_e': '0'},
    'without-auxiliaries': {**WORK, 'P_aux_electronique': '0', 'P_aux_circulation': '0'},
    'boiler-without-power': {**WORK, 'P_nom_chaudiere': '0'},
    'loop-colder-than-the-mains': {**WORK, 'theta_depart_prim_e': '12', 'theta_moy_prim_e': '9.5', 'theta_retour_prim_e': '7', 'theta_cw': '12', 'phi_pertes_hvc_prim_e': '5000'},
    'refused-no-network': {**WORK, 'Q_w_2nd_e': []},
    'refused-negative-demand': {**WORK, 'Q_w_2nd_e': ['4000', '-1']},
    'refused-return-as-warm-as-the-departure': {**WORK, 'theta_retour_prim_e': '55'},
    'refused-day-that-is-no-mark': {**WORK, 'id_encl': '0.5'},
    'refused-losses-on-a-day-without-hot-water': {**WORK, 'id_encl': '0'},
    'refused-half-a-boiler': {**WORK, 'R_dim': '0.5'},
    'refused-negative-power': {**WORK, 'P_nom_chaudiere': '-1'},
    'refused-negative-electronics': {**WORK, 'P_aux_electronique': '-1'},
    'refused-negative-pumps': {**WORK, 'P_aux_circulation': '-1'},
    'first-limit-at-0': {**WORK, 'theta_max_Pmax': '0'},
    'refused-first-limit-below-0': {**WORK, 'theta_max_Pmax': '-1'},
    'refused-limits-in-the-wrong-order': {**WORK, 'theta_max': '52'},
    'refused-line-that-rises': {**WORK, 'alpha_Pfou': '1'},
    'refused-line-that-starts-below-0': {**WORK, 'beta_Pfou': '-1'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: theta_retour_prim_e < theta_depart_prim_e -> theta_retour_prim_e <= theta_depart_prim_e': 'Refused either way: the water of the loop is divided by the difference.',
}
