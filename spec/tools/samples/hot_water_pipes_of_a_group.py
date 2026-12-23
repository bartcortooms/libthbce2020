from samples import pick


def draw(rng):
    n = rng.choice([1, 1, 1, 2, 3]) if rng.random() < 0.97 else 0

    def some(value):
        return [value() for _ in range(n)]

    inside = pick(rng, 15, 32)
    return {
        'Usage_number': rng.choice(['1', '2', '19']) if rng.random() < 0.6 else str(rng.randint(1, 28)),
        'theta_i': inside, 'theta_ext': inside if rng.random() < 0.05 else pick(rng, -10, 38),
        'Q_w_em': some(lambda: '0' if rng.random() < 0.2 else pick(rng, 50, 4000, 0)),
        'Q_w_em_1': some(lambda: '0' if rng.random() < 0.5 else pick(rng, 50, 4000, 0)),
        'A_gr_em': some(lambda: pick(rng, 0, 300)),
        'b_therm': some(lambda: rng.choice(['1', '0', pick(rng, 0.1, 1), '1.2'])),
        'theta_2nd_e': some(lambda: rng.choice(['53', '53', '55', '40', pick(rng, 20, 65)])),
        'D_int_2nd_e': some(lambda: rng.choice(['0.01', '0.012', '0.014', '0.016', '0.02'])),
        'delta_lvc': some(lambda: rng.choice(['0', '1'])),
        'L_vc_saisie': some(lambda: pick(rng, 0, 30)),
        'L_hvc_2nd_e': some(lambda: rng.choice(['0', pick(rng, 0.5, 12)])),
        'nb_dist_2nd_e': some(lambda: rng.choice(['1', '1', '2', '4'])),
    }


def one(usage='1', theta_i='20', theta_ext='5', **changed):
    """A group with one emitter."""
    emitter = {
        'Q_w_em': '430', 'Q_w_em_1': '0', 'A_gr_em': '100', 'b_therm': '1', 'theta_2nd_e': '53', 'D_int_2nd_e': '0.012',
        'delta_lvc': '1', 'L_vc_saisie': '7.5', 'L_hvc_2nd_e': '0', 'nb_dist_2nd_e': '1', **changed,
    }
    return {'Usage_number': usage, 'theta_i': theta_i, 'theta_ext': theta_ext, **{name: [value] for name, value in emitter.items()}}


# Cases chosen for a reason. The name says which.
NAMED = {
    'house-first-hour-with-a-draw': one(),
    'house-second-hour-with-a-draw': one(Q_w_em_1='410'),
    'house-hour-after-the-last-draw': one(Q_w_em='0', Q_w_em_1='410'),
    'house-hour-without-hot-water': one(Q_w_em='0'),
    'house-on-a-summer-evening': one(theta_i='29', theta_ext='27', Q_w_em='290', Q_w_em_1='290'),
    'house-with-the-default-length': one(delta_lvc='0', L_vc_saisie='0'),
    'house-with-pipes-outdoors': one(L_hvc_2nd_e='4'),
    'house-with-pipes-in-a-garage': one(L_hvc_2nd_e='4', b_therm='0.6'),
    'flats-with-eight-identical-networks': one('2', A_gr_em='520', nb_dist_2nd_e='8', Q_w_em='2900'),
    'flats-with-eight-networks-and-the-default-length': one('2', A_gr_em='520', nb_dist_2nd_e='8', delta_lvc='0', Q_w_em='2900'),
    'health-establishment-with-beds-and-the-default-length': one('19', A_gr_em='600', delta_lvc='0'),
    'pipes-at-55-degrees': one(theta_2nd_e='55'),
    'pipes-at-exactly-40-degrees': one(theta_2nd_e='40'),
    'pipes-colder-than-the-mixed-water': one(theta_2nd_e='38'),
    'pipes-colder-than-the-room-and-the-garage': one(theta_i='30', theta_ext='34', theta_2nd_e='28', L_hvc_2nd_e='4', b_therm='0.6'),
    'cold-water-above-40-degrees': one(Q_w_em='-20'),
    'house-with-two-water-heaters': {
        'Usage_number': '1', 'theta_i': '21', 'theta_ext': '8', 'Q_w_em': ['250', '0'], 'Q_w_em_1': ['0', '120'], 'A_gr_em': ['70', '50'],
        'b_therm': ['1', '1'], 'theta_2nd_e': ['53', '53'], 'D_int_2nd_e': ['0.012', '0.014'], 'delta_lvc': ['0', '1'],
        'L_vc_saisie': ['0', '3'], 'L_hvc_2nd_e': ['0', '2'], 'nb_dist_2nd_e': ['1', '1']},
    'group-without-hot-water': {name: [] if isinstance(value, list) else value for name, value in one().items()},
    # Both tables, row by row: the default length and the number of plugs of every other use.
    **{f'default-length-and-plugs-of-use-{n}': one(str(n), delta_lvc='0') for n in range(3, 29) if n != 19},
    'no-floor-and-no-pipe': one(A_gr_em='0', delta_lvc='0', D_int_2nd_e='0'),
    'refused-negative-area': one(A_gr_em='-1'),
    'refused-negative-diameter': one(D_int_2nd_e='-0.01'),
    'refused-negative-length': one(L_vc_saisie='-1'),
    'refused-negative-length-outside': one(L_hvc_2nd_e='-1'),
    'refused-half-a-network': one(nb_dist_2nd_e='1.5'),
    'refused-no-network': one(nb_dist_2nd_e='0'),
    'refused-indicator-of-one-half': one(delta_lvc='0.5'),
}
