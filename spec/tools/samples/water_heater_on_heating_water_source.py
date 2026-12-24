from samples import pick

CONTROLS = ('constant-departure', 'constant-return', 'outdoor-temperature')


def case(control, entered):
    return {'id_gest_ch': control, 'theta_max_saisi': str(entered)}


def draw(rng):
    return case(rng.choice(CONTROLS), pick(rng, 20, 35))


# Cases chosen for a reason. The name says which.
NAMED = {
    'constant-return': case('constant-return', 30),
    'constant-return-at-the-lowest': case('constant-return', 20),
    'constant-return-at-the-highest': case('constant-return', 35),
    'constant-departure': case('constant-departure', 25),
    'departure-that-follows-the-weather': case('outdoor-temperature', 25),
    'another-value-entered-without-effect': case('outdoor-temperature', 32),
    'entry-outside-the-range-without-effect': case('constant-departure', 45),
    'refused-return-too-cold': case('constant-return', '19.9'),
    'refused-return-too-warm': case('constant-return', '35.1'),
}
