from samples import pick


def groups(*rows):
    """rows: number of the use, living area and useful area of each group."""
    return {name: [str(row[i]) for row in rows] for i, name in enumerate(['Usage_number', 'SHAB_gr', 'SU_gr'])}


def draw(rng):
    return groups(*((rng.choice([1, 2, rng.randint(3, 28)]), pick(rng, 15, 400), pick(rng, 15, 400)) for _ in range(rng.randint(1, 6))))


# Cases chosen for a reason. The name says which.
NAMED = {
    'a-house-counts-its-living-area': groups((1, 100, 90)),
    'so-do-flats': groups((2, 60, 55), (2, 45, 40)),
    'use-3-counts-its-useful-area': groups((3, 100, 90)),
    'an-office-below-flats': groups((2, 60, 55), (16, 80, 120)),
    'no-useful-area-given-for-a-house': groups((1, 100, 0)),
    'no-living-area-given-for-an-office': groups((16, 0, 90)),
    'refused-no-groups': groups(),
    'refused-one-group-without-area': groups((1, 100, 90), (1, 0, 90)),
    'refused-negative-area-that-does-not-count': groups((1, 100, -1)),
}
