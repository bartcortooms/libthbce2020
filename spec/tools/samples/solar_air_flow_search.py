from samples import pick


def draw(rng):
    n = rng.randint(1, 4)
    heats = rng.random() < 0.65
    passe = rng.choice(['0', '1', '5', '12', '99', '100'])
    rest = rng.random() < 0.3
    sun = rng.random()
    ducts = rng.random() < 0.8
    low, high = (-10, 14) if heats else (14, 38)
    columns = [(rng.randint(0, 3), rng.randint(0, 2)) for _ in range(n)]
    # Near the end of a search the flow is that of the control, or almost.
    dt = pick(rng, 5.5, 25, 2) if rest else pick(rng, -15, 35, 2)
    flow = min(400, max(100, 16.043 * float(dt) - 9.091)) if rest else 0
    return {
        'passe': passe, 'mode': 'heats-the-house' if heats else 'cools-the-panels', 'T_ext': pick(rng, low, high), 'V_vent': pick(rng, 0, 9),
        'T_consigne': rng.choice(['19', '16', '7']), 'G': ['0' if sun < 0.15 else pick(rng, 20, 950, 0) for _ in range(n)],
        'n_PV': [str(a) for a, b in columns], 'n_th': [str(b if a + b else 1) for a, b in columns], 'S_PV': pick(rng, 0.8, 2), 'S_th': pick(rng, 0.8, 2.5),
        'H_col': [pick(rng, 0.5, 8) if ducts else '0' for _ in range(n)], 'H_souf': pick(rng, 0.5, 10) if ducts else '0',
        'Q_n': str(round(flow + rng.uniform(-3, 3), 2)) if rest else rng.choice(['200', pick(rng, 0.2, 400, 2), pick(rng, 60, 400, 1)]), 'dT_n': dt, 'insufflation_1': rng.choice(['0', '1'])}


# Invented numbers. Two columns, each with two photovoltaic panels and one thermal collector.
START = {
    'passe': '0', 'mode': 'heats-the-house', 'T_ext': '6', 'V_vent': '2', 'T_consigne': '19', 'G': ['600', '600'], 'n_PV': ['2', '2'], 'n_th': ['1', '1'],
    'S_PV': '1.6', 'S_th': '2', 'H_col': ['3', '4'], 'H_souf': '4', 'Q_n': '200', 'dT_n': '0', 'insufflation_1': '0'}
STEP = {**START, 'passe': '1', 'dT_n': '16'}
# No sun and no ducts: the difference is that of the outdoor air, whatever the flow, so each limit can be met exactly.
DARK = {**START, 'passe': '9', 'G': ['0', '0'], 'H_col': ['0', '0'], 'H_souf': '0'}
SUMMER = {**START, 'mode': 'cools-the-panels', 'T_ext': '30', 'G': ['900', '900']}


def rests(difference, flow, before=None, **more):
    """A step whose outdoor air gives this difference by itself, as at the end of a search."""
    return {**DARK, 'T_ext': str(round(19 + difference, 4)), 'dT_n': str(before if before is not None else difference), 'Q_n': str(flow), **more}


# Cases chosen for a reason. The name says which.
NAMED = {
    'first-step': START,
    'first-step-with-hardly-a-difference': rests(0.05, '200', before='0', passe='0'),
    'second-step': STEP,
    'later-step': {**STEP, 'passe': '4', 'Q_n': '263.5', 'dT_n': '14.8'},
    'last-step': {**STEP, 'passe': '8', 'Q_n': '241', 'dT_n': '15.6'},
    'night': {**DARK, 'Q_n': '1.5', 'dT_n': '-13'},
    'night-one-step-earlier': {**DARK, 'Q_n': '2', 'dT_n': '-13'},
    'difference-of-exactly-one-was-blowing': rests(1, '100', insufflation_1='1'),
    'difference-of-exactly-one-was-off': rests(1, '100'),
    'just-below-one-was-blowing': rests(0.99, '100', insufflation_1='1'),
    'difference-of-exactly-three': rests(3, '100'),
    'just-below-three': rests(2.99, '100'),
    'difference-of-exactly-six-point-eight': rests(6.8, '100'),
    'difference-of-ten': rests(10, '151.5'),
    'difference-of-exactly-twenty-five-and-a-half': rests(25.5, '400'),
    'just-below-twenty-five-and-a-half': rests(25.49, '399.9'),
    'flow-changes-by-exactly-one': rests(5, '102'),
    'flow-changes-by-just-less-than-one': rests(5, '101.9'),
    'temperature-changes-by-just-less-than-a-tenth': rests(5, '100', before='5.19'),
    'cooling-down-by-just-less-than-a-tenth': rests(5, '100', before='4.81'),
    'step-ninety-nine-without-an-end': {**STEP, 'passe': '99', 'Q_n': '60', 'dT_n': '2.5'},
    'step-one-hundred-without-an-end': {**STEP, 'passe': '100', 'Q_n': '60', 'dT_n': '4'},
    'step-one-hundred-that-ends': rests(5, '100', passe='100'),
    'fan-off-although-the-flow-is-near-one-hundred': rests(2.98, '100', before='3.02'),
    'strong-wind': {**STEP, 'V_vent': '9'},
    'wind-that-stops-the-gain-exactly': {**START, 'V_vent': str(round((0.2332 + 0.2256) / 0.0541, 4))},
    'columns-of-different-kinds': {**STEP, 'n_PV': ['3', '0'], 'n_th': ['0', '2'], 'G': ['600', '550']},
    'many-collectors-in-a-row': {**START, 'G': ['900'], 'n_PV': ['3'], 'n_th': ['4'], 'H_col': ['3'], 'Q_n': '400'},
    'efficiency-above-one': {**STEP, 'G': ['900'], 'n_PV': ['1'], 'n_th': ['1'], 'H_col': ['3'], 'Q_n': '900', 'dT_n': '30'},
    'summer-first-step': SUMMER,
    'summer-panels-hot': {**SUMMER, 'passe': '3', 'Q_n': '250', 'dT_n': '18'},
    'summer-panels-very-hot': {**SUMMER, 'passe': '3', 'Q_n': '390', 'dT_n': '26'},
    'summer-exactly-forty-five-degrees': {**DARK, 'mode': 'cools-the-panels', 'T_ext': '45', 'dT_n': '15', 'Q_n': '231'},
    'summer-just-above-forty-five-degrees': {**DARK, 'mode': 'cools-the-panels', 'T_ext': '45.1', 'dT_n': '15.1', 'Q_n': '233'},
    'summer-at-twenty-five-and-a-half': {**DARK, 'mode': 'cools-the-panels', 'T_ext': '55.5', 'dT_n': '25.5', 'Q_n': '400'},
    'summer-without-photovoltaic-panels': {**SUMMER, 'passe': '2', 'n_PV': ['0', '0'], 'n_th': ['2', '2'], 'dT_n': '30'},
    'summer-panels-in-one-of-two-columns': {**SUMMER, 'passe': '2', 'n_PV': ['3', '0'], 'n_th': ['1', '2'], 'dT_n': '17'},
    'refused-half-a-step': {**START, 'passe': '0.5'},
    'refused-step-one-hundred-and-one': {**STEP, 'passe': '101'},
    'refused-negative-step': {**START, 'passe': '-1'},
    'refused-no-columns': {**START, 'G': [], 'n_PV': [], 'n_th': [], 'H_col': []},
    'refused-empty-column': {**START, 'n_PV': ['2', '0'], 'n_th': ['1', '0']},
    'refused-half-a-panel': {**START, 'n_PV': ['2', '1.5']},
    'refused-half-a-collector': {**START, 'n_th': ['1', '1.5']},
    'refused-negative-panels': {**START, 'n_PV': ['2', '-1'], 'n_th': ['1', '3']},
    'refused-negative-collectors': {**START, 'n_PV': ['2', '3'], 'n_th': ['1', '-1']},
    'refused-negative-sun': {**START, 'G': ['600', '-1']},
    'refused-panel-without-area': {**START, 'S_PV': '0'},
    'refused-collector-without-area': {**START, 'S_th': '0'},
    'refused-negative-loss-of-a-column': {**START, 'H_col': ['3', '-1']},
    'refused-negative-loss': {**START, 'H_souf': '-1'},
    'refused-negative-wind': {**START, 'V_vent': '-1'},
    'refused-absolute-zero': {**START, 'T_ext': '-273'},
    'refused-flow-of-nothing': {**STEP, 'Q_n': '0'},
    'refused-half-blowing': {**STEP, 'insufflation_1': '0.5'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'atteint: abs(dT_n - dT_n1) < ecart_T -> abs(dT_n - dT_n1) <= ecart_T': 'A difference of exactly 0.1 is not exact in floating-point numbers.',
    'loi_ventil(): ecart < dT_68 -> ecart <= dT_68': 'The condition of 45 °C before it leaves only differences above 15 K.',
    'domain: T_ext + T_0 > 0 * T_0 -> T_ext + T_0 >= 0 * T_0': 'The density would then divide by zero, which is refused too.',
}
