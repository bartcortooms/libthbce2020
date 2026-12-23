from samples import pick


def building(groups):
    """groups: area, heat, cold and light of each."""
    return {name: [str(g[i]) for g in groups] for i, name in enumerate(['SREF_gr', 'B_Ch_annuel', 'B_Fr_annuel', 'B_Ecl_annuel'])}


def draw(rng):
    return building([(pick(rng, 15, 400), pick(rng, 0, 60), pick(rng, 0, 30), pick(rng, 0, 6)) for _ in range(rng.randint(1, 6))])


# Cases chosen for a reason. The name says which.
NAMED = {
    'a-house-of-one-group': building([(100, 25, 8, 1.6)]),
    'the-same-house-cut-into-two-equal-groups': building([(50, 25, 8, 1.6), (50, 25, 8, 1.6)]),
    'a-small-poor-group-beside-a-large-good-one': building([(10, 80, 0, 4), (190, 20, 10, 1)]),
    'one-group-only-heats-the-other-only-cools': building([(60, 30, 0, 0), (40, 0, 12, 0)]),
    'nothing-needed': building([(100, 0, 0, 0)]),
    'refused-no-groups': building([]),
    'refused-no-area': building([(0, 25, 8, 1.6), (100, 25, 8, 1.6)]),
    'refused-cooling-as-a-negative-number': building([(100, 25, -8, 1.6)]),
}
