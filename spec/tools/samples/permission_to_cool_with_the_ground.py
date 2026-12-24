from samples import pick


def installation(source='14', exchanger='yes', before='17', heating=('0', '0'), other=('0', '0'), flows=('0.6', '0.45'), set_value='18', hysteresis='1', limit='16.5', warming='3', length='86', loss='0.27', b='0.25', outdoors='31.5'):
    """Temperatures in °C, warming and hysteresis in K, flows in m3/h, length in m and its loss in W/(m.K). heating, other and flows hold one value for each emitter."""
    return {'Is_Echangeur_Intermediaire': exchanger, 'Aut_ch': list(heating), 'systeme_actif': list(other), 'theta_amont': str(source), 'dtheta_source': str(warming), 'theta_r_source_lim': str(limit), 'theta_d_geo_nom': str(set_value),
            'dtheta_hyst': str(hysteresis), 'q_nom_em': list(flows), 'L_vc_dist': str(length), 'U_vc_dist': str(loss), 'b_dist': str(b), 'theta_ext': str(outdoors), 'theta_d_aval_pc_previous': str(before)}


def draw(rng):
    count = rng.choice([1, 1, 2, 2, 3])
    value = rng.uniform(15, 25)
    return installation(source=pick(rng, 9, 24), exchanger=rng.choice(['yes', 'yes', 'no']), before=f'{value + rng.uniform(-6, 4):.1f}', heating=[rng.choice(['0'] * 8 + ['1']) for _ in range(count)],
                        other=[rng.choice(['0', '0', '0', '1']) for _ in range(count)], flows=[pick(rng, 0.1, 2, 2) for _ in range(count)], set_value=f'{value:.2f}', hysteresis=rng.choice(['1', '1', pick(rng, 0, 2)]),
                        limit=f'{value - rng.uniform(0.1, 8):.2f}', warming=rng.choice(['3', '3', pick(rng, 0, 6)]), length=str(rng.randint(0, 200)), loss=pick(rng, 0, 0.6, 2), b=rng.choice(['0', '1', pick(rng, 0, 1, 2)]),
                        outdoors=pick(rng, 12, 38))


# Cases chosen for a reason. The name says which.
NAMED = {
    'cold-ground': installation(),
    'exchanger-too-small-in-the-hour-before': installation(before='20.4'),
    'hour-before-exactly-at-the-control': installation(before='18.5'),
    'one-group-in-its-heating-season': installation(heating=('0', '1')),
    'one-group-is-heated': installation(other=('0', '1')),
    'ground-at-its-limit': installation(source='18'),
    'ground-just-below-its-limit': installation(source='17.9'),
    'ground-too-warm': installation(source='19'),
    'without-an-exchanger': installation(exchanger='no', before='20.4'),
    'without-an-exchanger-and-too-warm': installation(exchanger='no', source='22'),
    'without-an-exchanger-at-the-limit': installation(exchanger='no', source='18'),
    'pipes-among-the-rooms': installation(b='0'),
    'pipes-as-warm-as-outdoors': installation(b='1'),
    'cold-night': installation(b='1', outdoors='12'),
    'no-shared-pipes': installation(length='0'),
    'pipes-that-lose-nothing': installation(loss='0'),
    'water-that-does-not-warm': installation(warming='0'),
    'one-emitter': installation(heating=('0',), other=('0',), flows=('0.6',)),
    'lowest-set-value': installation(set_value='15', limit='14', hysteresis='0', source='12'),
    'highest-set-value': installation(set_value='25', hysteresis='2', limit='24'),
    'refused-season': installation(heating=('0', '0.5')),
    'refused-other-system': installation(other=('0', '2')),
    'refused-no-flow': installation(flows=('0.6', '0')),
    'refused-no-emitters': installation(heating=(), other=(), flows=()),
    'refused-negative-warming': installation(warming='-1'),
    'refused-set-value-too-low': installation(set_value='14.9', limit='13'),
    'refused-set-value-too-high': installation(set_value='25.1'),
    'refused-negative-hysteresis': installation(hysteresis='-0.1'),
    'refused-large-hysteresis': installation(hysteresis='2.1'),
    'lowest-limit': installation(limit='0'),
    'refused-limit-below-the-table': installation(limit='-0.1'),
    'refused-limit-at-the-set-value': installation(limit='18'),
    'refused-negative-length': installation(length='-1'),
    'refused-negative-loss': installation(loss='-0.1'),
    'refused-b-below-zero': installation(b='-0.1'),
    'refused-b-above-one': installation(b='1.1'),
    'refused-endless-pipes': installation(length='9000', loss='1'),
}
