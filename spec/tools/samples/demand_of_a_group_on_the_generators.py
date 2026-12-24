from samples import pick


def network(rng):
    sign, kind = rng.choice(((1, 'heating'), (1, 'heating'), (-1, 'cooling')))
    alone = rng.random() < 0.4
    own = 0 if rng.random() < 0.25 else rng.randint(1, 4000)
    others = 0 if alone else rng.choice((0, rng.randint(1, 6000)))
    losses = rng.choice((0, 0, rng.randint(1, 300)))
    return (kind, *(str(sign * value) for value in (own, own + others, own + others + losses)), '1' if alone else pick(rng, 0.05, 0.95, 2))


def group(*networks):
    names = ('id_fonction', 'Q_sys_gr', 'Q_sys_ds_req', 'Q_sys_dp', 'Rat_surf_dess')
    return {name: [one[i] for one in networks] for i, name in enumerate(names)}


def draw(rng):
    return group(*(network(rng) for _ in range(rng.choice((1, 1, 2, 3)))))


# The numbers in the comments are worked out by hand from Eqs. 893, 996, 999, 1002 and 2499.
NAMED = {
    'house-of-one-group': group(('heating', '1800', '1800', '1800', '1')),
    'no-demand': group(('heating', '0', '0', '0', '1')),
    # 600 of 2400 is a quarter
    'one-of-two-groups': group(('heating', '600', '2400', '2400', '0.4')),
    # A quarter of 2400 + 200 = 650
    'one-of-two-groups-with-losses-of-the-shared-pipes': group(('heating', '600', '2400', '2600', '0.4')),
    # Nobody asks: 0.4 of 200 = 80
    'shared-pipes-that-only-lose-heat': group(('heating', '0', '0', '200', '0.4')),
    # A group that asks nothing pays nothing, although it has 0.4 of the floor
    'neighbours-that-are-heated': group(('heating', '0', '1500', '1650', '0.4')),
    'radiators-and-a-stove': group(('heating', '700', '700', '700', '1'), ('heating', '900', '900', '900', '1')),
    # 1/4 of 2600 and 1/2 of 1000 = 1150
    'two-generations-for-several-groups': group(('heating', '600', '2400', '2600', '0.4'), ('heating', '500', '1000', '1000', '0.3')),
    # 300 of 1200 is a quarter of 1300 = 325, and positive
    'cooling': group(('cooling', '-300', '-1200', '-1300', '0.4')),
    'heating-and-cooling-in-one-hour': group(('heating', '600', '2400', '2600', '0.4'), ('cooling', '-300', '-1200', '-1300', '0.4')),
    'cooling-that-only-gains-heat': group(('cooling', '0', '0', '-50', '0.4')),
    'network-that-reaches-no-floor-of-the-group': group(('heating', '0', '0', '200', '0')),
    'no-network': group(),
    'refused-negative-heating': group(('heating', '-5', '100', '100', '0.4')),
    'refused-positive-cooling': group(('cooling', '-5', '-100', '100', '0.4')),
    'refused-negative-heating-of-all': group(('heating', '0', '-100', '100', '0.4')),
    'refused-negative-heating-of-the-shared-network': group(('heating', '5', '100', '-100', '0.4')),
    'refused-positive-cooling-of-the-group': group(('cooling', '5', '-100', '-100', '0.4')),
    'refused-positive-cooling-of-all': group(('cooling', '0', '100', '-100', '0.4')),
    'refused-group-that-asks-more-than-all': group(('heating', '101', '100', '110', '0.4')),
    'refused-share-of-area-above-1': group(('heating', '50', '100', '100', '1.1')),
    'refused-negative-share-of-area': group(('heating', '50', '100', '100', '-0.1')),
}
