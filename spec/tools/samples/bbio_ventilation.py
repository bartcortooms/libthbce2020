from samples import pick


def hour(supply='105', extract=None, **changed):
    """One hour of one group. Without `extract` as much air is drawn out as is blown in."""
    given = {'theta_ext': '5', 'we': '0.004', 'q_spec_souffle': supply, 'q_spec_repris': f'-{supply}' if extract is None else extract,
             'theta_i_fin': '19', 'omega_i_fin': '0.006', **changed}
    return {name: str(value) for name, value in given.items()}


def draw(rng):
    supply = 0 if rng.random() < 0.1 else pick(rng, 5, 400)
    extract = f'-{supply}' if supply and rng.random() < 0.5 else '0' if rng.random() < 0.2 else pick(rng, -400, -5)
    water = pick(rng, 0, 0.02, 4)
    return hour(supply, extract, theta_ext=pick(rng, -15, 40), theta_i_fin='19' if rng.random() < 0.2 else pick(rng, 5, 35),
                we=water, omega_i_fin=rng.choice([water, '0', pick(rng, 0, 0.02, 4)]))


# Cases chosen for a reason. The name says which.
NAMED = {
    'winter': hour(),
    'summer-afternoon': hour(theta_ext=34, theta_i_fin=27, we='0.012', omega_i_fin='0.011'),
    'cool-night-in-a-warm-house': hour(theta_ext=16, theta_i_fin=28, we='0.009', omega_i_fin='0.01'),
    'hard-frost': hour(theta_ext=-15, we='0.001'),
    'same-temperature-inside-and-out': hour(theta_ext=19),
    'group-with-more-supply': hour(90, -15),
    'group-with-only-supply': hour(60, 0),
    'group-with-only-extraction': hour(0, -75),
    'no-air-at-all': hour(0, 0),
    'dry-air': hour(we=0, omega_i_fin=0),
    'humidity-just-below-0': hour(theta_ext=-12, we='-0.0002', omega_i_fin='-0.0001'),
    'refused-negative-supply': hour(-90, -90),
    'refused-positive-extraction': hour(90, 90),
}

AT_THE_LIMIT = {
    'domain: theta_ext > -T_0 -> theta_ext >= -T_0': 'Refused either way: a density divides by the temperature in kelvins.',
    'domain: theta_i_fin > -T_0 -> theta_i_fin >= -T_0': 'Refused either way: a density divides by the temperature in kelvins.',
    'domain: we > -(M_w / M_a) -> we >= -(M_w / M_a)': 'Refused either way: a density divides by 0.',
    'domain: omega_i_fin > -(M_w / M_a) -> omega_i_fin >= -(M_w / M_a)': 'Refused either way: a density divides by 0.',
}
