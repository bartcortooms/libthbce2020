from samples import pick


def draw(rng):
    area = rng.choice(['2', '4', '4.6', '10', pick(rng, 1.5, 60)])
    return {
        'I_sr': rng.choice(['0', '150', '200', '450', pick(rng, 1, 1000, 0), pick(rng, 200, 1000, 0), pick(rng, 200, 1000, 0)]),
        'theta_e': pick(rng, -10, 35),
        'theta_amb': rng.choice(['20', '23', pick(rng, 5, 26)]),
        'theta_b_moy_ech': pick(rng, 10, 85),
        'theta_max': '60' if area in ('2', '10') else '90',
        'echangeur': rng.choice(['with', 'with', 'without']),
        'A': area,
        'type_capteur': rng.choice(['unglazed', 'glazed', 'tubular']),
        'voie_capteur': rng.choice(['certified', 'certified', 'default']),
        'eta_0_saisi': pick(rng, 0.5, 0.9, 2),
        'a_1_saisi': pick(rng, 1.5, 8, 2),
        'a_2_saisi': rng.choice(['0', '0.01', pick(rng, 0.001, 0.03, 3)]),
        'K_theta': rng.choice(['1', '0.9', '0.95']),
        'UA_te': pick(rng, 0, 6),
        'UA_ti': pick(rng, 0, 6),
        'UA_hx': str(round(float(area) * rng.choice([100, 100, 40]), 2)),
        'P_np': rng.choice(['0', '30', '45', pick(rng, 5, 200, 0)]),
        'alpha_p': rng.choice(['0.5', '0.5', '0.3', '1']),
        'type_regul_BS': rng.choice(['temperature', 'temperature', 'irradiance']),
        'installation': rng.choice(['homes', 'other', 'kit']),
        'I_sr_min': rng.choice(['200', '200', '100', '350']),
        'Q_req_ch': rng.choice(['0', '3000', pick(rng, 0, 9000, 0)]),
        'Q_req_ecs': rng.choice(['0', '2000', pick(rng, 0, 9000, 0)]),
    }


HOUSE = {'I_sr': '700', 'theta_e': '15', 'theta_amb': '20', 'theta_b_moy_ech': '40', 'theta_max': '90', 'echangeur': 'with', 'A': '4', 'type_capteur': 'glazed', 'voie_capteur': 'certified',
         'eta_0_saisi': '0.75', 'a_1_saisi': '3.5', 'a_2_saisi': '0.015', 'K_theta': '0.95', 'UA_te': '3', 'UA_ti': '2', 'UA_hx': '400', 'P_np': '40', 'alpha_p': '0.5',
         'type_regul_BS': 'temperature', 'installation': 'homes', 'I_sr_min': '200', 'Q_req_ch': '0', 'Q_req_ecs': '2000'}
NIGHT = {**HOUSE, 'I_sr': '0', 'theta_e': '2', 'theta_b_moy_ech': '55'}
SUN = {**HOUSE, 'type_regul_BS': 'irradiance'}
DIRECT = {**HOUSE, 'echangeur': 'without'}
# Without losses the sun and the pump heat the flow of 58 W/K by exactly (A eta I - alpha P / 2 + alpha P) / (m Cp).
EXACT = {**HOUSE, 'echangeur': 'without', 'A': '1', 'eta_0_saisi': '0.5', 'K_theta': '1', 'a_1_saisi': '0', 'a_2_saisi': '0', 'UA_te': '0', 'UA_ti': '0', 'UA_hx': '100', 'P_np': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'house-on-a-sunny-hour': HOUSE,
    'house-at-night': NIGHT,
    'weak-sun-that-does-not-start-the-pump': {**HOUSE, 'I_sr': '190'},
    'hot-tank-in-full-sun': {**HOUSE, 'theta_b_moy_ech': '80', 'I_sr': '900'},
    'tank-exactly-at-its-highest-temperature': {**HOUSE, 'theta_max': '40'},
    'tank-just-below-its-highest-temperature': {**HOUSE, 'theta_max': '40.1'},
    'full-tank-in-the-sun-without-exchanger': {**DIRECT, 'type_regul_BS': 'irradiance', 'theta_b_moy_ech': '80', 'theta_max': '80', 'I_sr': '900'},
    'loop-warmed-by-the-outdoor-air-alone': {**HOUSE, 'I_sr': '0', 'theta_e': '35', 'theta_amb': '12', 'theta_b_moy_ech': '12', 'P_np': '0', 'UA_hx': '10'},
    'collectors-without-second-order-loss': {**HOUSE, 'a_2_saisi': '0'},
    'direct-loop-without-exchanger': DIRECT,
    'direct-loop-at-night': {**DIRECT, 'I_sr': '0', 'theta_b_moy_ech': '55'},
    'unglazed-collectors-by-default': {**HOUSE, 'voie_capteur': 'default', 'type_capteur': 'unglazed'},
    'glazed-collectors-by-default': {**HOUSE, 'voie_capteur': 'default'},
    'tubular-collectors-by-default': {**HOUSE, 'voie_capteur': 'default', 'type_capteur': 'tubular'},
    'sunlight-control-in-the-sun': SUN,
    'sunlight-control-exactly-at-its-limit': {**SUN, 'I_sr': '200', 'theta_b_moy_ech': '20'},
    'sunlight-control-just-below-its-limit': {**SUN, 'I_sr': '199.5', 'theta_b_moy_ech': '20'},
    'sunlight-control-that-cools-a-hot-tank': {**SUN, 'I_sr': '250', 'theta_b_moy_ech': '85', 'theta_e': '0'},
    'homes-exactly-at-one-kelvin': {**EXACT, 'I_sr': '116'},
    'homes-just-below-one-kelvin': {**EXACT, 'I_sr': '115.5'},
    'other-use-exactly-at-three-kelvin': {**EXACT, 'I_sr': '348', 'installation': 'other'},
    'other-use-just-below-three-kelvin': {**EXACT, 'I_sr': '347.5', 'installation': 'other'},
    'kit-exactly-at-two-kelvin': {**EXACT, 'I_sr': '232', 'installation': 'kit'},
    'kit-just-below-two-kelvin': {**EXACT, 'I_sr': '231.5', 'installation': 'kit'},
    'cold-loop-in-a-warm-building': {**HOUSE, 'theta_b_moy_ech': '10', 'theta_e': '0', 'theta_amb': '20', 'I_sr': '300'},
    'cold-tank-on-a-hot-day': {**HOUSE, 'theta_b_moy_ech': '12', 'theta_e': '34', 'theta_amb': '26'},
    'pump-that-serves-the-rooms-too': {**HOUSE, 'Q_req_ch': '6000'},
    'pump-in-an-hour-without-any-demand': {**HOUSE, 'Q_req_ecs': '0'},
    'pump-for-a-tank-asked-only-for-the-rooms': {**HOUSE, 'Q_req_ch': '3000', 'Q_req_ecs': '0'},
    'refused-negative-demand-for-the-rooms': {**HOUSE, 'Q_req_ch': '-1'},
    'refused-negative-demand-for-hot-water': {**HOUSE, 'Q_req_ecs': '-1'},
    'pump-without-power': {**HOUSE, 'P_np': '0'},
    'largest-limit-of-the-table': {**SUN, 'I_sr_min': '1500'},
    'collectors-that-lose-nothing': {**EXACT, 'echangeur': 'with', 'I_sr': '500'},
    'limits-of-the-table-at-one': {**HOUSE, 'eta_0_saisi': '1', 'K_theta': '1', 'alpha_p': '1'},
    'limits-of-the-table-at-zero': {**HOUSE, 'eta_0_saisi': '0', 'K_theta': '0', 'alpha_p': '0', 'I_sr_min': '0'},
    'small-second-order-loss-on-a-hot-day': {**HOUSE, 'theta_b_moy_ech': '12', 'theta_amb': '26', 'theta_e': '34', 'a_1_saisi': '0.5', 'a_2_saisi': '0.02'},
    'no-loss-at-the-outdoor-temperature': {**HOUSE, 'theta_e': '10', 'a_1_saisi': '0', 'a_2_saisi': '0.02'},
    'very-cold-tank-without-exchanger': {**DIRECT, 'I_sr': '0', 'theta_b_moy_ech': '-10', 'theta_amb': '20', 'theta_e': '20', 'a_1_saisi': '1.6', 'a_2_saisi': '0.05', 'UA_te': '0', 'UA_ti': '0'},
    'search-from-the-outdoor-air-with-a-weak-exchanger': {**HOUSE, 'echangeur': 'with', 'I_sr': '0', 'theta_e': '-5', 'theta_amb': '18', 'theta_b_moy_ech': '40', 'A': '4', 'type_capteur': 'glazed', 'voie_capteur': 'certified',
        'eta_0_saisi': '0.8', 'a_1_saisi': '4', 'a_2_saisi': '0', 'K_theta': '1', 'UA_te': '0', 'UA_ti': '1', 'UA_hx': '10', 'P_np': '0', 'alpha_p': '0.5', 'type_regul_BS': 'temperature', 'installation': 'homes', 'I_sr_min': '200', 'Q_req_ch': '0', 'Q_req_ecs': '0'},
    'refused-loss-coefficient-below-zero': {**HOUSE, 'theta_b_moy_ech': '12', 'theta_amb': '26', 'theta_e': '34', 'a_1_saisi': '0.4', 'a_2_saisi': '0.02'},
    'refused-loss-coefficient-of-exactly-zero': {**HOUSE, 'theta_b_moy_ech': '14', 'theta_amb': '26', 'theta_e': '34', 'a_1_saisi': '0.4', 'a_2_saisi': '0.02'},
    'refused-negative-sunlight': {**HOUSE, 'I_sr': '-1'},
    'refused-no-collectors': {**HOUSE, 'A': '0'},
    'refused-efficiency-in-percent': {**HOUSE, 'eta_0_saisi': '75'},
    'refused-negative-efficiency': {**HOUSE, 'eta_0_saisi': '-0.1'},
    'refused-negative-first-loss': {**HOUSE, 'a_1_saisi': '-0.1'},
    'refused-negative-second-loss': {**HOUSE, 'a_2_saisi': '-0.001'},
    'refused-angle-factor-above-one': {**HOUSE, 'K_theta': '1.1'},
    'refused-negative-angle-factor': {**HOUSE, 'K_theta': '-0.1'},
    'refused-negative-outdoor-pipes': {**HOUSE, 'UA_te': '-1'},
    'refused-negative-indoor-pipes': {**HOUSE, 'UA_ti': '-1'},
    'refused-exchanger-that-passes-nothing': {**HOUSE, 'UA_hx': '0'},
    'refused-negative-pump': {**HOUSE, 'P_np': '-1'},
    'refused-share-of-the-pump-above-one': {**HOUSE, 'alpha_p': '1.5'},
    'refused-negative-share-of-the-pump': {**HOUSE, 'alpha_p': '-0.5'},
    'refused-limit-above-the-table': {**HOUSE, 'I_sr_min': '1501'},
    'refused-negative-limit': {**HOUSE, 'I_sr_min': '-1'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: A > 0 -> A >= 0': 'Refused either way: Eq. 1966 divides by it.',
    'domain: UA_hx > 0 -> UA_hx >= 0': 'Refused either way: theta_haut divides by it.',
}
