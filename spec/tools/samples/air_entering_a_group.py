from samples import pick

ORIGINS = ['leaks', 'inlets', 'windows', 'system', 'hall', 'group']


def group(*flows, theta_ext=5, we='0.004'):
    """Each flow is its origin, mass, temperature and humidity."""
    origin, mass, temperature, water = zip(*flows) if flows else ((), (), (), ())
    return {'theta_ext': str(theta_ext), 'we': str(we), 'origin': list(origin), 'q_m': [str(value) for value in mass],
            'theta_o': [str(value) for value in temperature], 'omega_o': [str(value) for value in water]}


def draw(rng):
    flows = []
    for _ in range(rng.choice([1, 2, 3, 4, 5, 6])):
        origin = rng.choice(ORIGINS)
        low = -0.1 if origin in ('hall', 'group') else 0
        flows.append((origin, 0 if rng.random() < 0.1 else pick(rng, low, 0.1, 3), pick(rng, -5, 35), pick(rng, 0, 0.02, 4)))
    return group(*flows, theta_ext=pick(rng, -15, 40), we=pick(rng, -0.0022, 0.02, 4))


SUPPLY = ('system', 0.03, 12, '0.004')

# Cases chosen for a reason. The name says which.
NAMED = {
    'house-of-one-group': group(('leaks', 0.004, 0, 0), ('inlets', 0, 5, 0), ('windows', 0, 0, 0), SUPPLY),
    'house-with-open-windows': group(('leaks', 0.004, 0, 0), ('windows', 0.4, 0, 0), ('system', 0.03, 23, '0.01'), theta_ext=20, we='0.01'),
    'inlets-behind-a-buffer-space': group(('leaks', 0.004, 0, 0), ('inlets', 0.01, 11, '0.009')),
    'group-that-takes-from-the-hall': group(('leaks', 0.002, 0, 0), SUPPLY, ('hall', 0.015, 21, '0.007')),
    'group-that-gives-to-the-hall': group(('leaks', 0.002, 0, 0), SUPPLY, ('hall', '-0.015', 21, '0.007')),
    'real-hall': group(('leaks', 0.001, 0, 0), SUPPLY, ('group', '-0.02', 21, '0.007'), ('group', '-0.01', 18, '0.006'), ('group', 0.03, 19, '0.005')),
    'two-systems': group(SUPPLY, ('system', 0.01, 18, '0.005')),
    'humidity-just-below-0': group(('leaks', 0.004, 0, 0), theta_ext=-12, we='-0.0002'),
    'no-flow-at-all': group(),
    'refused-extracted-air': group(('system', '-0.03', 19, '0.006')),
    'refused-leaks-outward': group(('leaks', '-0.004', 19, '0.006')),
    'refused-inlets-outward': group(('inlets', '-0.004', 19, '0.006')),
    'refused-windows-outward': group(('windows', '-0.004', 19, '0.006')),
}
