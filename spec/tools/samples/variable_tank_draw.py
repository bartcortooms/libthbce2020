from samples import pick


def draw(rng):
    first = rng.random() < 0.5
    level = rng.choice([0, 1, 1, 1, 1, 1]) * rng.randint(20, 3000)
    needed = pick(rng, 48, 58)
    return {'passage': 'first' if first else 'later', 'Q_req_ECS': str(rng.choice([0, 1, 1, 1, 1]) * rng.randint(200, 80000)), 'Nb_assembl': str(rng.choice([1, 1, 2, 3])), 'theta_cw': pick(rng, 5, 18), 'theta_max_gen': needed,
            'Q_report_before': str(rng.choice([0, 1, 1, 1]) * rng.randint(200, 60000)), 'V_p_before': str(rng.randint(0, 800)), 'boucle_before': rng.choice(['goes-on', 'goes-on', 'left']),
            'V_tot': str(max(level, rng.choice([1000, 3000]))), 'V_z_before': str(level), 'theta_zB_before': rng.choice([pick(rng, 20, 60), pick(rng, 50, 60), needed]), 'theta_zH_before': pick(rng, 20, 60)}


HOUR = {'passage': 'first', 'Q_req_ECS': '9000', 'Nb_assembl': '1', 'theta_cw': '10', 'theta_max_gen': '53', 'Q_report_before': '0', 'V_p_before': '0', 'boucle_before': 'goes-on',
        'V_tot': '1000', 'V_z_before': '1000', 'theta_zB_before': '55', 'theta_zH_before': '54'}
LATER = {**HOUR, 'passage': 'later', 'Q_req_ECS': '0', 'Q_report_before': '9000', 'V_p_before': '400'}
# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'warm-enough': HOUR,
    'more-than-one-half': {**HOUR, 'Q_req_ECS': '40000'},
    'exactly-one-half': {**HOUR, 'theta_cw': '15', 'Q_req_ECS': '23260'},
    'lukewarm': {**HOUR, 'theta_zB_before': '45'},
    'lukewarm-and-more-than-one-half': {**HOUR, 'theta_zB_before': '45', 'Q_req_ECS': '40000'},
    'exactly-as-warm-as-needed': {**HOUR, 'theta_zB_before': '53'},
    'exactly-as-cold-as-the-cold-water': {**HOUR, 'theta_zB_before': '10'},
    'colder-than-the-cold-water': {**HOUR, 'theta_zB_before': '9'},
    'nothing-asked': {**HOUR, 'Q_req_ECS': '0'},
    'empty-tank': {**HOUR, 'V_z_before': '0'},
    'two-tanks': {**HOUR, 'Nb_assembl': '2'},
    'later-pass': LATER,
    'later-pass-with-lukewarm-water': {**LATER, 'theta_zB_before': '45'},
    'later-pass-with-nothing-left-to-do': {**LATER, 'Q_report_before': '0'},
    'later-pass-after-the-draw-was-ended': {**LATER, 'boucle_before': 'left'},
    'first-pass-does-not-see-the-end-of-the-last-draw': {**HOUR, 'boucle_before': 'left'},
    'full-but-for-rounding': {**HOUR, 'V_z_before': '1000.000001'},
    'refused-more-water-than-fits': {**HOUR, 'V_z_before': '1001'},
    'refused-no-volume': {**HOUR, 'V_tot': '0', 'V_z_before': '0'},
    'refused-negative-level': {**HOUR, 'V_z_before': '-1'},
    'refused-negative-demand': {**HOUR, 'Q_req_ECS': '-1'},
    'refused-negative-rest': {**HOUR, 'Q_report_before': '-1'},
    'refused-half-a-tank': {**HOUR, 'Nb_assembl': '1.5'},
    'refused-no-tank': {**HOUR, 'Nb_assembl': '0'},
    'refused-networks-as-cold-as-the-cold-water': {**HOUR, 'theta_max_gen': '10'},
    'refused-negative-volume-drawn': {**HOUR, 'V_p_before': '-1'},
}
