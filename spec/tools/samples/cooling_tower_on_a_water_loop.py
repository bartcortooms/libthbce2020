from samples import pick


def tower(asked, loop=26, water=21, flow=10, pumps=500, fans=900):
    return {'q_v_nom_tour': str(flow), 'P_pompes_tour': str(pumps), 'P_vent_tour': str(fans), 'theta_amont': str(loop), 'theta_es_tour': str(water), 'Q_req': str(asked)}


def draw(rng):
    return tower(rng.choice([0, rng.randint(100, 90000), rng.randint(100, 40000)]), loop=pick(rng, 18, 32, 1), water=pick(rng, 12, 30, 1), flow=pick(rng, 1, 20, 1), pumps=rng.choice([0, rng.randint(100, 3000)]),
                 fans=rng.choice([0, rng.randint(100, 4000)]))


# Cases chosen for a reason. The name says which.
NAMED = {
    'part-load': tower(20000),
    'full-load-and-heat-left': tower(80000),
    'nothing-asked': tower(0),
    'water-as-warm-as-the-loop': tower(20000, water=26),
    'water-warmer-than-the-loop': tower(20000, water=28),
    'tower-without-fans': tower(20000, fans=0),
    'tower-without-flow': tower(20000, flow=0),
    'refused-negative-flow': tower(20000, flow=-1),
    'refused-negative-pumps': tower(20000, pumps=-1),
    'refused-negative-fans': tower(20000, fans=-1),
    'refused-negative-heat': tower(-1),
}
