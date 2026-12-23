from samples import pick


def groups(*items):
    return {'A_gr': [str(area) for area, _ in items], 'dans_batiment': [inside for _, inside in items]}


def draw(rng):
    outside = rng.choice((0, 0.3, 1))
    return groups(*((pick(rng, 15, 400), 'no' if rng.random() < outside else 'yes') for _ in range(rng.randint(1, 5))))


NAMED = {
    'one-group': groups((90, 'yes')),
    # 60 and 180 of 240: a quarter and three quarters
    'two-groups': groups((60, 'yes'), (180, 'yes')),
    # The third group is served from the building next door and does not count in the sum
    'a-group-in-another-building': groups((60, 'yes'), (180, 'yes'), (500, 'no')),
    'all-groups-in-other-buildings': groups((60, 'no'), (180, 'no')),
    'refused-no-group': groups(),
    'refused-no-floor': groups((0, 'yes'), (180, 'yes')),
}
