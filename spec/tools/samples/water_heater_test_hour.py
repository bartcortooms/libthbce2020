from samples import pick

ZERO = {n: '0' for n in ['Nbh_1', 'Q_cons_1', 't_es_1', 'W_es_1', 't_dernier_1', 'W_dernier_1', 'nb_cycle_1', 'Duree_D_1', 'P_es_1', 'Duree_E_1', 'Q_TC_1', 'W_TC_1', 'arret_E_1']}


def draw(rng):
    stage = rng.choice(['C', 'C', 'D', 'D', 'D', 'E', 'E', 'E', 'F', 'failed'])
    given = dict(ZERO)

    def some(low, high, digits=1):
        return rng.choice(['0', pick(rng, low, high, digits)])
    given.update(etape=stage, Nbh_1=rng.choice([pick(rng, 0, 12, 0), pick(rng, 44, 48.5, 2)]), Q_cons_1=some(20, 600))
    if stage != 'C':
        given.update(nb_cycle_1=str(rng.randint(0, 6)), Duree_D_1=rng.choice([str(rng.randint(0, 47)), '48']), t_es_1=str(rng.randint(1, 20)), W_es_1=some(50, 400))
        given.update(t_dernier_1=str(rng.randint(3, 40)), W_dernier_1=pick(rng, 50, 500))
    if stage in ('E', 'F'):
        given.update(P_es_1=pick(rng, 10, 60), Duree_E_1=str(rng.choice([rng.randint(0, 23), rng.randint(20, 66)])), Q_TC_1=pick(rng, 0, 12000, 0),
                     W_TC_1=pick(rng, 0, 5000, 0), arret_E_1=rng.choice(['0', '1']))
    heating = rng.random() < 0.6
    load = rng.choice(['1', pick(rng, 0.05, 0.99, 2)]) if heating else '0'
    used = pick(rng, 20, 600) if heating else '0'
    return {**given, 'Q_req': pick(rng, 50, 9000, 0) if heating else '0', 'LR': load, 'Q_cons': used, 'Q_req_ECS': some(100, 8000, 0), 'Q_cef_ECS': used}


REST = {'Q_req': '0', 'LR': '0', 'Q_cons': '0', 'Q_req_ECS': '0', 'Q_cef_ECS': '0'}
WORK = {'Q_req': '9000', 'LR': '1', 'Q_cons': '450', 'Q_req_ECS': '0', 'Q_cef_ECS': '450'}
PART = {'Q_req': '500', 'LR': '0.4', 'Q_cons': '180', 'Q_req_ECS': '0', 'Q_cef_ECS': '180'}
C = {**ZERO, 'etape': 'C', 'Nbh_1': '5', 'Q_cons_1': '440'}
D = {**ZERO, 'etape': 'D', 'Nbh_1': '6.2', 't_es_1': '10', 'W_es_1': '230', 't_dernier_1': '11', 'W_dernier_1': '225', 'nb_cycle_1': '3', 'Duree_D_1': '40', 'Q_cons_1': '230'}
E = {**ZERO, 'etape': 'E', 'Nbh_1': '6.2', 't_dernier_1': '11', 'W_dernier_1': '225', 'nb_cycle_1': '4', 'Duree_D_1': '48', 'P_es_1': '20.5', 't_es_1': '5', 'W_es_1': '0',
     'Duree_E_1': '10', 'Q_TC_1': '7000', 'W_TC_1': '2600', 'Q_cons_1': '90'}
DAY = {**E, 'Duree_E_1': '24', 'Q_TC_1': '11600', 'W_TC_1': '4100', 'arret_E_1': '1'}

NAMED = {
    'first-hour': {**ZERO, 'etape': 'C', **WORK},
    'last-hour-of-the-heating': {**C, **PART},
    'tank-is-warm': {**C, 'Q_cons_1': '180', 'Nbh_1': '5.4', **REST},
    'heating-reaches-48-hours': {**C, 'Nbh_1': '47', **WORK},
    'heating-passes-48-hours': {**C, 'Nbh_1': '47.8', **PART},
    'heating-48-hours-to-the-minute': {**C, 'Nbh_1': '47.6', **PART},
    'warm-after-48-hours': {**C, 'Nbh_1': '48', **REST},
    'first-hour-of-stage-D': {**ZERO, 'etape': 'D', 'Nbh_1': '5.4', **REST},
    'compressor-starts-in-stage-D': {**D, 'Q_cons_1': '0', 'W_es_1': '0', **PART},
    'compressor-goes-on-in-stage-D': {**D, **PART},
    'compressor-stops-in-stage-D': {**D, **REST},
    'first-stop-of-stage-D': {**D, 'nb_cycle_1': '0', 't_dernier_1': '0', 'W_dernier_1': '0', **REST},
    'sixth-stop': {**D, 'nb_cycle_1': '5', **REST},
    'end-after-six-stops': {**D, 'nb_cycle_1': '6', 't_es_1': '1', 'W_es_1': '0', 'Q_cons_1': '0', **REST},
    'end-after-48-hours': {**D, 'Duree_D_1': '48', 't_es_1': '7', 'W_es_1': '0', 'Q_cons_1': '0', **REST},
    'stop-after-48-hours-is-not-seen': {**D, 'Duree_D_1': '48', **REST},
    '47-hours-are-not-enough': {**D, 'Duree_D_1': '47', 'Q_cons_1': '0', **PART},
    'end-after-one-cycle': {**D, 'Duree_D_1': '48', 'nb_cycle_1': '1', 'Q_cons_1': '0', **REST},
    'no-cycle-in-48-hours': {**D, 'Duree_D_1': '48', 'nb_cycle_1': '0', 't_dernier_1': '0', 'W_dernier_1': '0', 't_es_1': '48', 'W_es_1': '0', 'Q_cons_1': '0', **REST},
    'first-draw': {**E, 'Duree_E_1': '0', 'Q_TC_1': '0', 'W_TC_1': '0', 'Q_cons_1': '0', **WORK, 'Q_req_ECS': '1710'},
    'stop-before-the-last-draw': {**E, 'Duree_E_1': '14', **REST, 'Q_req_ECS': '3700'},
    'stop-after-the-last-draw': {**E, 'Duree_E_1': '15', **REST},
    'hour-24': {**DAY, 'Duree_E_1': '23', **PART, 'Q_req_ECS': '30'},
    'stop-in-hour-24': {**DAY, 'Duree_E_1': '23', **REST},
    'stop-after-24-hours': {**DAY, **REST},
    'compressor-works-after-24-hours': {**DAY, **PART, 'Q_req_ECS': '30'},
    'waits-for-the-compressor': {**DAY, 'Duree_E_1': '26', 'Q_cons_1': '0', **REST},
    'stop-after-28-hours': {**DAY, 'Duree_E_1': '28', **REST},
    'no-stop-until-hour-62': {**DAY, 'Duree_E_1': '61', 'arret_E_1': '0', **WORK},
    'no-stop-until-hour-63': {**DAY, 'Duree_E_1': '62', 'arret_E_1': '0', **WORK},
    'hour-63-after-an-earlier-stop': {**DAY, 'Duree_E_1': '62', **WORK},
    'stop-in-hour-63': {**DAY, 'Duree_E_1': '62', 'arret_E_1': '0', **REST},
    'no-stop-until-hour-72': {**DAY, 'Duree_E_1': '71', 'arret_E_1': '0', **WORK},
    'test-is-over': {**DAY, 'etape': 'F', **REST},
    'test-was-given-up': {**DAY, 'etape': 'failed', **WORK},
    'no-demand-but-a-load': {**C, **PART, 'Q_req': '0'},
    'refused-negative-demand': {**C, **WORK, 'Q_req': '-1'},
    'refused-negative-draw': {**E, **WORK, 'Q_req_ECS': '-1'},
    'refused-negative-electricity': {**C, **WORK, 'Q_cons': '-1'},
    'refused-negative-electricity-before': {**C, **WORK, 'Q_cons_1': '-1'},
    'refused-negative-electricity-for-hot-water': {**C, **WORK, 'Q_cef_ECS': '-1'},
    'refused-load-above-1': {**C, **WORK, 'LR': '1.01'},
    'refused-negative-load': {**C, **WORK, 'LR': '-0.01'},
    'refused-negative-heating': {**C, **WORK, 'Nbh_1': '-1'},
    'refused-negative-cycle': {**D, **WORK, 't_es_1': '-1'},
    'refused-negative-stage-D': {**D, **WORK, 'Duree_D_1': '-1'},
    'refused-negative-stage-E': {**E, **WORK, 'Duree_E_1': '-1'},
    'refused-cycle-without-length': {**D, **WORK, 't_dernier_1': '0'},
    'refused-seven-stops': {**D, **WORK, 'nb_cycle_1': '7'},
    'refused-half-a-stop': {**D, **WORK, 'nb_cycle_1': '1.5'},
    'refused-half-a-yes': {**E, **WORK, 'arret_E_1': '0.5'},
    'refused-negative-stops': {**D, **WORK, 'nb_cycle_1': '-1'},
}
