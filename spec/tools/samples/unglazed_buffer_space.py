from samples import pick


def draw(rng):
    takes = rng.choice([0, 0, 1, 1, 1, 2])
    outdoors = round(rng.uniform(-10, 35), 1)
    indoors = round(rng.uniform(16, 30), 1)
    return {'theta_ext': str(outdoors if outdoors != indoors else outdoors - 1), 'theta_i_eq': str(indoors), 'H_et_th_int_eq': pick(rng, 2, 90, 1),
            'b_et_ns': rng.choice([pick(rng, 0.1, 1, 2), pick(rng, 0.1, 1, 2), pick(rng, 0.1, 1, 2), pick(rng, -5, -0.1, 1), '1', '0']),
            'Phi_rejet_gnr_previous': [rng.choice(['0', pick(rng, -900, -20, 0), pick(rng, -900, -20, 0), pick(rng, 20, 900, 0)]) for _ in range(takes)]}


# A garage in winter.
GARAGE = {'theta_ext': '4', 'theta_i_eq': '19', 'H_et_th_int_eq': '20', 'b_et_ns': '0.8', 'Phi_rejet_gnr_previous': []}
# The same with a water heater that takes 400 W from its air.
HEATER = {**GARAGE, 'Phi_rejet_gnr_previous': ['-400']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'garage-in-winter': GARAGE,
    'water-heater-in-the-garage': HEATER,
    'water-heater-at-rest': {**GARAGE, 'Phi_rejet_gnr_previous': ['0']},
    'two-water-heaters': {**GARAGE, 'Phi_rejet_gnr_previous': ['-400', '-150']},
    'colder-than-outdoors': {**HEATER, 'b_et_ns': '0.5'},
    'summer-afternoon': {**HEATER, 'theta_ext': '31', 'theta_i_eq': '25'},
    'nearly-as-warm-outdoors': {**HEATER, 'theta_ext': '18.9'},
    'slightly-warmer-outdoors': {**HEATER, 'theta_ext': '19.1'},
    'as-warm-outdoors-without-water-heater': {**GARAGE, 'theta_ext': '19'},
    'space-as-cold-as-outdoors': {**HEATER, 'b_et_ns': '1'},
    'space-as-warm-as-the-rooms': {**GARAGE, 'b_et_ns': '0'},
    'boiler-room-warmer-than-the-rooms': {**GARAGE, 'b_et_ns': '-0.4'},
    'boiler-room-with-water-heater': {**HEATER, 'b_et_ns': '-0.4'},
    'lowest-factor': {**GARAGE, 'b_et_ns': '-5'},
    'as-warm-outdoors-with-water-heater': {**HEATER, 'theta_ext': '19'},
    'factor-0-with-water-heater': {**HEATER, 'b_et_ns': '0'},
    'factor-0-as-warm-outdoors': {**HEATER, 'b_et_ns': '0', 'theta_ext': '19'},
    'generator-that-cools-rooms': {**GARAGE, 'theta_ext': '31', 'theta_i_eq': '25', 'Phi_rejet_gnr_previous': ['400']},
    'refused-factor-above-1': {**GARAGE, 'b_et_ns': '1.01'},
    'refused-factor-below-minus-5': {**GARAGE, 'b_et_ns': '-5.1'},
    'refused-without-conductance': {**GARAGE, 'H_et_th_int_eq': '0'},
}
