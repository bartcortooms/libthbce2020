KINDS = ('cons_ch', 'cons_fr', 'C1_fr', 'C2_fr', 'C3_fr')


def hours(*lines):
    """Each line is one hour: 'empty', or the five gaps. A gap above 0 is an hour of discomfort."""
    given = {}
    for i, kind in enumerate(KINDS):
        given[f'i_inconf_{kind}'] = [-1 if line == 'empty' else int(float(line[i]) > 0) for line in lines]
        given[f'dtheta_op_inc_{kind}'] = ['0' if line == 'empty' else str(line[i]) for line in lines]
    return given


def draw(rng):
    lines = []
    for _ in range(rng.randint(1, 12)):
        kind = rng.choice(('empty', 'cold', 'fine', 'warm', 'warm'))
        if kind == 'warm':
            top = rng.randint(1, 60)
            gaps = [top, *(max(0, top - rng.randint(1, 20) * k) for k in (1, 2, 3))]
            gaps = sorted(gaps, reverse=True)
            lines.append(['0', *(str(g / 10) for g in gaps)])
        else:
            lines.append('empty' if kind == 'empty' else [str(rng.randint(1, 90) / 10) if kind == 'cold' else '0', '0', '0', '0', '0'])
    return hours(*lines)


COLD, WARM = ['2.5', 0, 0, 0, 0], [0, '3', '2', '1.5', '1']
# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'one-of-each': hours(COLD, WARM, [0, 0, 0, 0, 0], 'empty'),
    'warm-in-the-first-category-only': hours([0, '1.2', '0.4', 0, 0], [0, '0.6', 0, 0, 0], [0, '2', '1.1', '0.3', 0]),
    'nobody-there': hours('empty', 'empty'),
    'refused-indicator-of-two': {**hours(COLD), 'i_inconf_cons_ch': [2]},
    'refused-half-an-indicator': {**hours(WARM), 'i_inconf_C2_fr': ['0.5']},
    **{f'refused-gap-without-discomfort-{kind.lower().replace("_", "-")}': {**hours('empty'), f'dtheta_op_inc_{kind}': ['1']} for kind in KINDS},
    **{f'refused-negative-gap-{kind.lower().replace("_", "-")}': {**hours(WARM), f'dtheta_op_inc_{kind}': ['-0.1']} for kind in KINDS},
}
