from samples import pick


def draw(rng):
    size = rng.randint(1, 4)
    sun = rng.random() < 0.7

    def each(low, high, digits=1):
        return [pick(rng, low, high, digits) for _ in range(size)]
    floor = pick(rng, 5, 40)
    bare, light = each(0.3, 0.8, 2), each(0.3, 0.8, 2)
    indoors = round(rng.uniform(17, 28), 1)
    outdoors = rng.choice([round(rng.uniform(-8, 16), 1), round(rng.uniform(-8, 36), 1)])
    return {
        'A_ue': each(2, 25), 'U_ue': each(0.8, 5), 'S_we_sp': bare, 'S_we_ap': each(0, 0.3, 2), 'T_le_sp': light, 'T_le_ap': each(0, 0.3, 2),
        'Rouv_max': each(0, 0.5, 2), 'Drp_ev': each(0, 600, 0) if sun else ['0'] * size, 'Dfp_ev': each(0, 200, 0) if sun else ['0'] * size,
        'Rrp_ev': each(0, 60, 0) if sun else ['0'] * size, 'A_et': floor, 'U_et_pb': pick(rng, 0.1, 1, 2), 'Q_v_et_base': floor, 'Httf_et': pick(rng, 0, 3),
        'theta_ext': str(outdoors if outdoors != indoors else outdoors - 1), 'V_ventc': pick(rng, 0, 8), 'theta_i_eq': str(indoors), 'H_et_th_int_eq': pick(rng, 5, 60),
        'Rprot_et': rng.choice(['0', '1', pick(rng, 0, 1, 2)]), 'Rouv_et_eff': rng.choice(['0', '0', '1', pick(rng, 0, 1, 2)]), 'theta_et_previous': pick(rng, 0, 35),
    }


# A veranda of 12 m² with glass on three sides, on a sunny winter day.
WINTER = {
    'A_ue': ['12', '7', '7'], 'U_ue': ['1.8', '1.8', '1.8'], 'S_we_sp': ['0.55', '0.55', '0.55'], 'S_we_ap': ['0.2', '0.2', '0.55'],
    'T_le_sp': ['0.7', '0.7', '0.7'], 'T_le_ap': ['0.15', '0.15', '0.7'], 'Rouv_max': ['0.4', '0', '0.3'],
    'Drp_ev': ['400', '150', '0'], 'Dfp_ev': ['60', '50', '50'], 'Rrp_ev': ['20', '15', '10'],
    'A_et': '12', 'U_et_pb': '0.4', 'Q_v_et_base': '12', 'Httf_et': '1', 'theta_ext': '4', 'V_ventc': '2', 'theta_i_eq': '19', 'H_et_th_int_eq': '20',
    'Rprot_et': '0', 'Rouv_et_eff': '0', 'theta_et_previous': '12',
}
NIGHT = {**WINTER, 'Drp_ev': ['0'] * 3, 'Dfp_ev': ['0'] * 3, 'Rrp_ev': ['0'] * 3, 'theta_ext': '-2'}
SUMMER = {**WINTER, 'theta_ext': '29', 'theta_i_eq': '25', 'theta_et_previous': '31'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'sunny-winter-day': WINTER,
    'winter-night': NIGHT,
    'first-hour-of-the-year': {**NIGHT, 'theta_et_previous': '10'},
    'warmer-than-the-rooms': {**WINTER, 'theta_et_previous': '24'},
    'summer-hotter-than-outdoors': SUMMER,
    'summer-with-open-walls': {**SUMMER, 'Rouv_et_eff': '1'},
    'summer-with-closed-blinds': {**SUMMER, 'Rprot_et': '1'},
    'half-open-with-half-closed-blinds': {**SUMMER, 'theta_ext': '22', 'Rouv_et_eff': '0.5', 'Rprot_et': '0.5'},
    'open-without-wind': {**SUMMER, 'Rouv_et_eff': '1', 'V_ventc': '0'},
    'open-without-wind-or-difference': {**SUMMER, 'Rouv_et_eff': '1', 'V_ventc': '0', 'theta_ext': '31'},
    'lower-limit-of-the-factor': {**WINTER, 'theta_ext': '18.9', 'theta_et_previous': '30'},
    'slightly-warmer-outdoors': {**WINTER, 'theta_ext': '19.1', 'theta_et_previous': '30'},
    'as-warm-outdoors': {**WINTER, 'theta_ext': '19', 'theta_et_previous': '30'},
    'open-but-nothing-can-open': {**WINTER, 'Rouv_max': ['0'] * 3, 'Rouv_et_eff': '1'},
    'smallest-values-allowed': {**WINTER, 'A_ue': ['12', '0', '7'], 'U_ue': ['1.8', '0', '1.8'], 'S_we_sp': ['0', '0.55', '0.55'], 'S_we_ap': ['0', '0.2', '0.2'], 'U_et_pb': '0', 'Q_v_et_base': '0', 'Rprot_et': '0.5'},
    'largest-shares-allowed': {**WINTER, 'S_we_sp': ['1', '1', '1'], 'S_we_ap': ['1', '1', '1'], 'T_le_sp': ['1', '1', '1'], 'T_le_ap': ['1', '1', '1'], 'Rouv_max': ['1', '1', '1'], 'Rouv_et_eff': '1', 'Rprot_et': '0.5'},
    'one-wall': {k: v[:1] if isinstance(v, list) else v for k, v in WINTER.items()},
    'refused-without-walls': {k: [] if isinstance(v, list) else v for k, v in WINTER.items()},
    'refused-without-floor': {**WINTER, 'A_et': '0'},
    'refused-without-rooms': {**WINTER, 'H_et_th_int_eq': '0'},
    'refused-negative-area': {**WINTER, 'A_ue': ['12', '-1', '7']},
    'refused-solar-factor-above-1': {**WINTER, 'S_we_sp': ['0.55', '1.1', '0.55']},
    'refused-light-factor-above-1': {**WINTER, 'T_le_ap': ['0.15', '1.1', '0.7']},
    'refused-opening-above-1': {**WINTER, 'Rouv_max': ['0.4', '1.2', '0']},
    'refused-negative-sun': {**WINTER, 'Dfp_ev': ['-1', '50', '50']},
    'refused-negative-leak': {**WINTER, 'Q_v_et_base': '-1'},
    'refused-negative-wind': {**WINTER, 'V_ventc': '-1'},
    'refused-blinds-above-1': {**WINTER, 'Rprot_et': '1.1'},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'domain: sum_over(face, A_ue) > 0 -> sum_over(face, A_ue) >= 0': 'without an area Eq. 127 divides by zero, which is refused too',
    'domain: A_et > 0 -> A_et >= 0': 'without a floor Eq. 125 divides by zero, which is refused too',
}
