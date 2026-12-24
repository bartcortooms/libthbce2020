from samples import pick

SERVICES = {'heating': ['ch'], 'cooling': ['fr'], 'hot-water': ['ecs'], 'heating-and-hot-water': ['ch', 'ecs']}


def draw(rng):
    function = rng.choice(list(SERVICES) + ['heating-and-hot-water', 'hot-water'])
    service = rng.choice(['heating', 'hot-water']) if function == 'heating-and-hot-water' else function
    power = pick(rng, 2000, 40000, 0)
    following = [str(round(float(power) * rng.uniform(0.2, 1)))] if rng.random() < 0.7 else []
    number = rng.choice(['1', '1', '1', '2', '3'])
    limit = float(number) * float(following[0]) if following else 0
    given = {
        'id_fonction': service,
        'id_fougen': function,
        'id_hivernal': rng.choice(['all-year', 'winter', 'winter', 'summer', 'summer']),
        'rang': rng.choice(['1', '2', '2', '3']),
        'R_dim': number,
        'P_ngen': power,
        'R_dim_suivant': [rng.choice(['1', '1', '2']) for _ in following],
        'P_ngen_suivant': following,
        'Aut_ch': rng.choice(['0', '1', '1']),
        'Aut_fr': rng.choice(['0', '1', '1']),
        'id_encl': rng.choice(['0', '1', '1', '1']),
        'IMOIS': str(rng.randint(1, 12)),
        'R_fonctecs': rng.choice(['0', '1', pick(rng, 0, 1, 2)]),
        'N_basculement_1': str(rng.choice([0, 0, 1, 2, 19, 20, rng.randint(0, 20)])),
    }
    for name in ('ch', 'ecs', 'fr'):
        asked = '0'
        if name in SERVICES[function]:
            share = limit / len(SERVICES[function])
            asked = rng.choice(['0', str(round(share)), pick(rng, 0, max(share, 1)), pick(rng, share, share + float(power))])
        given[f'Q_req_tot_ar_{name}'] = asked
        given[f'Q_rest_prec_{name}'] = rng.choice(['0', asked, str(round(float(asked) * rng.random(), 1))])
    return given


ONE = {
    'id_fonction': 'heating', 'id_fougen': 'heating', 'id_hivernal': 'all-year', 'rang': '1', 'R_dim': '1', 'P_ngen': '30000', 'R_dim_suivant': ['1'], 'P_ngen_suivant': ['20000'],
    'Aut_ch': '1', 'Aut_fr': '0', 'id_encl': '0', 'IMOIS': '1', 'Q_req_tot_ar_ch': '25000', 'Q_req_tot_ar_ecs': '0', 'Q_req_tot_ar_fr': '0',
    'Q_rest_prec_ch': '0', 'Q_rest_prec_ecs': '0', 'Q_rest_prec_fr': '0', 'R_fonctecs': '0', 'N_basculement_1': '0',
}
MILD = {**ONE, 'Q_req_tot_ar_ch': '15000'}
LAST = {**ONE, 'rang': '3', 'P_ngen': '10000', 'R_dim_suivant': [], 'P_ngen_suivant': [], 'Q_req_tot_ar_ch': '38000', 'Q_rest_prec_ch': '8000'}
BOTH = {**ONE, 'id_fougen': 'heating-and-hot-water', 'id_encl': '1', 'Q_req_tot_ar_ch': '12000', 'Q_req_tot_ar_ecs': '9000'}
WATER = {**ONE, 'id_fonction': 'hot-water', 'id_fougen': 'hot-water', 'Aut_ch': '0', 'id_encl': '1', 'Q_req_tot_ar_ch': '0', 'Q_req_tot_ar_ecs': '23000'}
COOLING = {**ONE, 'id_fonction': 'cooling', 'id_fougen': 'cooling', 'Aut_ch': '0', 'Aut_fr': '1', 'IMOIS': '7', 'Q_req_tot_ar_ch': '0', 'Q_req_tot_ar_fr': '26000'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'strong-heater-is-needed': ONE,
    'exactly-the-power-of-the-next': {**ONE, 'Q_req_tot_ar_ch': '20000'},
    'just-above-it': {**ONE, 'Q_req_tot_ar_ch': '20000.5'},
    'too-strong-but-still-on': {**MILD, 'N_basculement_1': '20'},
    'too-strong-in-the-last-hour': {**MILD, 'N_basculement_1': '2'},
    'too-strong-and-now-off': {**MILD, 'N_basculement_1': '1'},
    'stays-off': MILD,
    'last-of-the-smallest-power': {**LAST, 'P_ngen': '1', 'Q_rest_prec_ch': '0.5'},
    'in-december': {**ONE, 'IMOIS': '12'},
    'second-out-of-season': {**ONE, 'rang': '2', 'P_ngen': '20000', 'P_ngen_suivant': ['10000'], 'Aut_ch': '0', 'Q_rest_prec_ch': '15000', 'N_basculement_1': '20'},
    'second-in-season-with-the-count-running': {**ONE, 'rang': '2', 'P_ngen': '20000', 'P_ngen_suivant': ['10000'], 'Q_rest_prec_ch': '5000', 'N_basculement_1': '13'},
    'second-with-a-rest': {**ONE, 'rang': '2', 'P_ngen': '20000', 'P_ngen_suivant': ['10000'], 'Q_req_tot_ar_ch': '45000', 'Q_rest_prec_ch': '15000'},
    'second-left-to-the-third': {**ONE, 'rang': '2', 'P_ngen': '20000', 'P_ngen_suivant': ['10000'], 'Q_req_tot_ar_ch': '38000', 'Q_rest_prec_ch': '8000'},
    'last-with-a-rest': LAST,
    'last-with-nothing-left': {**LAST, 'Q_rest_prec_ch': '0', 'N_basculement_1': '20'},
    'last-after-20-hours-without-demand': {**LAST, 'Q_rest_prec_ch': '0', 'N_basculement_1': '1'},
    'two-of-one-kind-and-one-of-the-next': {**ONE, 'R_dim': '2', 'Q_req_tot_ar_ch': '35000'},
    'one-and-two-of-the-next-kind': {**ONE, 'R_dim_suivant': ['2'], 'Q_req_tot_ar_ch': '28000'},
    'same-power': {**ONE, 'P_ngen_suivant': ['30000'], 'Q_req_tot_ar_ch': '31000'},
    'out-of-season': {**ONE, 'Aut_ch': '0', 'N_basculement_1': '12'},
    'both-services-hot-water': {**BOTH, 'id_fonction': 'hot-water'},
    'both-services-heating': {**BOTH, 'R_fonctecs': '0.3'},
    'both-services-no-time-left': {**BOTH, 'R_fonctecs': '1'},
    'both-services-together-at-the-limit': {**BOTH, 'Q_req_tot_ar_ecs': '8000', 'id_fonction': 'hot-water'},
    'both-services-summer-hot-water': {**BOTH, 'id_fonction': 'hot-water', 'Aut_ch': '0', 'IMOIS': '7', 'Q_req_tot_ar_ch': '0', 'Q_req_tot_ar_ecs': '24000'},
    'both-services-summer-heating': {**BOTH, 'Aut_ch': '0', 'IMOIS': '7', 'Q_req_tot_ar_ch': '0', 'Q_req_tot_ar_ecs': '24000', 'R_fonctecs': '0.7'},
    'heat-that-waits-in-summer': {**BOTH, 'id_fonction': 'hot-water', 'Aut_ch': '0', 'IMOIS': '7', 'Q_req_tot_ar_ch': '14000'},
    'heat-that-waits-in-summer-is-not-given': {**BOTH, 'Aut_ch': '0', 'IMOIS': '7', 'Q_req_tot_ar_ch': '14000'},
    'day-without-hot-water': {**BOTH, 'id_fonction': 'hot-water', 'id_encl': '0'},
    'both-services-second-heater': {**BOTH, 'id_fonction': 'hot-water', 'rang': '2', 'P_ngen': '20000', 'P_ngen_suivant': ['4000'], 'Q_req_tot_ar_ch': '40000', 'Q_rest_prec_ch': '3500', 'Q_rest_prec_ecs': '600'},
    'months-do-not-bind-both-services': {**BOTH, 'id_fonction': 'hot-water', 'id_hivernal': 'winter', 'IMOIS': '7'},
    'hot-water-alone': WATER,
    'hot-water-alone-in-the-heating-season': {**WATER, 'Aut_ch': '1'},
    'winter-heater-in-may': {**WATER, 'id_hivernal': 'winter', 'IMOIS': '5'},
    'winter-heater-in-june': {**WATER, 'id_hivernal': 'winter', 'IMOIS': '6'},
    'winter-heater-in-september': {**WATER, 'id_hivernal': 'winter', 'IMOIS': '9'},
    'winter-heater-in-october': {**WATER, 'id_hivernal': 'winter', 'IMOIS': '10'},
    'summer-heater-in-april': {**WATER, 'id_hivernal': 'summer', 'IMOIS': '4'},
    'summer-heater-in-may': {**WATER, 'id_hivernal': 'summer', 'IMOIS': '5'},
    'summer-heater-in-october': {**WATER, 'id_hivernal': 'summer', 'IMOIS': '10'},
    'summer-heater-in-november': {**WATER, 'id_hivernal': 'summer', 'IMOIS': '11'},
    'cooling-first': COOLING,
    'cooling-second': {**COOLING, 'rang': '2', 'P_ngen': '20000', 'P_ngen_suivant': ['5000'], 'Q_req_tot_ar_fr': '39000', 'Q_rest_prec_fr': '9000'},
    'cooling-without-demand-still-on': {**COOLING, 'Q_req_tot_ar_fr': '0', 'N_basculement_1': '5'},
    'smallest-powers': {**ONE, 'P_ngen': '1', 'P_ngen_suivant': ['1'], 'Q_req_tot_ar_ch': '1'},
    'refused-reversible-service': {**BOTH, 'id_fonction': 'cooling'},
    'refused-other-service': {**ONE, 'id_fonction': 'hot-water'},
    'refused-place-0': {**ONE, 'rang': '0'},
    'refused-half-a-place': {**ONE, 'rang': '1.5'},
    'refused-two-next-heaters': {**ONE, 'R_dim_suivant': ['1', '1'], 'P_ngen_suivant': ['20000', '10000']},
    'refused-half-a-heater': {**ONE, 'R_dim': '0.5'},
    'refused-half-a-next-heater': {**ONE, 'R_dim_suivant': ['0.5']},
    'refused-no-power': {**LAST, 'P_ngen': '0.5'},
    'refused-no-power-next': {**ONE, 'P_ngen_suivant': ['0.5']},
    'refused-wrong-order': {**ONE, 'P_ngen_suivant': ['30001']},
    'refused-half-a-heating-season': {**ONE, 'Aut_ch': '0.5'},
    'refused-half-a-cooling-season': {**ONE, 'Aut_fr': '0.5'},
    'refused-half-a-day-with-hot-water': {**ONE, 'id_encl': '0.5'},
    'refused-month-13': {**ONE, 'IMOIS': '13'},
    'refused-month-0': {**ONE, 'IMOIS': '0'},
    'refused-half-a-month': {**ONE, 'IMOIS': '1.5'},
    'refused-negative-heating': {**ONE, 'Q_req_tot_ar_ch': '-1', 'Q_rest_prec_ch': '-1'},
    'refused-heating-of-a-water-heater': {**WATER, 'Q_req_tot_ar_ch': '1'},
    'refused-hot-water-of-a-heater': {**ONE, 'Q_req_tot_ar_ecs': '1'},
    'refused-cold-of-a-heater': {**ONE, 'Q_req_tot_ar_fr': '1'},
    'refused-more-heating-left-than-asked': {**LAST, 'Q_rest_prec_ch': '38001'},
    'refused-negative-heating-left': {**LAST, 'Q_rest_prec_ch': '-1'},
    'refused-more-hot-water-left-than-asked': {**WATER, 'rang': '2', 'Q_rest_prec_ecs': '23001'},
    'refused-negative-hot-water-left': {**WATER, 'rang': '2', 'Q_rest_prec_ecs': '-1'},
    'refused-more-cold-left-than-asked': {**COOLING, 'rang': '2', 'Q_rest_prec_fr': '26001'},
    'refused-negative-cold-left': {**COOLING, 'rang': '2', 'Q_rest_prec_fr': '-1'},
    'refused-more-than-an-hour': {**BOTH, 'R_fonctecs': '1.01'},
    'refused-negative-time': {**BOTH, 'R_fonctecs': '-0.01'},
    'refused-count-above-20': {**ONE, 'N_basculement_1': '21'},
    'refused-negative-count': {**ONE, 'N_basculement_1': '-1'},
    'refused-half-an-hour': {**ONE, 'N_basculement_1': '0.5'},
}
