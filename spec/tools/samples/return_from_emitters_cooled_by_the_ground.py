from samples import pick

FAN_COIL = {'q_eff_em': '0.4', 'theta_s_eff': '23', 'theta_r_dist_em': '23.1', 'phi_pertes_d_em': '-26', 'phi_pertes_r_em': '-23', 'W_aux_vent_em': '42'}
FLOOR = {'q_eff_em': '0.09', 'theta_s_eff': '25.3', 'theta_r_dist_em': '25.4', 'phi_pertes_d_em': '-5.6', 'phi_pertes_r_em': '-5.8', 'W_aux_vent_em': '0'}


def back(*emitters, exchanger='yes', size='1150', ground_flow='0.9', ground='13.7', leaves='18.5', arrives='18.6', around='27.4', pipe='11.6', nominal='1.07', set_value='18'):
    """Temperatures in °C, size and pipe in W/K, flows in m3/h. emitters holds the values of each emitter."""
    return {'Is_Echangeur_Intermediaire': exchanger, 'theta_d_geo_nom': str(set_value), 'UA_geo_nom': str(size), 'q_nom_geo': str(ground_flow), 'theta_r_amont': str(ground), 'theta_d_aval': str(leaves), 'theta_d_dist': str(arrives),
            'theta_amb_fr': str(around), 'UA_vc_dist': str(pipe), 'q_nom_dist': str(nominal), **{name: [one[name] for one in emitters] for name in FAN_COIL}}


def draw(rng):
    leaves, emitters, total = rng.uniform(15, 24), [], 0
    rest = rng.random() < 0.1
    for _ in range(rng.choice([1, 2, 2, 3])):
        flow = 0 if rest or rng.random() < 0.2 else round(rng.uniform(0.02, 1), 3)
        total += flow
        out = leaves + rng.uniform(1, 9)
        loss = rng.uniform(0, 60)
        emitters.append({'q_eff_em': str(flow), 'theta_s_eff': f'{out:.2f}', 'theta_r_dist_em': f'{out + rng.uniform(0, 0.4):.2f}', 'phi_pertes_d_em': f'{-loss if flow else 0:.1f}', 'phi_pertes_r_em': f'{-loss * 0.6 if flow else 0:.1f}',
                         'W_aux_vent_em': rng.choice(['0', pick(rng, 2, 60)])})
    return back(*emitters, exchanger=rng.choice(['yes', 'yes', 'yes', 'no']), size=str(rng.randint(1, 60) * 50), ground_flow=pick(rng, 0.2, 2.5, 2), ground=pick(rng, 8, 22), leaves=f'{leaves:.2f}', arrives=f'{leaves + rng.uniform(0, 0.4):.2f}',
                around=pick(rng, 14, 34), pipe=pick(rng, 0, 40), nominal=f'{total + rng.uniform(0.05, 1):.3f}', set_value=f'{min(25, max(15, leaves - 0.5)):.2f}')


AT_THE_LIMIT = {'theta_r_aval: H_eff_dist < UA_retour / 2 -> H_eff_dist <= UA_retour / 2': 'the equation gives the temperature around the pipes there'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'two-emitters': back(FAN_COIL, FLOOR),
    'one-emitter-rests': back(FAN_COIL, {**FLOOR, 'q_eff_em': '0', 'phi_pertes_d_em': '0', 'phi_pertes_r_em': '0'}),
    'all-emitters-rest': back({**FAN_COIL, 'q_eff_em': '0', 'phi_pertes_d_em': '0', 'phi_pertes_r_em': '0', 'W_aux_vent_em': '3'}),
    'refused-no-emitters': back(),
    'more-water-in-the-building': back({**FAN_COIL, 'q_eff_em': '1.5'}, FLOOR, nominal='1.8'),
    'equal-flows': back({**FAN_COIL, 'q_eff_em': '0.9'}),
    'exchanger-too-small': back(FAN_COIL, FLOOR, size='200'),
    'exchanger-of-no-size': back(FAN_COIL, FLOOR, size='0'),
    'ground-as-warm-as-the-water-that-comes-back': back({**FAN_COIL, 'theta_r_dist_em': '20'}, ground='20', pipe='0'),
    'ground-warmer-than-the-water-that-comes-back': back(FAN_COIL, FLOOR, ground='26'),
    'cold-air-around-the-shared-pipes': back({**FAN_COIL, 'q_eff_em': '0.02', 'theta_r_dist_em': '18.6'}, around='12', arrives='18.4'),
    'water-that-carries-as-much-as-half-of-the-pipe': back({**FAN_COIL, 'q_eff_em': '0.36'}, pipe='843.036'),
    'very-little-water': back({**FAN_COIL, 'q_eff_em': '0.002'}),
    'no-shared-pipes': back(FAN_COIL, FLOOR, pipe='0', arrives='18.5'),
    'without-an-exchanger': back(FAN_COIL, FLOOR, exchanger='no', leaves='18'),
    'without-an-exchanger-and-at-rest': back({**FAN_COIL, 'q_eff_em': '0', 'phi_pertes_d_em': '0', 'phi_pertes_r_em': '0'}, exchanger='no', leaves='18'),
    'all-at-the-nominal-flow': back(FAN_COIL, FLOOR, nominal='0.49'),
    'refused-negative-size': back(FAN_COIL, size='-1'),
    'refused-no-water-of-the-ground': back(FAN_COIL, ground_flow='0'),
    'refused-negative-pipe': back(FAN_COIL, pipe='-1'),
    'refused-no-nominal-flow': back({**FAN_COIL, 'q_eff_em': '0'}, nominal='0'),
    'refused-negative-flow': back(FAN_COIL, {**FLOOR, 'q_eff_em': '-0.1'}),
    'refused-more-than-the-nominal-flow': back(FAN_COIL, FLOOR, nominal='0.4'),
    'refused-negative-fan': back({**FAN_COIL, 'W_aux_vent_em': '-1'}),
}
