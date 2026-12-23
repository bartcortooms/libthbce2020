import math

from samples import pick


def draw(rng):
    beta = rng.choice(['0', '30', '180', *['90'] * 9])
    alpha = rng.choice(['0', '360', '270', '-90', *[pick(rng, 1, 359, 0) for _ in range(5)], pick(rng, -180, -1, 0)])
    # Mostly a sun in front of the surface: the masks matter only then.
    turn = rng.uniform(-1.5, 1.5) if rng.random() < 0.85 else rng.uniform(-3.14, 3.14)
    psi = (float(alpha) * math.pi / 180 + turn + math.pi) % (2 * math.pi) - math.pi
    psi = str(round(max(-3.14, min(3.14, psi)), 2))
    sun = beta != '90' or math.cos(float(psi) - float(alpha) * math.pi / 180) > 0
    given = {
        'Drp': pick(rng, 1, 800) if sun else '0', 'Dfp': pick(rng, 1, 300), 'Rrp': pick(rng, 0, 120),
        'Erp': pick(rng, 100, 80000, 0) if sun else '0', 'Efp': pick(rng, 100, 30000, 0), 'Errp': pick(rng, 0, 12000, 0),
        'gamma': rng.choice(['0', *[pick(rng, 0.02, 1.5, 2) for _ in range(12)]]), 'psi': psi, 'alpha': alpha, 'beta': beta,
        'l_p': pick(rng, 0.3, 6), 'h_p': pick(rng, 0.5, 3),
        'd_vg': rng.choice(['0', pick(rng, 0.1, 2), pick(rng, 0.1, 2)]), 'd_pg': rng.choice(['0', pick(rng, 0.1, 1)]),
        'd_vd': rng.choice(['0', pick(rng, 0.1, 2), pick(rng, 0.1, 2)]), 'd_pd': rng.choice(['0', pick(rng, 0.1, 1)]),
        'd_hm': rng.choice(['0', pick(rng, 0.1, 2), pick(rng, 0.1, 2)]), 'd_hp': rng.choice(['0', pick(rng, 0.1, 1)]),
        'd_E': pick(rng, 5, 60), 'hp_E': rng.choice(['0', '0', pick(rng, 1, 20)]),
        'F_E_Az_dir': rng.choice(['1', '1', '1', '1', '1', '0']), 'F_E_Az_cad_dir': rng.choice(['1', '1', '1', '1', '1', '0']),
    }
    if rng.random() < 0.1:
        # The same sun, counted a turn further. Six digits keep it in front of the surface.
        given['psi'] = str(round(float(psi) + rng.choice([-1, 1]) * 2 * math.pi, 6))
    # A night with the sun below the horizon has no direct sunlight.
    return {**given, 'gamma': pick(rng, -1.5, -0.01, 2), 'Drp': '0', 'Erp': '0'} if rng.random() < 0.08 else given


# A winter afternoon. A window that faces south, 1.2 m wide and 1.4 m high, without masks.
BARE = {
    'Drp': '450', 'Dfp': '60', 'Rrp': '25', 'Erp': '38000', 'Efp': '7200', 'Errp': '3000',
    'gamma': '0.35', 'psi': '0.5', 'alpha': '0', 'beta': '90', 'l_p': '1.2', 'h_p': '1.4',
    'd_vg': '0', 'd_pg': '0', 'd_vd': '0', 'd_pd': '0', 'd_hm': '0', 'd_hp': '0', 'd_E': '0', 'hp_E': '0',
    'F_E_Az_dir': '1', 'F_E_Az_cad_dir': '1',
}
BEHIND = {**BARE, 'psi': '2.5', 'Drp': '0', 'Erp': '0'}
LOGGIA = {**BARE, 'd_vg': '1.5', 'd_pg': '0.4', 'd_vd': '1.5', 'd_pd': '0.4', 'd_hm': '1.5', 'd_hp': '0.3'}
STREET = {**BARE, 'd_E': '20', 'hp_E': '6'}
ALONG = {**BARE, 'alpha': '90', 'd_vd': '0.5', 'd_hm': '0.5', 'd_E': '20', 'hp_E': '6'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'no-masks': BARE,
    'reveal-around-a-window': {**BARE, 'd_vg': '0.2', 'd_vd': '0.2', 'd_hm': '0.2'},
    'loggia': LOGGIA,
    'left-fin-in-the-afternoon': {**BARE, 'd_vg': '1', 'd_pg': '0.1'},
    'left-fin-in-the-morning': {**BARE, 'psi': '-0.5', 'd_vg': '1', 'd_pg': '0.1'},
    'right-fin-in-the-morning': {**BARE, 'psi': '-0.5', 'd_vd': '1', 'd_pd': '0.1'},
    'right-fin-on-an-east-wall': {**BARE, 'psi': '-1.9', 'alpha': '270', 'd_vd': '1', 'd_pd': '0.1'},
    'fin-too-far-to-shade': {**BARE, 'd_vg': '0.5', 'd_pg': '0.8'},
    'fin-shades-everything': {**BARE, 'psi': '1.4', 'd_vg': '1'},
    'overhang-in-summer': {**BARE, 'gamma': '1.1', 'd_hm': '0.8', 'd_hp': '0.2'},
    'overhang-in-winter': {**BARE, 'd_hm': '0.8', 'd_hp': '0.4'},
    'overhang-shades-everything': {**BARE, 'gamma': '1.2', 'd_hm': '1.5', 'd_hp': '0.2'},
    'overhang-with-the-sun-on-the-horizon': {**BARE, 'gamma': '0', 'd_hm': '1'},
    'building-across-the-street-hides-the-sun': {**STREET, 'gamma': '0.2'},
    'sun-over-the-building-across-the-street': STREET,
    'building-behind-the-wall': {**BEHIND, 'd_E': '20', 'hp_E': '6'},
    'flat-roof-beside-a-tower': {**STREET, 'beta': '0', 'gamma': '0.2', 'Rrp': '0', 'Errp': '0'},
    'pitched-roof-ignores-near-masks': {**LOGGIA, 'beta': '30'},
    'nearly-vertical-ignores-near-masks': {**LOGGIA, 'beta': '89'},
    'pitched-roof-behind-a-hill': {**BARE, 'beta': '30', 'd_E': '100', 'hp_E': '50'},
    'sun-behind-a-loggia': {**LOGGIA, 'psi': '2.5', 'Drp': '0', 'Erp': '0'},
    'sun-almost-along-the-wall': {**ALONG, 'psi': '0.0000105', 'Drp': '0.01', 'Erp': '1'},
    'sun-even-closer-to-the-wall': {**ALONG, 'psi': '0.0000095', 'Drp': '0.01', 'Erp': '1'},
    'hidden-by-the-horizon': {**LOGGIA, 'F_E_Az_dir': '0'},
    'hidden-by-trees': {**LOGGIA, 'F_E_Az_cad_dir': '0'},
    'vertical-thermal-bridge': {**BARE, 'l_p': '0.3', 'h_p': '2.5', 'd_vg': '0.6', 'd_pg': '0.2'},
    'size-unknown-but-not-needed': {**STREET, 'l_p': '0', 'h_p': '0'},
    'refused-fin-beside-a-surface-without-width': {**BARE, 'l_p': '0', 'd_vd': '1'},
    'refused-overhang-above-a-surface-without-height': {**BARE, 'h_p': '0', 'd_hm': '1'},
    'refused-negative-width': {**BARE, 'l_p': '-1.2'},
    'refused-negative-depth': {**BARE, 'd_hm': '-0.5'},
    'refused-overhang-below-the-upper-edge': {**BARE, 'd_hm': '0.5', 'd_hp': '-0.2'},
    'refused-negative-height-of-a-distant-plane': {**STREET, 'hp_E': '-1'},
    'refused-negative-irradiance': {**BARE, 'Drp': '-1'},
    'refused-negative-illuminance': {**BARE, 'Efp': '-1'},
    'night-with-the-sun-below-the-horizon': {**LOGGIA, 'gamma': '-0.4', 'psi': '-2.6', 'Drp': '0', 'Erp': '0', 'Dfp': '0.8', 'Rrp': '0.1', 'Efp': '90', 'Errp': '15'},
    'night-in-a-street': {**STREET, 'gamma': '-0.4', 'Drp': '0', 'Erp': '0'},
    'east-wall-counted-from-minus-180': {**BARE, 'psi': '-1.9', 'alpha': '-90', 'd_vd': '1', 'd_pd': '0.1'},
    'sun-azimuth-counted-like-the-surface': {**BARE, 'psi': '4.1', 'alpha': '210', 'd_vg': '1', 'd_pg': '0.1'},
    'sun-azimuth-below-minus-pi': {**BARE, 'psi': '-3.3', 'alpha': '160', 'd_vg': '1', 'd_pg': '0.1', 'd_vd': '1', 'd_pd': '0.1'},
    'refused-direct-sunlight-from-below-the-horizon': {**BARE, 'gamma': '-0.01'},
    'refused-direct-light-from-below-the-horizon': {**BARE, 'gamma': '-0.01', 'Drp': '0'},
    'refused-sun-lower-than-straight-below': {**BARE, 'gamma': '-20', 'Drp': '0', 'Erp': '0'},
    'refused-sun-height-in-degrees': {**BARE, 'gamma': '20'},
    'refused-direction-below-minus-180': {**BARE, 'alpha': '-181'},
    'refused-slope-above-180': {**BARE, 'beta': '181'},
    'refused-half-a-horizon': {**BARE, 'F_E_Az_dir': '0.5'},
    'refused-half-a-tree': {**BARE, 'F_E_Az_cad_dir': '0.5'},
    'north-wall-counted-from-minus-180': {**BEHIND, 'alpha': '-180'},
    'south-wall-with-alpha-360': {**LOGGIA, 'alpha': '360'},
    'refused-loggia-around-a-window-without-width': {**BEHIND, 'l_p': '0', 'd_vg': '1'},
    'refused-overhang-behind-the-sun-without-height': {**BEHIND, 'h_p': '0', 'd_hm': '1'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'psi_prime: psi_k < 0 -> psi_k <= 0': 'The two forms differ by a full turn, which changes no sine or cosine.',
    'd_lg: cos(phi) >= cos_min -> cos(phi) > cos_min': 'No direction in decimals has a cosine of exactly 0.00001.',
    'F_vg_dir: cos(phi) >= cos_min -> cos(phi) > cos_min': 'No direction in decimals has a cosine of exactly 0.00001.',
    'd_ld: cos(phi) >= cos_min -> cos(phi) > cos_min': 'No direction in decimals has a cosine of exactly 0.00001.',
    'F_vd_dir: cos(phi) >= cos_min -> cos(phi) > cos_min': 'No direction in decimals has a cosine of exactly 0.00001.',
    'd_h: cos(phi) >= cos_min -> cos(phi) > cos_min': 'No direction in decimals has a cosine of exactly 0.00001.',
    'F_h_dir: cos(phi) >= cos_min -> cos(phi) > cos_min': 'No direction in decimals has a cosine of exactly 0.00001.',
    'F_h_dif: d_hm > 0 -> d_hm >= 0': 'Without an overhang θg is 90°, so that both forms give 1.',
    'dh_E: cos(phi_E) >= cos_min -> cos(phi_E) > cos_min': 'No direction in decimals has a cosine of exactly 0.00001.',
    'F_E_LV_dir: cos(phi_E) >= cos_min -> cos(phi_E) > cos_min': 'No direction in decimals has a cosine of exactly 0.00001.',
    'F_E_LV_dir: dh_E < hp_E -> dh_E <= hp_E': 'The two are equal at a height of 0 only, where the plane hides nothing. Any other tangent is no decimal number.',
    'domain: gamma >= -pi() / 2 -> gamma > -pi() / 2': 'No decimal number is equal to π/2.',
    'domain: gamma <= pi() / 2 -> gamma < pi() / 2': 'No decimal number is equal to π/2.',
}
