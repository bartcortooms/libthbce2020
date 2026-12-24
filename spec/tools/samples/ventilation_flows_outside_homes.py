from samples import pick

INLET = {'q_spec_occ': '250', 'q_spec_inocc': '0', 'regulation': 'none', 'Crdbnr_eval': '1', 'composants': 'default', 'Cdep_eval': '1'}


def group(*terminals, **changed):
    """One side of the system in one group, with a list of what differs from INLET for each terminal."""
    given = {'Isouf': '1', 'Cletres': 'DEF', 'Is_surf_cond_def': '1', 'A_cond_projet': '0', 'Ratfuitevc_projet': '0', 'I_vent': '1', 'i_rafnoc_active': '0', 'q_rafnoc': '0', 'theta_i_fin': '20', 'omega_i_fin': '0.007',
             **{name: [str({**INLET, **terminal}[name]) for terminal in terminals] for name in INLET}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    terminals = []
    for _ in range(rng.choice([1, 1, 2, 3])):
        busy = pick(rng, 15, 900)
        terminals.append({'q_spec_occ': busy, 'q_spec_inocc': rng.choice(['0', '0', busy, pick(rng, 5, 200)]), 'regulation': rng.choice(['none', 'none', 'presence', 'count-or-co2', 'evaluation']), 'Crdbnr_eval': pick(rng, 0.4, 1, 2),
                          'composants': rng.choice(['default', 'default', 'self-regulating', 'evaluation']), 'Cdep_eval': pick(rng, 1, 1.3, 2)})
    side = rng.choice(['0', '1'])
    return group(*terminals, Isouf=side, Cletres=rng.choice(['A', 'B', 'C', 'DEF', 'DEF']), Is_surf_cond_def=rng.choice(['0', '1', '1']), A_cond_projet=pick(rng, 1, 60), Ratfuitevc_projet=rng.choice(['0', '1', pick(rng, 0, 1, 2)]),
                 I_vent=rng.choice(['0', '0', '1', '1', '1', '0.5']), i_rafnoc_active=rng.choice(['0', '0', '0', '1']), q_rafnoc=rng.choice(['0', *[('-' if side == '0' else '') + pick(rng, 1, 2000)] * 4]),
                 theta_i_fin=pick(rng, 12, 32, 1), omega_i_fin=pick(rng, 0.002, 0.015, 4))


MEETING_ROOM = {'q_spec_occ': '180', 'regulation': 'count-or-co2'}
OFFICES = {'q_spec_occ': '400', 'q_spec_inocc': '40', 'regulation': 'presence', 'composants': 'self-regulating'}
TOILETS = {'q_spec_occ': '90', 'q_spec_inocc': '90'}
ASSESSED = {'q_spec_occ': '300', 'q_spec_inocc': '30', 'regulation': 'evaluation', 'Crdbnr_eval': '0.65', 'composants': 'evaluation', 'Cdep_eval': '1.12'}
OWN = {'Is_surf_cond_def': '0', 'A_cond_projet': '18', 'Ratfuitevc_projet': '0.6'}
EMPTY = {'I_vent': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'office-in-use': group({}, MEETING_ROOM, OFFICES),
    'office-when-empty': group({}, MEETING_ROOM, OFFICES, **EMPTY),
    'office-extract-in-use': group({}, MEETING_ROOM, OFFICES, Isouf=0),
    'office-extract-when-empty': group({}, MEETING_ROOM, OFFICES, Isouf=0, **EMPTY),
    'toilets': group(TOILETS, Isouf=0),
    'toilets-when-empty': group(TOILETS, Isouf=0, **EMPTY),
    'constant-flow': group(TOILETS),
    'stopped-by-the-clock': group({}, MEETING_ROOM, **EMPTY),
    'stopped-by-the-clock-extract': group({}, MEETING_ROOM, Isouf=0, **EMPTY),
    'presence': group({'regulation': 'presence'}),
    'co2': group({'regulation': 'count-or-co2'}),
    'assessed-products': group(ASSESSED),
    'assessed-products-when-empty': group(ASSESSED, **EMPTY),
    'shop-in-an-hour-that-is-partly-occupied': group(OFFICES, I_vent='0.5'),
    'more-air-when-empty': group({'q_spec_occ': 100, 'q_spec_inocc': 110}, **EMPTY),
    **{f'ducts-of-class-{name}': group({}, OFFICES, Cletres=name) for name in 'ABC'},
    'own-ducts': group({}, OFFICES, Cletres='B', **OWN),
    'own-ducts-extract': group({}, OFFICES, Cletres='C', Isouf=0, **OWN),
    'own-ducts-when-empty': group({}, OFFICES, Cletres='A', **OWN, **EMPTY),
    'own-ducts-in-the-heated-volume': group({}, **{**OWN, 'Ratfuitevc_projet': 1}),
    'own-ducts-outside': group({}, **{**OWN, 'Ratfuitevc_projet': 0}),
    'no-ducts': group({}, **{**OWN, 'A_cond_projet': 0}),
    'group-without-terminals': group(),
    'terminal-without-flow': group({'q_spec_occ': 0}, OFFICES),
    'night-cooling': group(OFFICES, i_rafnoc_active=1, q_rafnoc=1200, **EMPTY),
    'night-cooling-extract': group(OFFICES, i_rafnoc_active=1, q_rafnoc=-1200, Isouf=0, **EMPTY),
    'night-cooling-while-the-clock-has-stopped-the-rest': group({}, i_rafnoc_active=1, q_rafnoc=1200, **EMPTY),
    'night-cooling-extract-while-the-clock-has-stopped-the-rest': group({}, i_rafnoc_active=1, q_rafnoc=-1200, Isouf=0, **EMPTY),
    'extra-flow-in-use-below-the-ordinary-flow': group(OFFICES, i_rafnoc_active=1, q_rafnoc=100),
    'extra-flow-below-the-ordinary-flow-extract': group(OFFICES, i_rafnoc_active=1, q_rafnoc=-100, Isouf=0),
    'only-leaks-while-the-other-side-runs-faster': group(OFFICES, i_rafnoc_active=1),
    'extra-flow-at-rest': group(OFFICES, q_rafnoc=1200),
    'warm-humid-rooms': group(TOILETS, Isouf=0, theta_i_fin=31, omega_i_fin='0.018'),
    'dry-cold-rooms': group(TOILETS, Isouf=0, theta_i_fin=8, omega_i_fin='-0.0001'),
    'excess-of-0': group({'composants': 'evaluation', 'Cdep_eval': 0}),
    'control-that-stops-the-flow': group({'regulation': 'evaluation', 'Crdbnr_eval': 0}),
    'refused-negative-flow-in-use': group({'q_spec_occ': -1}),
    'refused-negative-flow-when-empty': group({'q_spec_inocc': -1}),
    'refused-negative-reduction': group({'Crdbnr_eval': '-0.1'}),
    'refused-control-that-adds-air': group({'Crdbnr_eval': '1.1'}),
    'refused-negative-excess': group({'Cdep_eval': -1}),
    'refused-negative-duct-area': group({}, A_cond_projet=-1),
    'refused-share-below-0': group({}, Ratfuitevc_projet='-0.1'),
    'refused-share-above-1': group({}, Ratfuitevc_projet='1.1'),
    'refused-indicator-below-0': group({}, I_vent='-0.1'),
    'refused-indicator-above-1': group({}, I_vent='1.1'),
    'refused-half-a-status': group({}, i_rafnoc_active='0.5'),
    'refused-extra-supply-with-the-wrong-sign': group({}, q_rafnoc=-1),
    'refused-extra-extraction-with-the-wrong-sign': group({}, q_rafnoc=1, Isouf=0),
    'refused-absolute-zero': group({}, theta_i_fin=-273),
    'refused-humidity-far-below-0': group({}, omega_i_fin='-0.7'),
}
