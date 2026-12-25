from samples import pick

PER = {'window': ['A_w', 'U_w', 'S_w', 'S_ws', 'TL_w', 'TL_ws'], 'pane': ['A_g', 'U_g', 'S_g', 'S_gs', 'TL_g', 'TL_gs'], 'panel': ['A_p', 'U_p', 'alpha_ep'], 'sheet': ['A_t', 'U_t', 'S_t', 'TL_t'],
       'profile': ['l_mt', 'node', 'psi_mt', 'alpha_e_mt'], 'pane_edge': ['l_g', 'psi_g'], 'panel_edge': ['l_p', 'psi_p'], 'window_edge': ['l_mtf', 'psi_mtf']}


def wall(area, h_e='25', **parts):
    """A wall from its parts. A kind that is not named is absent."""
    given = {'A_ue': area, 'h_e': h_e}
    for kind, names in PER.items():
        given.update({name: [part[at] for part in parts.get(kind, [])] for at, name in enumerate(names)})
    return given


def draw(rng):
    if rng.random() < 0.05:   # a window alone
        return wall('4', window=[['4', pick(rng, 1, 3), *(pick(rng, 0, 0.7, 2) for _ in range(4))]])
    if rng.random() < 0.05:   # opaque and white
        return wall('6', panel=[['4', pick(rng, 0.3, 2), '0']], profile=[[pick(rng, 1, 5), 'plain', pick(rng, 0.1, 1, 2), '0']])
    blind = rng.random() < 0.7

    def shares():
        sun, light = pick(rng, 0, 0.7, 2), pick(rng, 0, 0.8, 2)
        return [sun, pick(rng, 0, 0.3, 2) if blind else sun, light, pick(rng, 0, 0.3, 2) if blind else light]

    def some(make, high=3):
        return [make() for _ in range(rng.randint(0, high))]
    return wall(
        pick(rng, 18, 40), rng.choice(['25', '25', pick(rng, 10, 30)]),
        window=some(lambda: [pick(rng, 0.5, 2.5), pick(rng, 1, 3), *shares()]), pane=some(lambda: [pick(rng, 0.5, 2), pick(rng, 0.8, 3), *shares()]),
        panel=some(lambda: [pick(rng, 0.2, 1.5), pick(rng, 0.3, 2), rng.choice(['0.6', pick(rng, 0, 1)])], 2), sheet=some(lambda: [pick(rng, 0.5, 2), pick(rng, 1, 3), pick(rng, 0, 0.8, 2), pick(rng, 0, 0.8, 2)], 2),
        profile=some(lambda: [pick(rng, 1, 5), rng.choice(['corner', 'plain']), pick(rng, 0, 1.2, 2), rng.choice(['0.6', pick(rng, 0, 1)])], 4),
        pane_edge=some(lambda: [pick(rng, 1, 6), pick(rng, 0, 0.2, 2)]), panel_edge=some(lambda: [pick(rng, 1, 6), pick(rng, -0.02, 0.2, 2)]), window_edge=some(lambda: [pick(rng, 1, 6), rng.choice(['0.05', '0.15', '0.3'])]))


# The front: two sliding windows with a post between them, a corner post on each side and the beam above.
WINDOW = ['4', '1.5', '0.4', '0.1', '0.5', '0.05']
FRONT = {'window': [WINDOW, WINDOW], 'profile': [['2', 'plain', '0.25', '0.6'], ['2.5', 'corner', '0.4', '0.6'], ['2.5', 'corner', '0.4', '0.6'], ['4', 'corner', '0.5', '0.6']],
         'window_edge': [['2', '0.05'], ['2', '0.05'], ['2', '0.15'], ['2', '0.15'], ['4', '0.15']]}
# The roof: panes and polycarbonate between rafters, an opaque strip, the beam below and a profile against the house.
ROOF = {'pane': [['5', '1.6', '0.5', '0.2', '0.7', '0.1']], 'panel': [['2', '0.5', '0.6']], 'sheet': [['4', '2.4', '0.595', '0.51']],
        'profile': [['3', 'plain', '0.3', '0.6'], ['3', 'plain', '0.3', '0.6'], ['4', 'corner', '0.5', '0.6'], ['4', 'plain', '0.4', '0.6']], 'pane_edge': [['9', '0.08']], 'panel_edge': [['6', '0.05']]}
ALONE = {'window': [['4', '1.5', '0.4', '0.1', '0.5', '0.05']]}

EIGHT = {'window': [['1.0001', *WINDOW[1:]]] * 2, 'pane': [['1.0001', *WINDOW[1:]]] * 2, 'panel': [['1.0001', '0.5', '0.6']] * 2, 'sheet': [['1.0001', '2.4', '0.595', '0.51']] * 2}


def with_part(parts, kind, at, value, area='12', **more):
    """The same wall with one number of its first part of that kind changed."""
    first = [*parts[kind][0]]
    first[at] = value
    return wall(area, **more, **{**parts, kind: [first, *parts[kind][1:]]})


# Cases chosen for a reason. The name says which.
NAMED = {
    'front-with-two-windows': wall('10', **FRONT),
    'roof-with-every-other-filling': wall('12', **ROOF),
    'everything-at-once': wall('25', **{**FRONT, **ROOF, 'profile': FRONT['profile'] + ROOF['profile']}),
    'front-without-a-blind': wall('10', **{**FRONT, 'window': [['4', '1.5', '0.4', '0.4', '0.5', '0.5']] * 2}),
    'other-colours-and-surface': wall('12', '20', **{**ROOF, 'panel': [['2', '0.5', '0.9']], 'profile': [['3', 'plain', '0.3', '0.2'], ['4', 'corner', '0.5', '0.9']]}),
    'window-that-fills-the-wall': wall('4', **ALONE),
    'opaque-white-wall': wall('3', panel=[['2', '0.5', '0']], profile=[['4', 'plain', '0.3', '0']]),
    'frame-only': wall('2', profile=[['5', 'corner', '0.4', '0.6']]),
    'nothing-in-the-wall': wall('2'),
    'edges-that-save-all-heat': wall('5', window=[['4', '1.5', '0.4', '0.1', '0.5', '0.05']], window_edge=[['4', '-1.5']]),
    'every-share-0': wall('10', window=[['4', '0', '0', '0', '0', '0']], pane=[['3', '0', '0', '0', '0', '0']], panel=[['1', '0', '0']], sheet=[['1', '0', '0', '0']]),
    'every-share-1': wall('10', window=[['4', '1', '1', '1', '1', '1']], pane=[['3', '1', '1', '1', '1', '1']], panel=[['1', '1', '1']], sheet=[['1', '1', '1', '1']], profile=[['1', 'plain', '0.5', '1']]),
    'all-sun-enters': wall('4', window=[['4', '1', '1', '1', '1', '1']]),
    'fillings-without-area': wall('2', window=[['0', '1', '0.5', '0.1', '0.5', '0.1']], pane=[['0', '1', '0.5', '0.1', '0.5', '0.1']], panel=[['0', '1', '0.6']], sheet=[['0', '1', '0.5', '0.5']]),
    'lengths-of-0': wall('12', **{**ROOF, 'profile': [['0', 'plain', '0', '0.6']], 'pane_edge': [['0', '0.08']], 'panel_edge': [['0', '0.05']], 'window_edge': [['0', '0.05']]}),
    # Two panes of 1.00005 m² in 2.0001 m², and eight fillings that are all rounded up by half a step.
    'panes-rounded-to-more-than-the-wall': wall('2.0001', pane=[['1.0001', *WINDOW[1:]]] * 2),
    'eight-fillings-rounded-up': wall('8.0004', **EIGHT),
    'refused-more-than-rounding-explains': wall('8.0003', **EIGHT),
    'refused-one-filling-more-than-rounding-explains': wall('3.9998', **ALONE),
    'refused-more-light-than-falls': wall('2.0001', window=[['1.0001', '1', '0.5', '0.5', '1', '0.9']] * 2),
    'refused-more-light-than-falls-with-blinds': wall('2.0001', window=[['1.0001', '1', '0.5', '0.5', '0.9', '1']] * 2),
    'refused-without-area': wall('0'),
    'refused-fillings-larger-than-the-wall': wall('3.9', **ALONE),
    'refused-negative-transmittance-of-the-wall': wall('5', **ALONE, window_edge=[['4', '-1.6']]),
    'refused-more-sun-than-falls': wall('4', window=[['4', '1', '1', '0.9', '1', '1']], profile=[['1', 'plain', '0.5', '1']]),
    'refused-more-sun-than-falls-with-blinds': wall('4', window=[['4', '1', '0.9', '1', '1', '1']], profile=[['1', 'plain', '0.5', '1']]),
    'refused-without-exchange-outside': wall('12', '0', **ROOF),
    'refused-negative-window': with_part(FRONT, 'window', 0, '-1'),
    'refused-negative-pane': with_part(ROOF, 'pane', 0, '-1'),
    'refused-negative-panel': with_part(ROOF, 'panel', 0, '-1'),
    'refused-negative-sheet': with_part(ROOF, 'sheet', 0, '-1'),
    'refused-negative-length-of-a-profile': with_part(ROOF, 'profile', 0, '-1'),
    'refused-negative-profile': with_part(ROOF, 'profile', 2, '-0.1'),
    'refused-negative-edge-of-a-pane': with_part(ROOF, 'pane_edge', 0, '-1'),
    'refused-negative-edge-of-a-panel': with_part(ROOF, 'panel_edge', 0, '-1'),
    'refused-negative-edge-of-a-window': with_part(FRONT, 'window_edge', 0, '-1'),
    **{f'refused-negative-transmittance-of-a-{kind}': with_part(parts, kind, 1, '-0.1') for kind, parts in (('window', FRONT), ('pane', ROOF), ('panel', ROOF), ('sheet', ROOF))},
    **{f'refused-{kind}-{name.replace("_", "-").lower()}-{word}': with_part(parts, kind, PER[kind].index(name), value)
       for kind, parts, names in (('window', FRONT, PER['window'][2:]), ('pane', ROOF, PER['pane'][2:]), ('panel', ROOF, ['alpha_ep']), ('sheet', ROOF, ['S_t', 'TL_t']), ('profile', ROOF, ['alpha_e_mt']))
       for name in names for word, value in (('below-0', '-0.1'), ('above-1', '1.1'))},
}

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    'domain: h_e > 0 -> h_e >= 0': 'the formulas divide by h_e, so 0 is refused too',
    'domain: A_ue > 0 -> A_ue >= 0': 'every result divides by A_ue, so 0 is refused too',
    'domain: sum_over(window, A_w) + sum_over(pane, A_g) + sum_over(panel, A_p) + sum_over(sheet, A_t) <= A_ue + (count(window) + count(pane) + count(panel) + count(sheet) + 1) * half_step -> sum_over(window, A_w) + sum_over(pane, A_g) + sum_over(panel, A_p) + sum_over(sheet, A_t) < A_ue + (count(window) + count(pane) + count(panel) + count(sheet) + 1) * half_step':
        'The margin is there for rounding. A half step is no exact binary number, so ordinary numbers can fall on either side of its end.',
}
