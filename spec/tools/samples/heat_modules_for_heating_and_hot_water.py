from samples import pick


def draw(rng):
    n = rng.choice([1, 1, 2, 3])
    modules = rng.choice([1, 2, 4, 10])
    draws, heats = rng.random() < 0.7, rng.random() < 0.7
    leaves = round(rng.uniform(56, 85), 1)
    power = pick(rng, 1, 12)
    return {
        'id_fonction': rng.choice(['direct', 'indirect']), 'production': rng.choice(['alternate', 'simultaneous']),
        'Temps_ECS': rng.choice([pick(rng, 0.02, 0.4, 3), pick(rng, 0.02, 1, 3)]) if draws else '0', 'q_prim_ECS': pick(rng, 0.3 * modules, 1.2 * modules, 2) if draws else '0',
        'theta_in_prim': str(leaves), 'theta_out_prim_ECS': pick(rng, 15, 50) if draws else str(round(leaves - 5, 1)),
        'Mod_pertes_ds': [rng.choice(['1', '1', pick(rng, 0.05, 1, 2)]) if heats and (i == 0 or rng.random() < 0.8) else '0' for i in range(n)],
        'Q_prim_CH': pick(rng, 100, 6000 * modules, 0) if heats else '0', 'q_prim_CH': pick(rng, 0.03 * modules, 0.3 * modules, 3) if heats else '0',
        'theta_out_prim_CH': pick(rng, 22, 50) if heats else str(leaves),
        'theta_ext': pick(rng, -10, 40), 'b_therm': rng.choice(['1', '0', pick(rng, 0.1, 0.95, 2)]), 'position': rng.choice(['inside', 'inside', 'outside']),
        'Nb_mod': str(modules), 'maintien_ECS': rng.choice(['0', '1']), 'maintien_CH': rng.choice(['0', '1']),
        'q_maintien_echangeur_ECS': rng.choice(['0', pick(rng, 0.002, 0.05, 3), pick(rng, 0.002, 0.05, 3)]), 'theta_out_prim_maintien_ECS': pick(rng, 30, 55),
        'q_maintien_echangeur_CH': rng.choice(['0', pick(rng, 0.002, 0.05, 3), pick(rng, 0.002, 0.05, 3)]), 'theta_out_prim_maintien_CH': pick(rng, 25, 55),
        'dT_reseau_mixte': rng.choice(['5', '5', pick(rng, 0, 12)]),
        'ep_iso_ech_ECS': rng.choice(['0', '0.02', pick(rng, 0.005, 0.05, 3)]), 'lambda_iso_ech_ECS': pick(rng, 0.02, 0.06, 3),
        'ep_iso_ech_CH': rng.choice(['0', '0.02', pick(rng, 0.005, 0.05, 3)]), 'lambda_iso_ech_CH': pick(rng, 0.02, 0.06, 3),
        'U_ECS': pick(rng, 0.1, 0.6, 2), 'L_ECS': pick(rng, 0, 4), 'U_mixte': pick(rng, 0.1, 0.6, 2), 'L_mixte': rng.choice(['0', pick(rng, 0, 3), pick(rng, 0, 3)]),
        'U_chauffage': pick(rng, 0.1, 0.6, 2), 'L_chauffage': pick(rng, 0, 4), 'R_module': rng.choice(['0', pick(rng, 0.1, 1.5, 2)]),
        'P_aux_fct': power, 'P_aux_arret': power if rng.random() < 0.2 else pick(rng, 0, 5),
        'q_resid': rng.choice(['0', pick(rng, 0.01, 0.6, 2)]), 'q_nom': pick(rng, 0.5, 8),
        'id_circ': rng.choice(['none', 'constant-speed', 'constant-pressure', 'constant-pressure', 'reduced-pressure', 'reduced-pressure']),
    }


def flats(**changed):
    """Four flats in two groups, in a winter hour with a short draw. A list holds a value for each heating network."""
    return {
        'id_fonction': 'direct', 'production': 'alternate', 'Temps_ECS': '0.05', 'q_prim_ECS': '2.4', 'theta_in_prim': '70', 'theta_out_prim_ECS': '20',
        'Mod_pertes_ds': ['1', '1'], 'Q_prim_CH': '8000', 'q_prim_CH': '0.2', 'theta_out_prim_CH': '35', 'theta_ext': '2', 'b_therm': '0.8', 'position': 'inside',
        'Nb_mod': '4', 'maintien_ECS': '1', 'maintien_CH': '1', 'q_maintien_echangeur_ECS': '0.01', 'theta_out_prim_maintien_ECS': '45',
        'q_maintien_echangeur_CH': '0.005', 'theta_out_prim_maintien_CH': '40', 'dT_reseau_mixte': '5', 'ep_iso_ech_ECS': '0.02', 'lambda_iso_ech_ECS': '0.04',
        'ep_iso_ech_CH': '0.03', 'lambda_iso_ech_CH': '0.04', 'U_ECS': '0.3', 'L_ECS': '1', 'U_mixte': '0.25', 'L_mixte': '0.8', 'U_chauffage': '0.2', 'L_chauffage': '1.5',
        'R_module': '0.5', 'P_aux_fct': '6', 'P_aux_arret': '2', 'q_resid': '0.05', 'q_nom': '1.5', 'id_circ': 'constant-pressure', **changed,
    }


NO_DRAW = {'Temps_ECS': '0', 'q_prim_ECS': '0', 'theta_out_prim_ECS': '65'}
NO_HEATING = {'Mod_pertes_ds': ['0', '0'], 'Q_prim_CH': '0', 'q_prim_CH': '0', 'theta_out_prim_CH': '70'}
COLD = {'maintien_ECS': '0', 'maintien_CH': '0'}
BOTH = {'production': 'simultaneous'}
INDIRECT = {'id_fonction': 'indirect'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-hour-with-a-draw': flats(),
    'the-same-with-exchangers': flats(**INDIRECT),
    'draw-and-heating-at-once': flats(**BOTH),
    'draw-and-heating-at-once-with-exchangers': flats(**BOTH, **INDIRECT),
    'winter-hour-without-a-draw': flats(**NO_DRAW),
    'winter-hour-without-a-draw-with-exchangers': flats(**NO_DRAW, **INDIRECT),
    'summer-hour-with-a-draw': flats(**NO_HEATING, theta_ext='28'),
    'summer-hour-with-a-draw-with-exchangers': flats(**NO_HEATING, **INDIRECT, theta_ext='28'),
    'summer-night': flats(**NO_DRAW, **NO_HEATING, theta_ext='18'),
    'summer-night-with-exchangers': flats(**NO_DRAW, **NO_HEATING, **INDIRECT, theta_ext='18'),
    'summer-night-with-cold-modules': flats(**NO_DRAW, **NO_HEATING, **COLD),
    'summer-night-with-cold-modules-and-no-smallest-flow': flats(**NO_DRAW, **NO_HEATING, **COLD, q_resid='0'),
    'only-the-hot-water-exchanger-is-kept-warm': flats(**INDIRECT, maintien_CH='0'),
    'only-the-heating-exchanger-is-kept-warm': flats(**INDIRECT, maintien_ECS='0'),
    'only-the-heating-exchanger-is-kept-warm-on-a-summer-night': flats(**INDIRECT, **NO_DRAW, **NO_HEATING, maintien_ECS='0'),
    'winter-hour-with-cold-modules': flats(**COLD),
    'heating-for-half-the-hour-alternate': flats(Mod_pertes_ds=['0.6', '0.4'], Temps_ECS='0.2'),
    'heating-for-half-the-hour-at-once': flats(**BOTH, **INDIRECT, Mod_pertes_ds=['0.6', '0.4'], Temps_ECS='0.2'),
    'heating-shorter-than-the-draws': flats(Mod_pertes_ds=['0.2', '0'], Temps_ECS='0.3'),
    'heating-shorter-than-the-draws-at-once': flats(**BOTH, Mod_pertes_ds=['0.2', '0'], Temps_ECS='0.3'),
    'taps-open-for-the-whole-hour': flats(Temps_ECS='1'),
    'taps-open-for-the-whole-hour-at-once': flats(**BOTH, Temps_ECS='1'),
    'modules-in-an-unheated-space': flats(position='outside'),
    'modules-outdoors': flats(position='outside', b_therm='1', theta_ext='-5'),
    'modules-in-a-space-as-warm-as-the-rooms': flats(position='outside', b_therm='0'),
    'modules-in-a-very-hot-space': flats(**NO_HEATING, position='outside', b_therm='1', theta_ext='58'),
    'one-house': flats(Nb_mod='1', Mod_pertes_ds=['1'], Q_prim_CH='2500', q_prim_CH='0.06', q_prim_ECS='0.6', q_nom='0.6'),
    'no-insulation': flats(**INDIRECT, ep_iso_ech_ECS='0', ep_iso_ech_CH='0', R_module='0'),
    'no-pipes-in-the-module': flats(**INDIRECT, L_ECS='0', L_mixte='0', L_chauffage='0'),
    'only-heating-pipes-are-warm': flats(**BOTH, **NO_DRAW, **COLD, L_mixte='0'),
    'smallest-flow-above-that-of-the-modules': flats(q_resid='0.8'),
    'no-pump': flats(id_circ='none', q_nom='0'),
    'pump-of-constant-speed': flats(id_circ='constant-speed', q_nom='0'),
    'pump-that-lowers-the-pressure': flats(id_circ='reduced-pressure'),
    'flow-above-the-design-flow': flats(q_nom='0.2'),
    'no-fixed-fall': flats(**NO_DRAW, **NO_HEATING, **COLD, dT_reseau_mixte='0'),
    'direct-module-ignores-the-heating-exchanger': flats(theta_out_prim_maintien_CH='71'),
    'flows-that-do-not-cool': flats(**INDIRECT, theta_out_prim_ECS='70', theta_out_prim_CH='70', theta_out_prim_maintien_ECS='70', theta_out_prim_maintien_CH='70'),
    'pipes-that-lose-nothing-and-no-electricity': flats(**INDIRECT, U_ECS='0', U_mixte='0', U_chauffage='0', P_aux_fct='0', P_aux_arret='0'),
    'refused-no-heating-network': flats(Mod_pertes_ds=[]),
    'refused-more-than-the-hour': flats(Mod_pertes_ds=['1.1', '1']),
    'refused-less-than-no-time': flats(Mod_pertes_ds=['1', '-0.1']),
    'refused-heat-without-time': flats(Mod_pertes_ds=['0', '0']),
    'refused-cold-shared-pipes': flats(theta_in_prim='20', theta_out_prim_ECS='15', theta_out_prim_CH='18', theta_out_prim_maintien_ECS='18', theta_out_prim_maintien_CH='18'),
    'refused-heating-exchanger-that-warms-the-shared-pipes': flats(**INDIRECT, theta_out_prim_maintien_CH='71'),
    **{f'refused-{name}': flats(**{key: value}) for name, key, value in [
        ('draws-longer-than-the-hour', 'Temps_ECS', '1.01'), ('draws-shorter-than-nothing', 'Temps_ECS', '-0.1'), ('flow-of-draws-without-a-draw', 'Temps_ECS', '0'),
        ('negative-flow-of-the-draws', 'q_prim_ECS', '-1'), ('negative-flow-of-the-heating', 'q_prim_CH', '-1'), ('negative-heat', 'Q_prim_CH', '-1'),
        ('heat-without-a-flow', 'q_prim_CH', '0'), ('flow-without-heat', 'Q_prim_CH', '0'),
        ('draw-that-warms-the-shared-pipes', 'theta_out_prim_ECS', '71'), ('heating-that-warms-the-shared-pipes', 'theta_out_prim_CH', '71'),
        ('no-module', 'Nb_mod', '0'), ('half-a-module', 'Nb_mod', '1.5'), ('half-kept-warm', 'maintien_ECS', '0.5'), ('heating-half-kept-warm', 'maintien_CH', '0.5'),
        ('negative-keep-warm-flow', 'q_maintien_echangeur_ECS', '-0.01'), ('negative-keep-warm-flow-of-the-heating', 'q_maintien_echangeur_CH', '-0.01'),
        ('keep-warm-flow-that-gets-warmer', 'theta_out_prim_maintien_ECS', '71'), ('negative-fall', 'dT_reseau_mixte', '-1'), ('negative-smallest-flow', 'q_resid', '-0.1'),
        ('variable-pump-without-a-design-flow', 'q_nom', '0'), ('negative-insulation-of-the-shell', 'R_module', '-0.1'),
        ('negative-insulation', 'ep_iso_ech_ECS', '-0.01'), ('negative-insulation-of-the-heating', 'ep_iso_ech_CH', '-0.01'),
        ('no-conductivity', 'lambda_iso_ech_ECS', '0'), ('no-conductivity-of-the-heating', 'lambda_iso_ech_CH', '0'),
        ('negative-u-ecs', 'U_ECS', '-0.1'), ('negative-l-ecs', 'L_ECS', '-0.1'), ('negative-u-mixte', 'U_mixte', '-0.1'), ('negative-l-mixte', 'L_mixte', '-0.1'),
        ('negative-u-chauffage', 'U_chauffage', '-0.1'), ('negative-l-chauffage', 'L_chauffage', '-0.1'),
        ('negative-power', 'P_aux_fct', '-1'), ('negative-power-at-rest', 'P_aux_arret', '-1')]},
}

DIVIDES = 'At 0 a formula divides by it, so the hour is refused in both forms'
AT_THE_LIMIT = {
    'domain: lambda_iso_ech_ECS > 0 -> lambda_iso_ech_ECS >= 0': DIVIDES,
    'domain: lambda_iso_ech_CH > 0 -> lambda_iso_ech_CH >= 0': DIVIDES,
    'domain: q_nom > 0 -> q_nom >= 0': DIVIDES,
}
