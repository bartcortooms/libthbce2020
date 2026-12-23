from samples import pick


def draw(rng):
    module, low = pick(rng, 5, 150, 0), pick(rng, 0, 40)
    high = str(round(float(low) + rng.uniform(5, 120), 1))
    least = float(module) * (float(low) / float(high)) ** 0.5
    given = {
        'regulation': 'fixed' if rng.random() < 0.2 else 'self-regulating',
        'M': module, 'M_prime': str(round(least + rng.uniform(0.2, 40), 1)), 'dP_1': low, 'dP_2': high,
        'r': rng.choice(['0', '1', pick(rng, 0, 1, 2)]),
    }
    # Each piece of the curve gets its turn, and so do the pressures where two pieces meet.
    dP = rng.choice([pick(rng, -60, 0), pick(rng, 0, float(low)), pick(rng, float(low), float(high)),
                     pick(rng, float(low), float(high)), pick(rng, float(high), 300), '0', low, high])
    return {'dP': dP, **given}


FIXED = {'dP': '10', 'regulation': 'fixed', 'M': '30', 'M_prime': '0', 'dP_1': '0', 'dP_2': '0', 'r': '1'}
REGULATING = {'dP': '50', 'regulation': 'self-regulating', 'M': '30', 'M_prime': '18', 'dP_1': '25', 'dP_2': '100', 'r': '0.5'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'fixed-inlet': FIXED,
    'fixed-inlet-at-the-reference-pressure': {**FIXED, 'dP': '20'},
    'fixed-inlet-at-a-high-pressure': {**FIXED, 'dP': '400'},
    'fixed-inlet-backward-without-a-device': {**FIXED, 'dP': '-10'},
    'fixed-inlet-ignores-the-regulation-inputs': {**FIXED, 'M_prime': '-5', 'dP_1': '4', 'dP_2': '2'},
    'fixed-inlet-of-module-zero': {**FIXED, 'M': '0'},
    'main-piece': {**REGULATING, 'dP': '9'},
    'straight-piece': REGULATING,
    'above-the-second-threshold': {**REGULATING, 'dP': '144'},
    'backward-through-the-device': {**REGULATING, 'dP': '-9'},
    'backward-through-a-closed-device': {**REGULATING, 'dP': '-9', 'r': '0'},
    'no-pressure-difference': {**REGULATING, 'dP': '0'},
    'exactly-at-the-first-threshold': {**REGULATING, 'dP': '25'},
    'just-above-the-first-threshold': {**REGULATING, 'dP': '25.001'},
    'exactly-at-the-second-threshold': {**REGULATING, 'dP': '100'},
    'just-above-the-second-threshold': {**REGULATING, 'dP': '100.001'},
    'flat-straight-piece': {**REGULATING, 'M_prime': '15'},
    'regulation-from-zero-pressure': {**REGULATING, 'dP_1': '0'},
    'opens-further-above-the-second-threshold': {**REGULATING, 'dP': '144', 'M_prime': '40'},
    'narrow-straight-piece': {**REGULATING, 'dP': '25.05', 'dP_2': '25.1', 'M_prime': '40'},
    'second-module-zero-with-regulation-from-zero-pressure': {**REGULATING, 'dP_1': '0', 'M_prime': '0'},
    'refused-second-module-zero': {**REGULATING, 'M_prime': '0'},
    'refused-falling-flow': {**REGULATING, 'M_prime': '14.9'},
    'refused-equal-thresholds': {**REGULATING, 'dP_2': '25', 'M_prime': '30'},
    'refused-thresholds-in-the-wrong-order': {**REGULATING, 'dP_1': '100', 'dP_2': '25', 'M_prime': '90'},
    'refused-negative-threshold': {**REGULATING, 'dP_1': '-5'},
    'refused-negative-module': {**FIXED, 'M': '-30'},
    'refused-negative-second-module': {**REGULATING, 'M_prime': '-18'},
    'refused-backflow-above-one': {**FIXED, 'r': '1.1'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'q_v_EA: dP < 0 -> dP <= 0': 'Both pieces give no flow at 0 Pa.',
    'q_v_EA: dP <= dP_1 -> dP < dP_1': 'The two pieces meet here.',
    'q_v_EA: dP <= dP_2 -> dP < dP_2': 'The two pieces meet here.',
    'domain: dP_1 < dP_2 -> dP_1 <= dP_2': 'Refused either way: the straight piece divides by dP_2 − dP_1.',
}
