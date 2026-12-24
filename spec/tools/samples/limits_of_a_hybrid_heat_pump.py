from samples import pick


def case(cop, departure, defrosts='yes'):
    return {'degivre': defrosts, 'COP_pivot': str(cop), 'theta_dep_dim_ch': str(departure)}


def draw(rng):
    return case(pick(rng, 1.5, 6), pick(rng, 25, 75), rng.choice(['yes', 'no']))


# Cases chosen for a reason. The name says which.
NAMED = {
    'warm-floor': case('4.2', 35),
    'radiators': case('3.5', 55),
    'radiators-without-defrosting': case('3.5', 55, 'no'),
    'weak-machine-without-defrosting': case('2.4', 45, 'no'),
    'weak-machine': case('2.4', 45),
    'very-good-machine': case(5, 35),
    'very-good-machine-without-defrosting': case(5, 35, 'no'),
    'exactly-at-minus-5': case('4.5', '31.25'),
    'exactly-at-3-without-defrosting': case(3, 25, 'no'),
    'default-cop': case('2.8', 45),
    'refused-no-cop': case(0, 45),
    'refused-steam': case(3, 101),
    'refused-ice': case(3, -1),
}
