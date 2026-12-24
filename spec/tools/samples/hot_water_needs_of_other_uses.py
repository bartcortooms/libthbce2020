from samples import pick

USES = [str(n) for n in range(3, 29)]
SHARES = [['1'], ['1'], ['0.5', '0.5'], ['0.3', '0.7'], ['0.2', '0.35', '0.45'], ['0', '1']]


def draw(rng):
    shares = rng.choice(SHARES) if rng.random() < 0.97 else ['0.5', '0.4']
    area = rng.choice(['0', pick(rng, 5, 5000), pick(rng, 5, 5000), pick(rng, 5, 5000)])
    units = [str(round(float(x) * float(area), 1)) if rng.random() < 0.9 else pick(rng, 0, 900) for x in shares]
    return {
        'Usage_number': rng.choice(USES), 'A_gr': area, 'Rat_eme': shares, 'Nu_em': units,
        'corr_e': [rng.choice(['0.8', '0.8928', '0.95', '1', '1.02']) for _ in shares],
        'ah': rng.choice(['0', '0.012', '0.0253', '0.033', '0.1', '0.0315']),
        'theta_cw': '40' if rng.random() < 0.05 else pick(rng, 1, 25),
    }


OFFICE = {'Usage_number': '3', 'A_gr': '750', 'Rat_eme': ['1'], 'Nu_em': ['750'], 'corr_e': ['0.95'], 'ah': '0.0253', 'theta_cw': '10'}

# Cases chosen for a reason. The name says which.
NAMED = {
    **{f'use-{n}': {**OFFICE, 'Usage_number': n, 'A_gr': '100', 'Nu_em': ['100'], 'corr_e': ['1'], 'ah': '0.02'} for n in USES},
    'office-in-the-morning': OFFICE,
    'office-at-night': {**OFFICE, 'ah': '0'},
    'two-systems-in-a-hotel': {**OFFICE, 'Usage_number': '8', 'A_gr': '1200', 'Rat_eme': ['0.3', '0.7'], 'Nu_em': ['360', '840'], 'corr_e': ['0.9', '1.02'], 'ah': '0.033'},
    'an-emitter-without-area': {**OFFICE, 'Rat_eme': ['0', '1'], 'Nu_em': ['0', '750'], 'corr_e': ['1', '0.95']},
    'no-area': {**OFFICE, 'A_gr': '0', 'Nu_em': ['0']},
    'fewer-units-than-the-area': {**OFFICE, 'Nu_em': ['500']},
    'refused-negative-units': {**OFFICE, 'Nu_em': ['-1']},
    'cold-water-at-40-degrees': {**OFFICE, 'theta_cw': '40'},
    'cold-water-above-40-degrees': {**OFFICE, 'theta_cw': '41'},
    'three-thirds': {**OFFICE, 'Rat_eme': ['0.333', '0.333', '0.333'], 'Nu_em': ['250', '250', '250'], 'corr_e': ['1', '1', '1']},
    'refused-shares-below-one': {**OFFICE, 'Rat_eme': ['0.33', '0.33', '0.33'], 'Nu_em': ['250', '250', '250'], 'corr_e': ['1', '1', '1']},
    'refused-negative-area': {**OFFICE, 'A_gr': '-1'},
    'refused-negative-share': {**OFFICE, 'Rat_eme': ['-0.2', '1.2'], 'Nu_em': ['0', '750'], 'corr_e': ['1', '1']},
    'refused-negative-correction': {**OFFICE, 'corr_e': ['-0.1']},
    'refused-negative-hour': {**OFFICE, 'ah': '-0.01'},
}
