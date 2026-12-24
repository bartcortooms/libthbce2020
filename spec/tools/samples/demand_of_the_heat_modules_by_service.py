from samples import pick


def draw(rng):
    n = rng.choice([1, 2, 2, 3])
    heats, draws = rng.random() < 0.6, rng.random() < 0.7
    return {
        'Q_sys': pick(rng, 100, 30000, 0), 'theta_moy': pick(rng, 40, 80), 'C_aux_gene': pick(rng, 0, 100),
        'Q_ch_gr': [pick(rng, 50, 9000, 0) if heats and rng.random() < 0.7 else '0' for _ in range(n)],
        'Q_w_gr': [pick(rng, 50, 9000, 0) if draws and rng.random() < 0.8 else '0' for _ in range(n)],
        'A_gr': [pick(rng, 20, 900) for _ in range(n)],
        'i_relance_gr': ['1' if rng.random() < 0.2 else '0' for _ in range(n)],
    }


def flats(**changed):
    """Four flats in two groups, in a winter hour. A list holds a value for each group."""
    return {'Q_sys': '14000', 'theta_moy': '52', 'C_aux_gene': '24', 'Q_ch_gr': ['4700', '3500'], 'Q_w_gr': ['2500', '1500'], 'A_gr': ['130', '150'], 'i_relance_gr': ['0', '0'], **changed}


# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-hour-with-a-draw': flats(),
    'winter-hour-without-a-draw': flats(Q_w_gr=['0', '0'], Q_sys='9000'),
    'summer-hour-with-a-draw': flats(Q_ch_gr=['0', '0'], Q_sys='4900'),
    'summer-night': flats(Q_ch_gr=['0', '0'], Q_w_gr=['0', '0'], Q_sys='700', C_aux_gene='8'),
    'one-group-is-heated-and-the-other-washes': flats(Q_ch_gr=['4700', '0'], Q_w_gr=['0', '1500'], Q_sys='7000'),
    'one-group-asks-for-nothing': flats(Q_ch_gr=['4700', '0'], Q_w_gr=['2500', '0'], Q_sys='8000'),
    'smallest-need-for-heating': flats(Q_ch_gr=['0.001', '0'], Q_sys='4900'),
    'one-group': flats(Q_ch_gr=['4700'], Q_w_gr=['2500'], A_gr=['130'], i_relance_gr=['0']),
    'one-group-restarts': flats(i_relance_gr=['0', '1']),
    'restart-without-a-need': flats(Q_ch_gr=['0', '0'], Q_sys='4900', i_relance_gr=['1', '0']),
    'no-heat-at-all': flats(Q_ch_gr=['0', '0'], Q_w_gr=['0', '0'], Q_sys='0', C_aux_gene='0'),
    'refused-no-group': flats(Q_ch_gr=[], Q_w_gr=[], A_gr=[], i_relance_gr=[]),
    'refused-negative-heating': flats(Q_ch_gr=['4700', '-1']),
    'refused-negative-hot-water': flats(Q_w_gr=['-1', '1500']),
    'refused-no-area': flats(A_gr=['130', '0']),
    'refused-half-a-restart': flats(i_relance_gr=['0.5', '0']),
    'refused-negative-electricity': flats(C_aux_gene='-1'),
}
