from samples import pick

PLACES = ['heated-room', 'unheated-or-outdoors', 'wall', 'wall-warm-side', 'wall-cold-side', 'landing-duct', 'dwelling-duct']


def network(*stretches):
    """Each stretch: (place, length, R_1, R_paroi, landing). The last three only where they count."""
    rows = [(*s, *('0', '0', 'heated')[len(s) - 2:]) for s in stretches]
    return {'place': [r[0] for r in rows], 'L': [r[1] for r in rows], 'R_1': [r[2] for r in rows], 'R_paroi': [r[3] for r in rows], 'landing': [r[4] for r in rows]}


def draw(rng):
    rows = []
    for _ in range(rng.choice([1, 1, 2, 3, 4, 5]) if rng.random() < 0.97 else 0):
        place = rng.choice(PLACES + ['wall', 'wall'])
        whole = rng.randint(1, 80) / 10
        part = rng.choice([whole / 2, round(rng.uniform(0, whole), 1), 0, whole])
        if rng.random() < 0.02:
            part = whole + 1
        if place != 'wall' and rng.random() < 0.7:
            whole = part = 0
        rows.append((place, pick(rng, 0, 40), str(round(part, 2)), str(whole), rng.choice(['heated', 'unheated'])))
    return network(*rows)


# Cases chosen for a reason. The name says which.
NAMED = {
    'pipes-in-the-rooms': network(('heated-room', '24')),
    'pipes-in-a-cellar': network(('unheated-or-outdoors', '18.5')),
    'house-with-a-cellar': network(('heated-room', '12'), ('unheated-or-outdoors', '8'), ('wall', '3', '0.2', '4.2')),
    'in-the-floor-above-its-insulation': network(('wall', '10', '0.1', '3.1')),
    'in-the-floor-between-two-insulations': network(('wall', '10', '1', '3.5')),
    'in-the-insulation-near-the-rooms': network(('wall', '10', '1.2', '3.2')),
    'in-the-insulation-near-the-slab': network(('wall', '10', '2.7', '3')),
    'in-the-floor-under-its-insulation': network(('wall', '10', '3.1', '3.2')),
    'exactly-in-the-middle': network(('wall', '10', '1.5', '3')),
    'just-inside': network(('wall', '10', '1.4999', '3')),
    'just-outside': network(('wall', '10', '1.5001', '3')),
    'at-the-faces-of-the-wall': network(('wall', '4', '0', '2.5'), ('wall', '7', '2.5', '2.5')),
    'warm-side-behind-thick-masonry': network(('wall-warm-side', '10', '1', '1.73')),
    'cold-side-in-aerated-concrete': network(('wall-cold-side', '10', '2', '4.5')),
    'heated-landing': network(('landing-duct', '30', '0', '0', 'heated'), ('dwelling-duct', '12')),
    'unheated-landing': network(('landing-duct', '30', '0', '0', 'unheated'), ('dwelling-duct', '12', '0', '0', 'unheated')),
    'landing-counts-only-for-its-duct': network(('heated-room', '5', '0', '0', 'unheated'), ('unheated-or-outdoors', '6', '0', '0', 'heated'), ('wall', '7', '2', '3', 'heated'), ('wall', '8', '1', '3', 'unheated')),
    'resistances-count-only-in-a-wall': network(('heated-room', '5', '2', '3'), ('unheated-or-outdoors', '6', '1', '3'), ('landing-duct', '7', '1', '3', 'unheated')),
    'no-length': network(('wall', '0', '1', '3')),
    'no-pipes': network(),
    'refused-negative-resistance': network(('wall', '5', '-0.1', '3')),
    'refused-negative-wall': network(('heated-room', '5', '0', '-1')),
    'refused-wall-without-resistance': network(('wall', '5', '0', '0')),
    'refused-pipe-beyond-the-wall': network(('wall', '5', '3.1', '3')),
    'refused-negative-length': network(('heated-room', '-1')),
}
