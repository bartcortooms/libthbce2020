from samples import pick


def draw(rng):
    absorbed = rng.randint(400, 3000)
    full = round(absorbed * round(rng.uniform(0.8, 5), 1), 1)
    machines = rng.choice([1, 1, 1, 2, 3])
    called = 0 if rng.random() < 0.05 else 1
    demand = 0 if not called or rng.random() < 0.1 else round(full * machines * rng.uniform(0, 1.3), 0)
    return {
        'Q_req': str(demand), 'en_service': str(called), 'services': rng.choice(['heating-and-hot-water', 'three-services']), 'Aut_ch': rng.choice(['0', '0', '1']), 'Aut_fr': rng.choice(['0', '1']), 'R_dim': str(machines),
        'theta_amont': pick(rng, -12, 20), 'theta_aval': pick(rng, 20, 60), 'Pabs_pc': str(absorbed), 'Pfou_pc_brut': str(full),
        'Lim_theta': rng.choice(['none', 'none', 'either', 'both']), 'theta_min_am': pick(rng, -15, 5), 'theta_max_av': pick(rng, 35, 60),
        'W_aux_0': str(round(absorbed * rng.uniform(0, 0.05), 0)),
    }


# Invented numbers, not those of a product. The machine can give 6000 W with 2000 W, and uses 40 W at rest.
WINTER = {
    'Q_req': '1500', 'en_service': '1', 'services': 'heating-and-hot-water', 'Aut_ch': '1', 'Aut_fr': '0', 'R_dim': '1', 'theta_amont': '-1', 'theta_aval': '50', 'Pabs_pc': '2000', 'Pfou_pc_brut': '6000',
    'Lim_theta': 'none', 'theta_min_am': '0', 'theta_max_av': '0', 'W_aux_0': '40',
}
SUMMER = {**WINTER, 'Aut_ch': '0'}
COOLS = {**SUMMER, 'services': 'three-services', 'Aut_fr': '1'}
EITHER = {**WINTER, 'Lim_theta': 'either', 'theta_min_am': '-5', 'theta_max_av': '55'}
BOTH = {**EITHER, 'Lim_theta': 'both'}
OFF = {**SUMMER, 'en_service': '0', 'Q_req': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'cools-too-in-the-cooling-season': COOLS,
    'cools-too-and-no-hot-water-in-the-cooling-season': {**COOLS, 'Q_req': '0'},
    'cools-too-between-the-seasons': {**COOLS, 'Aut_fr': '0'},
    'cools-too-in-the-heating-season': {**COOLS, 'Aut_ch': '1', 'Aut_fr': '0'},
    'cools-too-in-both-seasons': {**COOLS, 'Aut_ch': '1'},
    'another-machine-cools': {**COOLS, 'services': 'heating-and-hot-water'},
    'a-quarter-of-an-hour-in-the-heating-season': WINTER,
    'a-quarter-of-an-hour-in-summer': SUMMER,
    'the-whole-hour-in-the-heating-season': {**WINTER, 'Q_req': '6000'},
    'the-whole-hour-in-summer': {**SUMMER, 'Q_req': '6000'},
    'more-than-an-hour-in-the-heating-season': {**WINTER, 'Q_req': '7000'},
    'more-than-an-hour-in-summer': {**SUMMER, 'Q_req': '7000'},
    'very-little': {**WINTER, 'Q_req': '6'},
    'nothing-asked-in-the-heating-season': {**WINTER, 'Q_req': '0'},
    'nothing-asked-in-summer': {**SUMMER, 'Q_req': '0'},
    'nothing-asked-and-nothing-used-at-rest': {**SUMMER, 'Q_req': '0', 'W_aux_0': '0'},
    'nothing-used-at-rest': {**SUMMER, 'W_aux_0': '0'},
    'not-in-service': OFF,
    'not-in-service-in-the-heating-season': {**OFF, 'Aut_ch': '1'},
    'three-equal-machines': {**SUMMER, 'R_dim': '3', 'Q_req': '9000'},
    'less-heat-than-electricity': {**WINTER, 'Pfou_pc_brut': '1900'},
    'heat-between-the-compressor-and-the-whole-machine': {**WINTER, 'Pfou_pc_brut': '1980'},
    'within-the-limits-of-use': EITHER,
    'source-too-cold': {**EITHER, 'theta_amont': '-6'},
    'source-too-cold-in-summer': {**EITHER, 'theta_amont': '-6', 'Aut_ch': '0'},
    'water-too-hot': {**EITHER, 'theta_aval': '56'},
    'both-past-the-limits': {**EITHER, 'theta_amont': '-6', 'theta_aval': '56'},
    'source-exactly-at-its-limit': {**EITHER, 'theta_amont': '-5'},
    'water-exactly-at-its-limit': {**EITHER, 'theta_aval': '55'},
    'both-needed-and-only-the-source-too-cold': {**BOTH, 'theta_amont': '-6'},
    'both-needed-and-only-the-water-too-hot': {**BOTH, 'theta_aval': '56'},
    'both-needed-and-both-past-the-limits': {**BOTH, 'theta_amont': '-6', 'theta_aval': '56'},
    'both-needed-and-the-source-exactly-at-its-limit': {**BOTH, 'theta_amont': '-5', 'theta_aval': '56'},
    'both-needed-and-the-water-exactly-at-its-limit': {**BOTH, 'theta_amont': '-6', 'theta_aval': '55'},
    'no-limits-at-any-temperature': {**WINTER, 'theta_amont': '-20', 'theta_aval': '70'},
    'lowest-limits-of-use': {**WINTER, 'theta_min_am': '-50', 'theta_max_av': '-50'},
    'highest-limits-of-use': {**WINTER, 'theta_min_am': '100', 'theta_max_av': '100'},
    'refused-negative-demand': {**WINTER, 'Q_req': '-1'},
    'refused-half-in-service': {**OFF, 'en_service': '0.5'},
    'refused-demand-on-a-machine-that-is-off': {**OFF, 'Q_req': '100'},
    'refused-half-in-season': {**WINTER, 'Aut_ch': '0.5'},
    'refused-half-in-the-cooling-season': {**COOLS, 'Aut_fr': '0.5'},
    'refused-no-machine': {**WINTER, 'R_dim': '0'},
    'refused-half-a-machine': {**WINTER, 'R_dim': '1.5'},
    'refused-no-heat-at-full-load': {**WINTER, 'Pfou_pc_brut': '0'},
    'refused-limit-of-the-source-too-low': {**WINTER, 'theta_min_am': '-51'},
    'refused-limit-of-the-source-too-high': {**WINTER, 'theta_min_am': '101'},
    'refused-limit-of-the-water-too-low': {**WINTER, 'theta_max_av': '-51'},
    'refused-limit-of-the-water-too-high': {**WINTER, 'theta_max_av': '101'},
    'refused-negative-power-at-rest': {**WINTER, 'W_aux_0': '-1'},
    'refused-no-power': {**WINTER, 'Pabs_pc': '0'},
    'no-power-for-the-compressor': {**WINTER, 'Pabs_pc': '40'},
    'hybrid-that-is-left-out': {**WINTER, 'Pabs_pc': '1', 'Pfou_pc_brut': '1.65'},
    'hybrid-that-is-left-out-in-summer': {**SUMMER, 'Pabs_pc': '1', 'Pfou_pc_brut': '1.65'},
    'hybrid-that-is-left-out-with-little-to-do': {**SUMMER, 'Pabs_pc': '1', 'Pfou_pc_brut': '1.65', 'Q_req': '1'},
    'hybrid-between-two-cells': {**WINTER, 'Pabs_pc': '30', 'Pfou_pc_brut': '70'},
}
