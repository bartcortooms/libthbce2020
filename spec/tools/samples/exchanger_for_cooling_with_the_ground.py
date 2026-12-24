from samples import pick


def ground(demand, building='17.5', source='14', exchanger='yes', together='base-and-complement', flow='3', difference='5', source_flow='3', warming='4', limit='18', size='3000', pump='0', pumps='150', number='1'):
    """demand in Wh, temperatures in °C (means of in and out), flows in m3/h, size in W/K, pump and pumps in W."""
    return {'Is_Echangeur_Intermediaire': exchanger, 'Type_Association': together, 'Q_req': str(demand), 'theta_aval': str(building), 'theta_amont': str(source), 'W_aux_am': str(pumps),
            'q_v_aval_nom': str(flow), 'dtheta_aval': str(difference), 'q_v_amont_nom': str(source_flow), 'dtheta_amont': str(warming), 'theta_r_source_lim': str(limit), 'UA_geo_nom': str(size), 'P_cprim_nom': str(pump), 'R_dim': str(number)}


def draw(rng):
    flow = rng.uniform(0.5, 12)
    source_flow = flow * rng.uniform(0.4, 2)
    difference = rng.uniform(2, 8)
    return ground(rng.choice([0, 1, 1, 1, 1, 1, 1, 1]) * rng.randint(100, int(flow * 1163 * difference * 1.3)), building=pick(rng, 12, 22), source=pick(rng, 9, 20), exchanger=rng.choice(['yes', 'yes', 'no']),
                  together=rng.choice(['base-and-complement', 'alternating']), flow=f'{flow:.2f}', difference=f'{difference:.1f}', source_flow=f'{source_flow:.2f}', warming=pick(rng, 0, 8), limit=pick(rng, 12, 22),
                  size=str(rng.randint(2, 120) * 100), pump=rng.choice(['0', str(rng.randint(10, 200))]), pumps=rng.choice(['0', str(rng.randint(20, 400))]), number=rng.choice(['1', '1', '1', '2', '3']))


# With water of the same temperature on both sides the exchanger gives nothing, whatever Is_On says.
AT_THE_LIMIT = {
    'Is_On: theta_r_amont < theta_r_aval -> theta_r_amont <= theta_r_aval': 'the power is 0 then in both forms',
    'domain: q_v_aval_nom > 0 -> q_v_aval_nom >= 0': 'the equations divide by it',
    'domain: q_v_amont_nom > 0 -> q_v_amont_nom >= 0': 'the equations divide by it',
    'domain: dtheta_aval > 0 -> dtheta_aval >= 0': 'the equations divide by it',
}

# Cases chosen for a reason. The name says which.
NAMED = {
    'part-of-the-cold': ground(16000, pump=60),
    'all-of-the-cold': ground(4000, pump=60),
    'equal-flows': ground(17458, flow=5, source_flow=3, size=4000),
    'both-flows-nominal': ground(99999, size=4000, pump=60),
    'more-water-in-the-building': ground(40000, flow=8, source_flow=3),
    'more-water-in-the-ground': ground(9000, flow=2, source_flow=6),
    'alternating-and-enough': ground(4000, together='alternating', pump=60),
    'alternating-and-not-enough': ground(16000, together='alternating', pump=60),
    'ground-at-its-limit': ground(4000, source=20, building=24, limit=18, pump=60),
    'ground-just-below-its-limit': ground(4000, source='19.9', building=24, limit=18, pump=60),
    'ground-as-warm-as-the-water-that-comes-back': ground(4000, source=17, building='12.5', limit=20, pump=60),
    'ground-warmer-than-the-water-that-comes-back': ground(4000, source=18, building='12.5', limit=20, pump=60),
    'without-an-exchanger': ground(16000, exchanger='no', pump=60),
    'without-an-exchanger-and-a-cold-source': ground(8000, exchanger='no', source=11),
    'without-an-exchanger-alternating': ground(16000, exchanger='no', together='alternating'),
    'without-an-exchanger-alternating-and-enough': ground(8000, exchanger='no', together='alternating', source=11),
    'without-an-exchanger-and-too-warm': ground(8000, exchanger='no', source=21, building=24),
    'no-demand': ground(0, pump=60),
    'no-electricity-at-all': ground(4000, pumps=0),
    'exchanger-of-no-size': ground(4000, size=0, pump=60),
    'water-of-the-ground-that-does-not-warm': ground(4000, warming=0),
    'limit-at-the-top-of-the-table': ground(4000, source=20, building=24, limit=25),
    'limit-at-the-bottom-of-the-table': ground(4000, limit=0, pump=60),
    'two-equal-exchangers': ground(30000, pump=60, number=2),
    'ground-only-just-colder-than-the-water-that-comes-back': ground(4000, source=16, building='12.5', limit=20, pump=60),
    'only-its-own-pump': ground(4000, pump=60, pumps=0),
    'little-demand-and-much-water-in-the-building': ground(3000, flow=8, source_flow=3),
    'without-an-exchanger-and-more-water-in-the-building': ground(9000, exchanger='no', flow=5, source_flow=3, source=11),
    'refused-no-exchangers': ground(4000, number=0),
    'refused-one-and-a-half-exchangers': ground(4000, number='1.5'),
    'refused-negative-demand': ground(-100),
    'refused-no-difference': ground(4000, difference=0),
    'refused-large-difference': ground(4000, difference='8.1'),
    'refused-negative-warming': ground(4000, warming=-1),
    'refused-large-warming': ground(4000, warming='8.1'),
    'refused-no-flow': ground(4000, flow=0),
    'refused-no-flow-from-the-ground': ground(4000, source_flow=0),
    'refused-limit-below-zero': ground(4000, limit=-1),
    'refused-limit-too-high': ground(4000, limit=26),
    'refused-negative-size': ground(4000, size=-1),
    'refused-negative-pump': ground(4000, pump=-1),
    'refused-negative-pumps-of-the-source': ground(4000, pumps=-1),
}
