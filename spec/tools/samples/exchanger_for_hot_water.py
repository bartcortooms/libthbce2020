from samples import pick


def draw(rng):
    power, use = pick(rng, 10, 150), rng.choice(['one-home', 'one-home', 'several-homes'])
    flow = float(power) * 1000 / 998 / 1.163 / (35 if use == 'one-home' else 40)
    return {'P_ech_ecs': power, 'qv_prim_nom': pick(rng, 0.95 * flow + 0.02, 2.5 * flow, 3), 'Type_Application': use}


HOME = {'P_ech_ecs': '30', 'qv_prim_nom': '1.2', 'Type_Application': 'one-home'}

NAMED = {
    'exchanger-of-a-home': HOME,
    'less-flow-on-the-side-of-the-tank': {**HOME, 'qv_prim_nom': '0.7'},
    'exchanger-of-a-building': {'P_ech_ecs': '120', 'qv_prim_nom': '4', 'Type_Application': 'several-homes'},
    # 998 * 1.163 * 35 = 40623.59 W for each m³/h.
    'equal-flows': {**HOME, 'P_ech_ecs': '40.62359', 'qv_prim_nom': '1'},
    'refused-no-power': {**HOME, 'P_ech_ecs': '0'},
    'refused-no-flow': {**HOME, 'qv_prim_nom': '0'},
    'refused-too-little-flow': {**HOME, 'P_ech_ecs': '40.62359', 'qv_prim_nom': '0.875'},
}

AT_THE_LIMIT = {
    'domain: P_ech_ecs > 0 -> P_ech_ecs >= 0': 'Refused either way: the flow of the test is 0, and an equation divides by it.',
    'domain: qv_prim_nom * (theta_cons - theta_ef_nom) > qv_ecs_nom * (theta_cons - ecart_nom - theta_ef_nom) -> qv_prim_nom * (theta_cons - theta_ef_nom) >= qv_ecs_nom * (theta_cons - ecart_nom - theta_ef_nom)': 'Refused either way: the effectiveness is 1, and an equation divides by the rest.',
    'domain: qv_prim_nom > 0 -> qv_prim_nom >= 0': 'Refused either way: an equation divides by it.',
}
