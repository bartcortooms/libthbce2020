from samples import pick


def pair(*surfaces, entre='two-homes'):
    """Two homes with these surfaces between them: direction, area, and where needed heated on both sides and joint."""
    rows = [(*surface, *('yes', 'none')[len(surface) - 2:]) for surface in surfaces]
    return {'entre': entre, **{name: [row[place] for row in rows] for place, name in enumerate(['sens', 'A_contact', 'chauffes', 'joint'])}}


def draw(rng):
    def area():
        return rng.choice([pick(rng, 0, 70, 1), pick(rng, 5, 20, 1), '7.5', '15', '25', '50']) if rng.random() < 0.99 else '-1'
    rows = [(rng.choice(['vertical', 'horizontal']), area(), rng.choice(['yes', 'yes', 'yes', 'no']), rng.choice(['none', 'none', 'closed', 'open'])) for _ in range(rng.choice([0, 1, 1, 2, 2, 3]))]
    return pair(*rows, entre=rng.choice(['two-homes', 'two-homes', 'two-blocks', 'other']))


NAMED = {
    'nothing-between-them': pair(),
    'twin-houses': pair(('vertical', '33')),
    'wall-of-exactly-15': pair(('vertical', '15')),
    'wall-just-below-15': pair(('vertical', '14.9')),
    'floor-of-exactly-15': pair(('horizontal', '15')),
    'floor-just-above-15': pair(('horizontal', '15.1')),
    'two-walls-of-8': pair(('vertical', '8'), ('vertical', '8')),
    'wall-of-10-and-floor-of-10': pair(('vertical', '10'), ('horizontal', '10')),
    'garage-between': pair(('vertical', '20', 'no')),
    'open-joint': pair(('vertical', '40', 'yes', 'open')),
    'closed-joint': pair(('vertical', '40', 'yes', 'closed')),
    'open-joint-in-one-of-two-walls': pair(('vertical', '20', 'yes', 'open'), ('vertical', '20')),
    'open-joint-in-the-floor-beside-a-wall': pair(('horizontal', '20', 'yes', 'open'), ('vertical', '20')),
    'open-joint-in-the-wall-under-a-floor': pair(('vertical', '20', 'yes', 'open'), ('horizontal', '20')),
    'blocks-with-three-walls-of-16': pair(('vertical', '16'), ('vertical', '16'), ('vertical', '16'), entre='two-blocks'),
    'blocks-with-a-wall-of-50': pair(('vertical', '50'), entre='two-blocks'),
    'shop-under-a-flat': pair(('horizontal', '60'), entre='other'),
    'shop-under-a-flat-of-exactly-50': pair(('horizontal', '50'), entre='other'),
    'shop-under-a-flat-of-49.9': pair(('horizontal', '49.9'), entre='other'),
    'shop-beside-a-house-of-exactly-50': pair(('vertical', '50'), entre='other'),
    'shop-beside-a-house-of-49.9': pair(('vertical', '49.9'), entre='other'),
    'shop-with-30-of-wall-and-30-of-floor': pair(('vertical', '30'), ('horizontal', '30'), entre='other'),
    'surface-of-0': pair(('vertical', '0')),
    'refused-negative-area': pair(('vertical', '-1')),
}
