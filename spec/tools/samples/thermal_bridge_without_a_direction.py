from samples import pick

DIRECTIONS = ['south', 'west', 'north', 'east']


def bridge(length, direction):
    return {'direction': direction, 'l_entered': length}


def draw(rng):
    return bridge('-1' if rng.random() < 0.03 else pick(rng, 0, 400), rng.choice(DIRECTIONS))


# Cases chosen for a reason. The name says which.
NAMED = {
    **{f'edge-of-a-floor-{d}': bridge('46', d) for d in DIRECTIONS},
    'no-length': bridge('0', 'east'),
    'length-that-leaves-decimals': bridge('0.1', 'west'),
    'refused-negative-length': bridge('-4', 'south'),
}
