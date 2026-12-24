from samples import pick

LISTED = ['3', '4', '5', '6', '7', '17', '22', '23', '24']


def building(*floors, **changes):
    """An office without hot water, with these floor areas."""
    return {'Usage_number': '3', 'has_hot_water': 'no', 'is_extension': 'no', 'S_level': list(floors), 'S_other': '0', **changes}


def draw(rng):
    floors = [rng.choice([pick(rng, 0, 400), pick(rng, 50, 3000), str(rng.choice([150, 250, 375, 750, 1500, 2250]))]) for _ in range(rng.choice([1, 1, 2, 3, 4, 6]))]
    return building(*floors,
                    S_other=rng.choice(['0', '0', '0', pick(rng, 0, 1500)]) if rng.random() < 0.98 else '-1',
                    Usage_number=rng.choice(LISTED) if rng.random() < 0.93 else str(rng.randint(1, 28)),
                    has_hot_water='no' if rng.random() < 0.97 else 'yes',
                    is_extension='no' if rng.random() < 0.97 else 'yes')


# Cases chosen for a reason. The name says which.
NAMED = {
    'small-office': building('300'),
    'small-office-on-three-floors': building('200', '200', '200'),
    'just-below-750': building('374.9', '375'),
    'exactly-750-on-one-floor': building('750'),
    'exactly-750-on-three-floors': building('250', '250', '250'),
    'just-above-750-on-two-floors': building('375', '375.1'),
    'one-floor-of-900': building('900'),
    'one-floor-of-1500': building('1500'),
    'one-floor-of-1500.1': building('1500.1'),
    'large-ground-floor': building('2000', '800', '120', Usage_number='17'),
    'floor-without-reference-area': building('0', '900', '700'),
    'shop-under-flats': building('150', '150', S_other='1700', Usage_number='17'),
    'office-that-reaches-750-with-the-rest': building('200', '200', S_other='350'),
    'office-just-above-750-with-the-rest': building('200', '200', S_other='350.1'),
    'refused-negative-rest': building('300', S_other='-10'),
    'refused-only-other-uses': building('0', S_other='500'),
    'primary-school': building('640', '610', Usage_number='4'),
    'secondary-school': building('1640', '1610', Usage_number='5'),
    'library': building('500', Usage_number='6'),
    'university': building('1200', '1200', '1200', Usage_number='7'),
    'airport': building('9000', '4200', Usage_number='22'),
    'factory-day-and-night': building('5000', Usage_number='23'),
    'workshop': building('740', Usage_number='24'),
    'refused-house': building('120', Usage_number='1'),
    'refused-flats': building('900', Usage_number='2'),
    'refused-hotel': building('900', Usage_number='8'),
    'refused-nursery': building('300', Usage_number='12'),
    'refused-sports-hall': building('900', Usage_number='25'),
    'refused-with-hot-water': building('300', has_hot_water='yes'),
    'refused-extension': building('300', is_extension='yes'),
    'refused-negative-area': building('300', '-10'),
    'refused-no-floor': building(),
    'refused-no-area': building('0', '0'),
}
