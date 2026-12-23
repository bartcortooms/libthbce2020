from samples import pick

CLASSES = ['very-light', 'light', 'medium', 'heavy', 'very-heavy']


def draw(rng):
    custom = rng.random() < 0.4
    # A small heavy surface makes the walls conduct more than the room side.
    small = custom and rng.random() < 0.4
    flows = rng.choice([0, 1, 2, 3, 3, 4])
    walls, windows = rng.random() > 0.1, rng.random() > 0.1
    sky = rng.random() > 0.1

    def heat(low, high, present):
        return pick(rng, low, high) if present and sky else '0'
    return {
        'A_gr': pick(rng, 10, 400), 'inertia': 'custom' if custom else rng.choice(CLASSES),
        'A_mq_surf_entered': pick(rng, 0.001, 0.05, 3) if small else pick(rng, 0.5, 4) if custom else rng.choice(['0', pick(rng, 0.5, 4)]),
        'C_mq_surf_entered': pick(rng, 0, 500, 0) if custom else rng.choice(['0', pick(rng, 0, 500, 0)]),
        'q_entering': [rng.choice(['0', pick(rng, 0.001, 0.2, 3), pick(rng, 0.001, 0.2, 3)]) for _ in range(flows)],
        # The altitude correction of p. 31 can give −0.00225 kg/kg.
        'omega_a': [pick(rng, -0.0022, 0.02, 4) for _ in range(flows)],
        'theta_a': [pick(rng, -15, 40) for _ in range(flows)],
        'theta_e': pick(rng, -15, 40),
        'H_Th_op': pick(rng, -60, 150) if walls else '0', 'H_Th_pt': pick(rng, 0, 40) if walls else '0',
        'H_TH_b': pick(rng, 2, 60) if windows else '0',
        'F_s2': heat(0, 300, windows), 'F_tvc': heat(-100, 0, windows),
        'phi_sh_s_op': heat(0, 800, walls), 'phi_sh_vc_op': heat(-200, 0, walls),
        'phi_sh_s_pt': heat(0, 100, walls), 'phi_sh_vc_pt': heat(-30, 0, walls),
    }


ORDINARY = {
    'A_gr': '100', 'inertia': 'medium', 'A_mq_surf_entered': '0', 'C_mq_surf_entered': '0',
    'q_entering': ['0.03', '0.01'], 'omega_a': ['0.004', '0.004'], 'theta_a': ['12', '5'], 'theta_e': '5',
    'H_Th_op': '40', 'H_Th_pt': '12', 'H_TH_b': '28', 'F_s2': '60', 'F_tvc': '-25',
    'phi_sh_s_op': '90', 'phi_sh_vc_op': '-40', 'phi_sh_s_pt': '15', 'phi_sh_vc_pt': '-6',
}
NO_WALL_HEAT = {'phi_sh_s_op': '0', 'phi_sh_vc_op': '0', 'phi_sh_s_pt': '0', 'phi_sh_vc_pt': '0'}
# With 100 m² of floor, H_gmqs is 455 W/K.
SMALL_MASS = {'inertia': 'custom', 'A_mq_surf_entered': '0.5', 'C_mq_surf_entered': '60'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter-day': ORDINARY,
    'very-light': {**ORDINARY, 'inertia': 'very-light'},
    'light': {**ORDINARY, 'inertia': 'light'},
    'heavy': {**ORDINARY, 'inertia': 'heavy'},
    'very-heavy': {**ORDINARY, 'inertia': 'very-heavy'},
    'entered-values-beside-a-class-are-ignored': {**ORDINARY, 'A_mq_surf_entered': '1.2', 'C_mq_surf_entered': '300'},
    'entered-inertia': {**ORDINARY, **SMALL_MASS},
    'humid-and-dry-air-mixed': {**ORDINARY, 'q_entering': ['0.05', '0.02', '0'], 'omega_a': ['0.018', '0.002', '0.01'],
                                'theta_a': ['28', '18', '90'], 'theta_e': '30'},
    'dry-outdoor-air-at-altitude': {**ORDINARY, 'omega_a': ['0.004', '-0.00225'], 'theta_a': ['12', '-10'], 'theta_e': '-10'},
    'clear-night-below-outdoor-temperature': {**ORDINARY, 'F_s2': '0', 'phi_sh_s_op': '0', 'phi_sh_s_pt': '0'},
    'no-flow-in-the-list': {**ORDINARY, 'q_entering': [], 'omega_a': [], 'theta_a': []},
    'flows-of-zero': {**ORDINARY, 'q_entering': ['0', '0']},
    'no-walls': {**ORDINARY, **NO_WALL_HEAT, 'H_Th_op': '0', 'H_Th_pt': '0'},
    'no-windows': {**ORDINARY, 'H_TH_b': '0', 'F_s2': '0', 'F_tvc': '0'},
    'walls-conduct-more-than-the-room-side': {**ORDINARY, **SMALL_MASS, 'H_Th_op': '500'},
    'walls-with-a-negative-conductance': {**ORDINARY, 'H_Th_op': '-30'},
    'refused-air-that-takes-no-heat': {**ORDINARY, 'omega_a': ['0.004', '-0.55']},
    'refused-walls-conduct-as-much-as-the-room-side': {**ORDINARY, **SMALL_MASS, 'H_Th_op': '400', 'H_Th_pt': '55'},
    'refused-no-heavy-surface': {**ORDINARY, **SMALL_MASS, 'A_mq_surf_entered': '0'},
    'refused-sun-through-walls-that-conduct-nothing': {**ORDINARY, 'H_Th_op': '0', 'H_Th_pt': '0'},
    'refused-sun-through-windows-that-conduct-nothing': {**ORDINARY, 'H_TH_b': '0'},
    'refused-air-that-leaves': {**ORDINARY, 'q_entering': ['0.03', '-0.01']},
    'room-side-without-heat-capacity': {**ORDINARY, **SMALL_MASS, 'C_mq_surf_entered': '0'},
    'refused-no-floor': {**ORDINARY, 'A_gr': '0'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: C_a + C_v * omega_ma > 0 -> C_a + C_v * omega_ma >= 0': 'The limit, −503/915 kg/kg, is no decimal number.',
}
