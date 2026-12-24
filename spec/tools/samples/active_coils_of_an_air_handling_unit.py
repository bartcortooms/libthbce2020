from samples import pick

UNIT = {'sens': 'cooling', 'Q_besoin': '-4000', 'tau': '0.6', 'theta_souf_CHFR': '15', 'theta_souf2': '24', 'omega_souf2': '0.011', 'q_m_sou_cond': '1.4', 'theta_dim_fr': '9', 'trop_froid_1': '0'}


def unit(**changed):
    """One hour of the coils of one unit, with what differs from UNIT."""
    return {**UNIT, **{name: str(value) for name, value in changed.items()}}


HEATS = {'sens': 'heating', 'Q_besoin': '4000', 'theta_souf_CHFR': '32', 'theta_souf2': '18', 'omega_souf2': '0.006'}


def draw(rng):
    cools = rng.random() < 0.65
    need = 0 if rng.random() < 0.2 else rng.randint(1, 20000)
    return unit(sens='cooling' if cools else 'heating', Q_besoin=-need if cools else need, tau=rng.choice(['1', '0', pick(rng, 0, 1), pick(rng, 0, 1)]), theta_souf_CHFR=pick(rng, 8, 26) if cools else pick(rng, 12, 65), theta_souf2=pick(rng, 8, 34),
                omega_souf2=pick(rng, 0.002, 0.018, 4), q_m_sou_cond=pick(rng, 0.01, 6), theta_dim_fr=pick(rng, 5, 18), trop_froid_1=rng.randint(0, 7))


# Cases chosen for a reason. The name says which.
NAMED = {
    'cools-and-dries': unit(),
    'cools-dry-air': unit(omega_souf2='0.006'),
    'heats': unit(**HEATS),
    'air-already-warm-enough': unit(**{**HEATS, 'theta_souf2': '35'}),
    'air-already-cold-enough': unit(theta_souf2='13'),
    'only-heat-left-over': unit(**{**HEATS, 'Q_besoin': '0'}),
    'only-cold-left-over': unit(Q_besoin='0'),
    'air-as-cold-as-the-coil': unit(theta_souf2='11', theta_souf_CHFR='9'),
    'air-colder-than-the-coil': unit(theta_souf2='10.5', theta_souf_CHFR='9', omega_souf2='0.0095'),
    'colder-than-the-coil-can-make-it': unit(theta_souf_CHFR='10', trop_froid_1='6'),
    'just-as-cold-as-the-coil': unit(theta_souf_CHFR='11', trop_froid_1='3'),
    'refused-heats-with-a-need-for-cold': unit(sens='heating'),
    'refused-cools-with-a-need-for-heat': unit(Q_besoin='100'),
    'refused-more-than-an-hour': unit(tau='1.1'),
    'refused-negative-time': unit(tau='-0.1'),
    'refused-no-air': unit(q_m_sou_cond='0'),
    'refused-frozen-coil': unit(theta_dim_fr='-1'),
    'refused-air-far-too-dry': unit(omega_souf2='-1'),
    'refused-negative-count': unit(trop_froid_1='-1'),
}
