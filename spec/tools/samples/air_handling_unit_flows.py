from samples import pick

INLET = {'q_souffle_CH': '1200', 'q_souffle_ZN_occ': '400', 'q_souffle_ZN_inocc': '0', 'regulation': 'none', 'Crdbnr_eval': '1', 'composants': 'default', 'Cdep_eval': '1'}


def group(*terminals, **changed):
    """One side of the unit in one group, with a list of what differs from INLET for each terminal."""
    given = {'Isouf': '1', 'recyclage': 'yes', 'Cletres': 'DEF', 'Is_surf_cond_def': '1', 'A_cond_projet': '0', 'Ratfuitevc_projet': '0', 'I_vent': '1', 'q_rafnoc': '0',
             **{name: [str({**INLET, **terminal}[name]) for terminal in terminals] for name in INLET}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    terminals = []
    for _ in range(rng.choice([1, 1, 2, 3])):
        fresh = pick(rng, 50, 900)
        terminals.append({'q_souffle_CH': rng.choice([fresh, pick(rng, 900, 4000), pick(rng, 900, 4000), pick(rng, 40, 900)]), 'q_souffle_ZN_occ': fresh, 'q_souffle_ZN_inocc': rng.choice(['0', '0', pick(rng, 5, 200)]),
                          'regulation': rng.choice(['none', 'presence', 'count-or-co2', 'evaluation']), 'Crdbnr_eval': pick(rng, 0.4, 1, 2), 'composants': rng.choice(['default', 'default', 'self-regulating', 'evaluation']), 'Cdep_eval': pick(rng, 1, 1.3, 2)})
    side = rng.choice(['0', '1'])
    return group(*terminals, Isouf=side, recyclage=rng.choice(['yes', 'no']), Cletres=rng.choice(['A', 'B', 'C', 'DEF', 'DEF']), Is_surf_cond_def=rng.choice(['0', '1', '1']), A_cond_projet=pick(rng, 1, 200),
                 Ratfuitevc_projet=rng.choice(['0', '1', pick(rng, 0, 1, 2)]), I_vent=rng.choice(['0', '0', '1', '1', '0.5']), q_rafnoc=rng.choice(['0', *[('-' if side == '0' else '') + pick(rng, 1, 5000)] * 3]))


MEETING_ROOM = {'q_souffle_CH': '600', 'q_souffle_ZN_occ': '300', 'regulation': 'count-or-co2'}
OFFICES = {'q_souffle_CH': '2400', 'q_souffle_ZN_occ': '500', 'q_souffle_ZN_inocc': '60', 'regulation': 'presence', 'composants': 'self-regulating'}
ASSESSED = {'q_souffle_ZN_inocc': '80', 'regulation': 'evaluation', 'Crdbnr_eval': '0.65', 'composants': 'evaluation', 'Cdep_eval': '1.12'}
OWN = {'Is_surf_cond_def': '0', 'A_cond_projet': '90', 'Ratfuitevc_projet': '0.6'}
EMPTY = {'I_vent': '0'}
FRESH = {'recyclage': 'no'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'office-in-use': group({}, MEETING_ROOM, OFFICES),
    'office-when-empty': group({}, MEETING_ROOM, OFFICES, **EMPTY),
    'office-extract-in-use': group({}, MEETING_ROOM, OFFICES, Isouf=0),
    'office-extract-when-empty': group({}, MEETING_ROOM, OFFICES, Isouf=0, **EMPTY),
    'all-fresh-air-in-use': group({}, MEETING_ROOM, OFFICES, **FRESH),
    'all-fresh-air-when-empty': group({}, MEETING_ROOM, OFFICES, **FRESH, **EMPTY),
    'all-fresh-air-extract': group({}, MEETING_ROOM, OFFICES, Isouf=0, **FRESH),
    'neutral-flow-above-the-active-one-without-recirculated-air': group({'q_souffle_ZN_occ': 1500}, **FRESH),
    'presence': group({'regulation': 'presence'}, **FRESH),
    'co2': group({'regulation': 'count-or-co2'}, **FRESH),
    'assessed-products': group(ASSESSED, **FRESH),
    'assessed-products-when-empty': group(ASSESSED, **FRESH, **EMPTY),
    'assessed-products-with-recirculated-air': group(ASSESSED),
    'stopped-by-the-clock': group({}, MEETING_ROOM, **EMPTY),
    'stopped-by-the-clock-extract': group({}, MEETING_ROOM, Isouf=0, **EMPTY),
    'hour-that-is-partly-occupied': group(OFFICES, I_vent='0.5', **FRESH),
    'neutral-flow-as-large-as-the-active-one': group({'q_souffle_ZN_occ': 1200}),
    'neutral-flow-above-the-active-one': group({'q_souffle_ZN_occ': 1500, 'q_souffle_ZN_inocc': 1300}),
    'neutral-flow-above-the-active-one-when-empty': group({'q_souffle_ZN_occ': 1500, 'q_souffle_ZN_inocc': 1300}, **EMPTY),
    'one-inlet-above-and-the-group-below': group({'q_souffle_CH': 100}, OFFICES),
    'unit-without-an-active-flow': group({'q_souffle_CH': 0, 'q_souffle_ZN_inocc': 50}),
    'unit-without-an-active-flow-when-empty': group({'q_souffle_CH': 0, 'q_souffle_ZN_inocc': 50}, **EMPTY),
    'group-without-terminals': group(),
    'group-without-terminals-when-empty': group(Isouf=0, **EMPTY),
    **{f'ducts-of-class-{name}': group({}, OFFICES, Cletres=name) for name in 'ABC'},
    'own-ducts': group({}, OFFICES, Cletres='B', **OWN),
    'own-ducts-extract': group({}, OFFICES, Cletres='C', Isouf=0, **OWN),
    'own-ducts-in-the-heated-volume': group({}, **{**OWN, 'Ratfuitevc_projet': 1}),
    'own-ducts-outside': group({}, **{**OWN, 'Ratfuitevc_projet': 0}),
    'no-ducts': group({}, **{**OWN, 'A_cond_projet': 0}),
    'night-cooling': group(OFFICES, q_rafnoc=2000, **EMPTY),
    'night-cooling-extract': group(OFFICES, q_rafnoc=-2000, Isouf=0, **EMPTY),
    'night-cooling-while-the-clock-has-stopped-the-rest': group({}, q_rafnoc=2000, **EMPTY),
    'excess-of-0': group({'composants': 'evaluation', 'Cdep_eval': 0}),
    'refused-negative-active-flow': group({'q_souffle_CH': -1}),
    'refused-negative-neutral-flow-in-use': group({'q_souffle_ZN_occ': -1}),
    'refused-negative-neutral-flow-when-empty': group({'q_souffle_ZN_inocc': -1}),
    'refused-negative-reduction': group({'Crdbnr_eval': '-0.1'}),
    'refused-control-that-adds-air': group({'Crdbnr_eval': '1.1'}),
    'refused-negative-excess': group({'Cdep_eval': -1}),
    'refused-negative-duct-area': group({}, A_cond_projet=-1),
    'refused-share-below-0': group({}, Ratfuitevc_projet='-0.1'),
    'refused-share-above-1': group({}, Ratfuitevc_projet='1.1'),
    'refused-indicator-below-0': group({}, I_vent='-0.1'),
    'refused-indicator-above-1': group({}, I_vent='1.1'),
    'refused-extra-supply-with-the-wrong-sign': group({}, q_rafnoc=-1),
    'refused-extra-extraction-with-the-wrong-sign': group({}, q_rafnoc=1, Isouf=0),
}
