from samples import pick

UNIT = {'theta_in': '27.3', 'omega_in': '0.0102', 'q_m': '1.1', 'active': '1'}


def unit(**changed):
    return {**UNIT, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    flow = rng.choice(['0', pick(rng, 0.02, 8, 2), pick(rng, 0.02, 8, 2), pick(rng, 0.02, 8, 2)])
    return unit(theta_in=pick(rng, 14, 38), omega_in=rng.choice([pick(rng, 0.004, 0.014, 4), pick(rng, 0.004, 0.02, 4)]), q_m=f'-{flow}' if flow != '0' and rng.random() < 0.5 else flow, active=rng.choice(['0', '1', '1', '1', '1']))


# Cases chosen for a reason. The name says which.
NAMED = {
    'supply-air': unit(),
    'stale-air': unit(q_m='-1.1'),
    'at-rest': unit(active='0'),
    'hot-and-dry': unit(theta_in='38', omega_in='0.006'),
    'limited-by-the-share-of-saturated-air': unit(theta_in='22', omega_in='0.0125'),
    'already-above-the-limit': unit(theta_in='20', omega_in='0.0130'),
    'saturated-air': unit(theta_in='20', omega_in='0.0150'),
    'no-air': unit(q_m='0'),
    'small-flow': unit(q_m='0.02'),
    'a-lot-of-water': unit(q_m='60', theta_in='38', omega_in='0.004'),
    'refused-half-a-status': unit(active='0.5'),
    'refused-air-of-60-degrees': unit(theta_in='60'),
    'refused-air-of-minus-50-degrees': unit(theta_in='-50'),
    'refused-impossible-air': unit(omega_in='0.1'),
    'air-with-less-than-no-water': unit(omega_in='-0.0005'),
}

AT_THE_LIMIT = {}
