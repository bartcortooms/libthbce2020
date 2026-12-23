from samples import pick

DEFAULT = {'a': '-0.00000095502', 'b': '0.07943663', 'c': '-407.54714'}


def draw(rng):
    n = rng.choice([1, 1, 2, 3])
    modules = rng.choice([1, 2, 4, 10, 24])
    quiet = rng.random() < 0.2
    warm = rng.random() < 0.6
    curve = DEFAULT if rng.random() < 0.5 else {
        'a': rng.choice(['0', '-0.000001', '-0.0000005', '0.0000004']), 'b': rng.choice(['0.05', '0.08', '0.1', '0.12']), 'c': rng.choice(['0', '-200', '150'])}
    same = rng.random() < 0.2
    power = pick(rng, 1, 12)
    return {
        'Q_w_2nd_e': ['0' if quiet or n > 1 and rng.random() < 0.2 else pick(rng, 30, 9000 * modules / n, 0) for _ in range(n)],
        'theta_2nd_e': [rng.choice(['53', '53', '50', pick(rng, 40, 58)]) for _ in range(n)],
        'theta_cw': pick(rng, 4, 20), 'theta_ext': pick(rng, -10, 40),
        'b_therm': rng.choice(['1', '0', pick(rng, 0.1, 0.95, 2)]), 'position': rng.choice(['inside', 'inside', 'outside']),
        'Nb_mod': str(modules), 'maintien_ECS': '1' if warm else '0',
        'id_circ': rng.choice(['none', 'constant-speed', 'constant-pressure', 'constant-pressure', 'reduced-pressure', 'reduced-pressure']),
        **curve, 'theta_in_prim_nom': pick(rng, 62, 90),
        'q_maintien_echangeur_ECS': rng.choice(['0', pick(rng, 0.002, 0.05, 3), pick(rng, 0.002, 0.05, 3)]), 'theta_out_prim_maintien': pick(rng, 30, 60),
        'ep_iso_ech_ECS': rng.choice(['0', '0.02', pick(rng, 0.005, 0.05, 3)]), 'lambda_iso_ech_ECS': pick(rng, 0.02, 0.06, 3),
        'U_ECS': pick(rng, 0.1, 0.6, 2), 'L_ECS': pick(rng, 0, 4), 'R_module': rng.choice(['0', pick(rng, 0.1, 1.5, 2)]),
        'P_aux_fct': power, 'P_aux_arret': power if same else pick(rng, 0, 5),
        'q_resid': rng.choice(['0', pick(rng, 0.01, 0.6, 2)]), 'q_nom': pick(rng, 0.5, 8),
    }


def flats(**changed):
    """Ten flats in two groups with the default exchanger. A list holds a value for each group."""
    return {
        'Q_w_2nd_e': ['6000', '3000'], 'theta_2nd_e': ['53', '53'], 'theta_cw': '10', 'theta_ext': '5', 'b_therm': '0.8', 'position': 'inside',
        'Nb_mod': '10', 'maintien_ECS': '1', 'id_circ': 'constant-pressure', **DEFAULT, 'theta_in_prim_nom': '75',
        'q_maintien_echangeur_ECS': '0.01', 'theta_out_prim_maintien': '45', 'ep_iso_ech_ECS': '0.02', 'lambda_iso_ech_ECS': '0.04',
        'U_ECS': '0.3', 'L_ECS': '1.5', 'R_module': '0.5', 'P_aux_fct': '6', 'P_aux_arret': '2', 'q_resid': '0.05', 'q_nom': '2', **changed,
    }


NO_DRAW = {'Q_w_2nd_e': ['0', '0']}
# One module warms 720 litres per hour from 10 to 40 °C with 25056 W.
EXACT = {'theta_2nd_e': ['40'], 'theta_cw': '10', 'Nb_mod': '1', 'a': '0', 'b': '0', 'c': '1000'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'ten-flats-with-exchangers-kept-warm': flats(),
    'ten-flats-with-cold-exchangers': flats(maintien_ECS='0'),
    'night-with-exchangers-kept-warm': flats(**NO_DRAW),
    'night-with-cold-exchangers': flats(**NO_DRAW, maintien_ECS='0'),
    'night-with-cold-exchangers-and-no-smallest-flow': flats(**NO_DRAW, maintien_ECS='0', q_resid='0'),
    'kept-warm-without-a-flow-at-night': flats(**NO_DRAW, q_maintien_echangeur_ECS='0', q_resid='0'),
    'night-with-hot-water-set-as-warm-as-the-shared-pipes': flats(**NO_DRAW, theta_2nd_e=['75', '75']),
    'one-house': flats(Q_w_2nd_e=['850'], theta_2nd_e=['53'], Nb_mod='1'),
    'groups-that-need-different-temperatures': flats(theta_2nd_e=['50', '55']),
    'one-group-asks-for-nothing': flats(Q_w_2nd_e=['6000', '0'], theta_2nd_e=['50', '55']),
    'modules-in-an-unheated-space': flats(position='outside'),
    'modules-outdoors': flats(position='outside', b_therm='1', theta_ext='-3'),
    'modules-in-a-space-as-warm-as-the-rooms': flats(position='outside', b_therm='0'),
    'hot-attic-and-cool-return': flats(position='outside', b_therm='1', theta_ext='48', theta_2nd_e=['40', '40'], maintien_ECS='0', a='0', b='0.12', c='1500'),
    'no-pump': flats(id_circ='none', q_nom='0'),
    'pump-of-constant-speed': flats(id_circ='constant-speed', q_nom='0'),
    'pump-that-lowers-the-pressure': flats(id_circ='reduced-pressure'),
    'more-than-the-design-flow': flats(id_circ='reduced-pressure', q_nom='0.1'),
    'smallest-flow-decides': flats(q_resid='1'),
    'smallest-flow-decides-with-cold-exchangers': flats(q_resid='1', maintien_ECS='0'),
    'no-insulation-anywhere': flats(ep_iso_ech_ECS='0', R_module='0'),
    'no-pipes-in-the-module': flats(L_ECS='0', U_ECS='0', P_aux_fct='0', P_aux_arret='0'),
    'exchanger-with-equal-differences-at-both-ends': flats(**EXACT, Q_w_2nd_e=['5000'], theta_in_prim_nom='65.056'),
    'draw-that-lasts-almost-the-hour': flats(**EXACT, Q_w_2nd_e=['25055']),
    'water-just-above-50-degrees': flats(**{**EXACT, 'c': '3000'}, Q_w_2nd_e=['5000'], theta_in_prim_nom='50.5', theta_out_prim_maintien='50.5'),
    'refused-draw-longer-than-the-hour': flats(**EXACT, Q_w_2nd_e=['25057']),
    'refused-default-exchanger-with-water-at-60-degrees': flats(theta_in_prim_nom='60'),
    'refused-hot-water-warmer-than-the-shared-pipes': flats(theta_in_prim_nom='52'),
    'refused-hot-water-as-warm-as-the-shared-pipes': flats(theta_in_prim_nom='53'),
    'refused-water-at-exactly-50-degrees': flats(**NO_DRAW, theta_in_prim_nom='50'),
    'refused-exchanger-without-exchange': flats(a='0', b='0', c='0'),
    'refused-exchanger-that-passes-heat-backwards': flats(a='0', b='0', c='-500'),
    'refused-cold-water-as-warm-as-hot-water': flats(theta_cw='53', a='0', b='0', c='1000'),
    'refused-no-network': flats(Q_w_2nd_e=[], theta_2nd_e=[]),
    'refused-negative-demand': flats(Q_w_2nd_e=['6000', '-1']),
    'refused-half-a-module': flats(Nb_mod='1.5'),
    'refused-no-module': flats(**NO_DRAW, Nb_mod='0'),
    'refused-half-kept-warm': flats(maintien_ECS='0.5'),
    'refused-negative-flow-to-keep-warm': flats(q_maintien_echangeur_ECS='-0.01'),
    'refused-return-warmer-than-the-departure': flats(theta_out_prim_maintien='76'),
    'refused-negative-smallest-flow': flats(q_resid='-0.01'),
    'refused-no-design-flow': flats(q_nom='0'),
    'refused-negative-thickness': flats(ep_iso_ech_ECS='-0.001'),
    'refused-no-conductivity': flats(lambda_iso_ech_ECS='0'),
    'refused-negative-loss-of-a-pipe': flats(U_ECS='-0.1'),
    'refused-negative-length': flats(L_ECS='-0.1'),
    'refused-negative-insulation': flats(R_module='-0.1'),
    'refused-negative-power': flats(P_aux_fct='-1'),
    'refused-negative-power-at-rest': flats(P_aux_arret='-1'),
}

AT_THE_LIMIT = {
    'domain: Temps_ECS <= one_hour -> Temps_ECS < one_hour': 'No fair case: in ordinary floating point a draw of exactly one hour can come out as 1.0000000000000002 h, by the order of the factors.',
    'ecart_log(): x <= 0 -> x < 0': 'At 0 the logarithm has no value. The evaluator takes the limit instead, which is the same 0.',
    'domain: q_nom > 0 -> q_nom >= 0': 'Refused either way: the pump of variable speed divides by it.',
    'domain: lambda_iso_ech_ECS > 0 -> lambda_iso_ech_ECS >= 0': 'Refused either way: the resistance divides by it.',
    'domain: P_ECS > 0 -> P_ECS >= 0': 'Refused either way: the time of the draws divides by it.',
    'domain: UA_HX_ECS_mod > 0 -> UA_HX_ECS_mod >= 0': 'Refused either way: DTLM divides by it.',
    'domain: dT_e > 0 -> dT_e >= 0': 'Refused either way: at 0 DTLM_max is 0 too, and DTLM is not below it.',
    'domain: DTLM < DTLM_max -> DTLM <= DTLM_max': 'Refused either way: the water would not cool, and the flow divides by how much it cools.',
}
