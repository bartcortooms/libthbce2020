from samples import pick


def case(power):
    return {'P_PV': str(power)}


def draw(rng):
    return case(rng.choice((pick(rng, 0, 100, 2), pick(rng, 100, 6000, 2))))


# Cases chosen for a reason. The name says which.
NAMED = {
    'sunny-hour': case(1250.5),
    'night': case(0),
    'weak-sun': case(3.2),
    'more-sun-than-a-tank-of-51-l-can-take': case(5800),
    'refused-negative-power': case(-1),
}
