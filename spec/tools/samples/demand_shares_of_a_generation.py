from samples import pick


def generation(service, *networks):
    names = ('Q_sys', 'A_dess', 'Rat_bes_dp_gr')
    return {'id_fonction': service, **{name: [str(one[i]) for one in networks] for i, name in enumerate(names)}}


def draw(rng):
    service = rng.choice(('heating', 'cooling', 'hot-water'))
    sign, quiet, alone = -1 if service == 'cooling' else 1, rng.random() < 0.25, rng.random()
    share = lambda: '1' if alone < 0.15 else '0' if alone > 0.9 or rng.random() < 0.15 else pick(rng, 0.05, 0.95, 2)
    return generation(service, *((0 if quiet or rng.random() < 0.2 else sign * rng.randint(1, 9000), rng.randint(20, 900), share()) for _ in range(rng.choice((1, 2, 2, 3)))))


# The numbers in the comments are worked out by hand from Eqs. 990 to 1004.
NAMED = {
    'one-group-alone': generation('heating', (1800, 90, 1)),
    'one-group-alone-without-demand': generation('hot-water', (0, 90, 1)),
    # A flat that asks a quarter of one network
    'one-network-for-several-flats': generation('heating', (2600, 400, '0.25')),
    # 3000/4000 * 0.2 + 1000/4000 * 0.6 = 0.3, so 1200 of 4000
    'two-networks': generation('heating', (3000, 100, '0.2'), (1000, 300, '0.6')),
    # Nobody asks: 100/400 * 0.2 + 300/400 * 0.6 = 0.5
    'two-networks-without-demand': generation('heating', (0, 100, '0.2'), (0, 300, '0.6')),
    # The network that asks decides alone, whatever the floor areas
    'one-of-two-networks-at-rest': generation('heating', (0, 100, '0.2'), (1000, 300, '0.6')),
    'smallest-demand': generation('hot-water', ('0.001', 100, '0.2'), (0, 300, '0.6')),
    'network-of-other-groups': generation('hot-water', (500, 60, '0.5'), (1500, 180, 0)),
    'group-that-is-not-reached': generation('hot-water', (500, 60, 0)),
    # As two-networks, with the sign of cold turned
    'cooling': generation('cooling', (-3000, 100, '0.2'), (-1000, 300, '0.6')),
    'cooling-without-demand': generation('cooling', (0, 100, '0.2'), (0, 300, '0.6')),
    'network-that-serves-no-area': generation('heating', (0, 0, '0.2'), (0, 300, '0.6')),
    'refused-no-network': generation('heating'),
    'refused-no-area': generation('heating', (100, 0, '0.2')),
    'refused-negative-area': generation('heating', (100, -1, '0.2'), (100, 5, '0.2')),
    'refused-negative-heating': generation('heating', (-1, 100, '0.2')),
    'refused-negative-hot-water': generation('hot-water', (-1, 100, '0.2')),
    'refused-positive-cooling': generation('cooling', (1, 100, '0.2')),
    'refused-share-above-1': generation('heating', (100, 100, '1.1')),
    'refused-negative-share': generation('heating', (100, 100, '-0.1')),
}

AT_THE_LIMIT = {
    'domain: Rat_bes_dp_gr <= 1 + 1e-09 -> Rat_bes_dp_gr < 1 + 1e-09': 'Only a margin for rounding. No case lies exactly a billionth away.',
}
