from samples import pick

OUTLET = {'q_spec_rep_conv_pointe': '105', 'debit_de_base': 'hygiene', 'q_base_hygiene': '45', 'Qvarep_spec': '0', 'n_manual': '1', 'n_timed': '0', 'composants': 'default', 'Cdep_eval': '1'}


def home(*outlets, **changed):
    """One hour of one group, with a list of what differs from OUTLET for each outlet."""
    given = {'Usage_number': '1', 'SHAB_gr': '100', 'Cletres': 'DEF', 'pression': 'high', 'Is_surf_cond_def': '1', 'A_cond_projet': '0', 'Ratfuitevc_projet': '0', 'theta_i_fin': '19', 'omega_i_fin': '0.006', 'i_rafnoc_active': '0', 'q_rep_rafnoc': '0',
             **{name: [str({**OUTLET, **outlet}[name]) for outlet in outlets] for name in OUTLET}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    outlets = []
    for _ in range(rng.choice([1, 1, 2, 3])):
        base = pick(rng, 10, 60)
        source = rng.choice(['hygiene', 'hygiene', 'assessment'])
        # Mostly the line of Table 58 that belongs to the source of the flow, sometimes another.
        parts = ['evaluation'] * 3 + ['default'] if source == 'assessment' else ['default', 'default', 'self-regulating', 'self-regulating', 'evaluation']
        outlets.append({'q_base_hygiene': base, 'q_spec_rep_conv_pointe': rng.choice([base, pick(rng, 15, 135)]), 'debit_de_base': source,
                        'Qvarep_spec': pick(rng, 10, 60), 'n_manual': rng.choice(['0', '1', '1', '2']), 'n_timed': rng.choice(['0', '0', '1', '2']),
                        'composants': rng.choice(parts), 'Cdep_eval': pick(rng, 1, 1.3, 2)})
    return home(*outlets, Usage_number=rng.choice(['1', '1', '2']), SHAB_gr=pick(rng, 20, 200), Cletres=rng.choice(['A', 'B', 'C', 'DEF', 'DEF']), pression=rng.choice(['high', 'high', 'high', 'low']), Is_surf_cond_def=rng.choice(['0', '1', '1']),
                A_cond_projet=pick(rng, 1, 20), Ratfuitevc_projet=rng.choice(['0', '1', pick(rng, 0, 1, 2)]), theta_i_fin='19' if rng.random() < 0.2 else pick(rng, 5, 38),
                omega_i_fin=rng.choice(['0', pick(rng, 0, 0.02, 4)]), i_rafnoc_active=rng.choice(['0', '0', '0', '1']), q_rep_rafnoc=rng.choice(['0', *['-' + pick(rng, 1, 400)] * 4]))


KITCHEN = {}
BATHROOM = {'q_spec_rep_conv_pointe': '30', 'q_base_hygiene': '30'}
TOILET = {'q_spec_rep_conv_pointe': '15', 'q_base_hygiene': '15'}
# All outlets of a system that follows humidity, taken as one.
HUMIDITY = {'q_spec_rep_conv_pointe': '150', 'debit_de_base': 'assessment', 'Qvarep_spec': '48.5', 'composants': 'evaluation', 'Cdep_eval': '1.12'}
OWN = {'Is_surf_cond_def': '0', 'A_cond_projet': '7.5', 'Ratfuitevc_projet': '0.6'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'house': home(KITCHEN, BATHROOM, TOILET),
    'hours-from-an-assessment': home({'n_manual': 0, 'n_timed': '1.5'}, BATHROOM),
    'normal-flow-above-the-high-flow': home({'q_base_hygiene': 120}),
    'flat-outlet-with-a-high-flow-but-no-hours': home(KITCHEN, {'q_base_hygiene': 0, 'q_spec_rep_conv_pointe': 30, 'n_manual': 0}, Usage_number=2),
    'extra-flow': home(KITCHEN, BATHROOM, TOILET, q_rep_rafnoc=-300, i_rafnoc_active=1),
    'extra-flow-at-rest': home(KITCHEN, BATHROOM, TOILET, q_rep_rafnoc=-300),
    'extra-flow-with-own-ducts': home(KITCHEN, i_rafnoc_active=1, q_rep_rafnoc=-250, **{**OWN, 'A_cond_projet': '12.5'}),
    'extra-flow-in-a-flat': home(KITCHEN, BATHROOM, i_rafnoc_active=1, q_rep_rafnoc=-250, Usage_number=2, Cletres='A', **{**OWN, 'A_cond_projet': '12.5', 'Ratfuitevc_projet': '0.5'}),
    'extra-flow-below-the-normal-flow': home(KITCHEN, BATHROOM, i_rafnoc_active=1, q_rep_rafnoc=-20),
    'only-leaks-while-the-other-side-runs-faster': home(KITCHEN, BATHROOM, i_rafnoc_active=1),
    'extra-flow-through-terminals-that-rest-in-other-hours': home({'q_spec_rep_conv_pointe': 0, 'q_base_hygiene': 0}, i_rafnoc_active=1, q_rep_rafnoc=-200),
    'refused-half-a-status': home(KITCHEN, i_rafnoc_active='0.5'),
    'refused-extra-flow-with-the-wrong-sign': home(KITCHEN, q_rep_rafnoc=1),
    'house-with-one-outlet': home(KITCHEN),
    'house-on-a-hot-day': home(KITCHEN, BATHROOM, TOILET, theta_i_fin=31, omega_i_fin='0.012'),
    'self-regulating-outlets': home(*[{**outlet, 'composants': 'self-regulating'} for outlet in (KITCHEN, BATHROOM, TOILET)]),
    'timer-in-the-kitchen': home({'n_manual': 0, 'n_timed': 1}, BATHROOM, TOILET),
    'one-switch-for-all-outlets': home({'n_manual': 2}, {**BATHROOM, 'q_spec_rep_conv_pointe': '45', 'n_manual': 2}, {**TOILET, 'n_manual': 2}),
    'manual-and-timed-device-together': home({'n_manual': 1, 'n_timed': 1}),
    'no-device': home({'n_manual': 0}),
    'constant-flow': home(BATHROOM),
    'three-constant-flows': home(BATHROOM, TOILET, {**BATHROOM, 'composants': 'self-regulating'}),
    'flat-with-constant-flows': home(BATHROOM, TOILET, {**BATHROOM, 'composants': 'self-regulating'}, Usage_number=2, Cletres='B'),
    'constant-flows-and-own-ducts': home(BATHROOM, TOILET, Cletres='C', **OWN),
    'follows-humidity': home(HUMIDITY),
    'follows-humidity-with-28-hours': home({**HUMIDITY, 'n_manual': 2}),
    'follows-humidity-negative-normal-flow': home({**HUMIDITY, 'n_manual': 2, 'Qvarep_spec': '20'}),
    'follows-humidity-without-certified-parts': home({**HUMIDITY, 'composants': 'default'}),
    **{f'ducts-of-class-{name}': home(KITCHEN, BATHROOM, Cletres=name) for name in 'ABC'},
    'own-ducts': home(KITCHEN, BATHROOM, TOILET, Cletres='B', **OWN),
    'own-ducts-all-in-the-heated-volume': home(KITCHEN, Cletres='A', **{**OWN, 'Ratfuitevc_projet': 1}),
    'own-ducts-all-outside': home(KITCHEN, Cletres='A', **{**OWN, 'Ratfuitevc_projet': 0}),
    'no-ducts': home(KITCHEN, **{**OWN, 'A_cond_projet': 0}),
    'flat': home(KITCHEN, BATHROOM, TOILET, Usage_number=2),
    'flat-at-low-pressure': home(KITCHEN, BATHROOM, TOILET, Usage_number=2, pression='low'),
    'house-at-low-pressure': home(KITCHEN, BATHROOM, TOILET, pression='low'),
    'low-pressure-without-flow': home({'q_spec_rep_conv_pointe': 0, 'q_base_hygiene': 0}, pression='low'),
    'flat-follows-humidity': home(HUMIDITY, Usage_number=2, Cletres='A'),
    'flat-with-own-ducts': home(KITCHEN, Usage_number=2, **OWN),
    'group-without-outlets': home(),
    'outlets-without-flow': home({'q_spec_rep_conv_pointe': 0, 'q_base_hygiene': 0}),
    'group-without-area': home(KITCHEN, SHAB_gr=0),
    'high-flow-all-week': home({'n_manual': 12}),
    'dry-air': home(KITCHEN, omega_i_fin=0),
    'humidity-just-below-0': home(KITCHEN, omega_i_fin='-0.0001'),
    'excess-of-0': home({'composants': 'evaluation', 'Cdep_eval': 0}),
    'mean-flow-of-0': home({**HUMIDITY, 'Qvarep_spec': 0}),
    'refused-negative-area': home(KITCHEN, SHAB_gr=-1),
    'refused-negative-high-flow': home({'q_spec_rep_conv_pointe': -105}),
    'refused-negative-hygiene-flow': home({'q_base_hygiene': -45}),
    'refused-negative-mean-flow': home({**HUMIDITY, 'Qvarep_spec': -1}),
    'refused-negative-number-of-devices': home({'n_manual': -1}),
    'refused-negative-number-of-timers': home({'n_timed': -1}),
    'refused-more-than-a-week': home({'n_manual': 13}),
    'refused-follows-humidity-without-normal-hours': home({**HUMIDITY, 'n_manual': 12}),
    'refused-negative-excess': home({'composants': 'evaluation', 'Cdep_eval': -1}),
    'refused-negative-duct-area': home(KITCHEN, **{**OWN, 'A_cond_projet': -1}),
    'refused-share-below-0': home(KITCHEN, **{**OWN, 'Ratfuitevc_projet': '-0.1'}),
    'refused-share-above-1': home(KITCHEN, **{**OWN, 'Ratfuitevc_projet': '1.1'}),
    'refused-below-absolute-zero': home(KITCHEN, theta_i_fin=-300),
    'refused-impossible-humidity': home(KITCHEN, omega_i_fin='-0.7'),
}

AT_THE_LIMIT = {
    'domain: theta_i_fin > -T_0 -> theta_i_fin >= -T_0': 'Refused either way: the density divides by the temperature in kelvins.',
    'domain: omega_i_fin > -(M_w / M_a) -> omega_i_fin >= -(M_w / M_a)': 'Refused either way: the density divides by 0.',
    'domain: Dugd < h_week -> Dugd <= h_week': 'Refused either way: the formula of p. 332 divides by 0.',
}
