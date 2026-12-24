from samples import pick


def loop(*heat, **changed):
    """heat: what each machine gives to the water, in W."""
    given = {'phi_rejet': [str(h) for h in heat], 'Aut_ch': '1', 'Aut_fr': '1', 'theta_be': '20', 'P_ngen_chaud': '40000', 'P_ngen_froid': '30000', 'theta_max_rech_BE': '45', 'theta_min_fr_BE': '10',
             'Q_rest_chaud_1': '0', 'Q_rest_froid_1': '0', 'Q_attente_chaud_1': '0', 'Q_attente_froid_1': '0'}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    heat = [rng.choice([0, 1, 1, -1, -1]) * rng.randint(1, 200) * 100 for _ in range(rng.choice([1, 2, 3, 4]))]
    rest = lambda: rng.choice([0, 0, rng.randint(1, 5000)])
    return loop(*heat, Aut_ch=rng.choice([1, 1, 0]), Aut_fr=rng.choice([1, 1, 0]), theta_be=pick(rng, 14, 28, 1), P_ngen_chaud=rng.choice([0, rng.randint(5, 60) * 1000, rng.randint(5, 60) * 1000]),
                P_ngen_froid=rng.choice([0, rng.randint(5, 60) * 1000, rng.randint(5, 60) * 1000]), theta_max_rech_BE=rng.randint(30, 70), theta_min_fr_BE=rng.randint(4, 13),
                Q_rest_chaud_1=rest(), Q_rest_froid_1=rest(), Q_attente_chaud_1=rest(), Q_attente_froid_1=rest())


# Cases chosen for a reason. The name says which.
NAMED = {
    'more-heat-taken-than-given': loop(-10000, 6000),
    'more-heat-given-than-taken': loop(-6000, 10000, 2000),
    'all-machines-heat': loop(-8000, -4000),
    'all-machines-cool': loop(8000, 4000),
    'as-much-taken-as-given': loop(-6000, 6000),
    'all-at-rest': loop(0, 0),
    'heat-left-over': loop(-10000, 6000, Q_rest_chaud_1=3000, Q_rest_froid_1=700),
    'heater-off': loop(-10000, 6000, Aut_ch=0, Q_rest_chaud_1=3000, Q_attente_chaud_1=200),
    'cooler-off': loop(-6000, 10000, Aut_fr=0, Q_rest_froid_1=700, Q_attente_froid_1=200),
    'more-than-the-heater-can-give': loop(-60000),
    'more-than-the-cooler-can-take': loop(60000),
    'exactly-nominal-power': loop(-40000),
    'loop-without-a-heater': loop(-10000, 6000, P_ngen_chaud=0),
    'loop-with-a-tower': loop(-6000, 10000, P_ngen_froid=0, theta_min_fr_BE=20),
    'temperatures-that-touch': loop(-10000, 6000, theta_max_rech_BE=20, theta_min_fr_BE=20),
    'rest-just-below-zero': loop(6000, Q_rest_chaud_1='-0.0000001', Q_rest_froid_1='-0.0000001', Aut_fr=1),
    'refused-no-machines': loop(),
    'refused-half-a-season': loop(6000, Aut_ch='0.5'),
    'refused-half-a-season-for-cooling': loop(6000, Aut_fr='0.5'),
    'refused-negative-heater': loop(6000, P_ngen_chaud=-1),
    'refused-negative-cooler': loop(6000, P_ngen_froid=-1),
    'refused-heater-colder-than-the-loop': loop(6000, theta_max_rech_BE=19),
    'refused-cooler-warmer-than-the-loop': loop(6000, theta_min_fr_BE=21),
    'heater-off-and-loop-warmer-than-its-highest': loop(10000, theta_max_rech_BE='24', theta_be=26, theta_min_fr_BE=12, Aut_ch=0),
    'cooler-off-and-loop-colder-than-its-lowest': loop(-10000, theta_be=15, theta_min_fr_BE=18, Aut_fr=0),
    'no-heater-and-no-limits': loop(-10000, theta_max_rech_BE=0, P_ngen_chaud=0),
    'lowest-limit-of-the-heater': loop(-10000, theta_be=15, theta_max_rech_BE=20),
    'highest-limit-of-the-heater': loop(-10000, theta_max_rech_BE=100),
    'refused-heater-below-the-table': loop(-10000, theta_be=15, theta_max_rech_BE='19.5'),
    'refused-heater-above-the-table': loop(-10000, theta_max_rech_BE='100.5'),
    'refused-negative-rest': loop(6000, Q_rest_chaud_1=-5),
    'refused-negative-rest-of-the-cooler': loop(6000, Q_rest_froid_1=-5),
    'refused-negative-wait': loop(6000, Q_attente_chaud_1=-5),
    'refused-negative-wait-of-the-cooler': loop(6000, Q_attente_froid_1=-5),
}
