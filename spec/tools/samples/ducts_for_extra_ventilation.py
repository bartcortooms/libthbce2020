from samples import pick


def side(*terminals, **changed):
    """One side of the system in one group. Each terminal is a pair: its extra flow and its high flow."""
    given = {'Isouf': '0', 'Usage_number': '2', 'SHAB_gr': '80', 'Is_surf_cond_def': '1', 'A_cond_projet': '7.5',
             'q_spec_rafnoc': [str(extra) for extra, _ in terminals], 'q_spec_conv_pointe': [str(high) for _, high in terminals]}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    terminals = [(rng.choice(['0', *[pick(rng, 20, 400, 0)] * 6]), pick(rng, 15, 150, 0)) for _ in range(rng.choice([1, 1, 2, 3]))]
    return side(*terminals, Isouf=rng.choice(['0', '1']), Usage_number=rng.choice(['1', '2', '2']), SHAB_gr=pick(rng, 20, 200),
                Is_surf_cond_def=rng.choice(['0', '1', '1', '1']), A_cond_projet=pick(rng, 1, 25))


# Cases chosen for a reason. The name says which.
NAMED = {
    'flat-extract': side((240, 105), (90, 30)),
    'flat-supply': side((180, 60), (150, 45), Isouf=1),
    'flat-one-terminal-up-the-other-down': side((200, 60), (20, 90)),
    'flat-extra-flow-below-the-high-flow': side((50, 105), (30, 30)),
    'flat-extra-flow-equal-to-the-high-flow': side((105, 105)),
    'flat-terminal-for-extra-flow-only': side((300, 0), (0, 45)),
    'flat-with-own-ducts': side((240, 105), Is_surf_cond_def=0),
    'house-extract': side((300, 105), (100, 30), Usage_number=1, SHAB_gr=100),
    'house-supply': side((400, 120), Usage_number=1, SHAB_gr=100, Isouf=1),
    'house-with-own-ducts': side((300, 105), Usage_number=1, Is_surf_cond_def=0),
    'group-without-terminals': side(),
    'no-extra-flow': side((0, 60)),
    'no-flow-at-all': side((0, 0)),
    'own-ducts-without-area': side((240, 105), Is_surf_cond_def=0, A_cond_projet=0),
    'house-without-area': side((240, 105), Usage_number=1, SHAB_gr=0),
    'refused-negative-area': side((240, 105), SHAB_gr=-1),
    'refused-negative-extra-flow': side((-240, 105)),
    'refused-negative-high-flow': side((240, -105)),
    'refused-negative-duct-area': side((240, 105), A_cond_projet=-1),
}
