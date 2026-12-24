from samples import pick


def homes(count, on_each_other=0, door='none', **changes):
    """A building with this number of homes, no staff flat."""
    return {'N_log': str(count), 'N_superposes': str(on_each_other), 'porte_commune': door, 'logement_de_fonction': 'no', 'usage_choisi': 'collective-housing', 'SREF_log': '0', 'SREF_autre': '0', 'Usage_autre': '5', **changes}


def staff_flat(own, rest, **changes):
    return homes(1, **{'logement_de_fonction': 'yes', 'SREF_log': own, 'SREF_autre': rest, **changes})


def draw(rng):
    door = rng.choice(['none', 'none', 'some-homes', 'all-homes'])
    use = {'usage_choisi': rng.choice(['collective-housing', 'use-of-the-building']), 'Usage_autre': str(rng.randint(3, 28))}
    if rng.random() < 0.3:
        return staff_flat(pick(rng, 20, 170), pick(rng, 200, 5000), porte_commune=door, **use)
    count = rng.choice([1, 2, 2, 3, 3, 4, 5, 6, 12])
    return homes(count, rng.choice([0, 0, *range(2, count + 1)]), door, **use)


NAMED = {
    'one-house': homes(1),
    'two-homes-on-each-other': homes(2, 2),
    'two-homes-with-a-hall': homes(2, 0, 'all-homes'),
    'two-homes-on-each-other-with-a-hall': homes(2, 2, 'all-homes'),
    'twin-houses': homes(2),
    'row-of-five': homes(5),
    'four-homes-of-which-two-on-each-other': homes(4, 2),
    'two-stacks-of-two': homes(4, 4),
    'stack-of-three': homes(3, 3),
    'three-in-a-row-with-a-hall-for-all': homes(3, 0, 'all-homes'),
    'three-in-a-row-with-a-hall-for-two': homes(3, 0, 'some-homes'),
    'three-with-two-on-each-other-and-a-hall': homes(3, 2, 'all-homes'),
    'staff-flat-as-housing': staff_flat('90', '2000'),
    'staff-flat-with-the-use-of-the-school': staff_flat('90', '2000', usage_choisi='use-of-the-building'),
    'large-staff-flat-as-housing': staff_flat('150', '2000'),
    'staff-flat-just-below-150': staff_flat('149.9', '1500', usage_choisi='use-of-the-building', Usage_autre='24'),
    'refused-staff-flat-of-150-with-another-use': staff_flat('150', '2000', usage_choisi='use-of-the-building'),
    'refused-staff-flat-of-a-tenth': staff_flat('90', '900', usage_choisi='use-of-the-building'),
    'refused-staff-flat-without-area': staff_flat('0', '900'),
    'refused-staff-flat-in-nothing': staff_flat('90', '0'),
    'refused-two-staff-flats': staff_flat('90', '2000', N_log='2'),
    'refused-no-home': homes(0),
    'refused-half-a-home': homes('1.5'),
    'refused-one-home-on-nothing': homes(3, 1),
    'refused-more-on-each-other-than-there-are': homes(2, 3),
    'refused-negative-number': homes(3, -2),
    'refused-part-of-a-home-on-another': homes(4, '2.5'),
}
