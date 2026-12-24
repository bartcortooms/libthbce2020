from samples import pick


def hours(fans, light):
    return {'Pvent': [str(x) for x in fans], 'Pecapp': [str(x) for x in light]}


def draw(rng):
    n = rng.randint(1, 12)
    if rng.random() < 0.2:
        return hours([pick(rng, 0, 900)] * n, [pick(rng, 0, 900)] * n)
    return hours([rng.choice(['0', pick(rng, 1, 5000)]) for _ in range(n)], [rng.choice(['0', pick(rng, 1, 3000)]) for _ in range(n)])


# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'three-hours': hours([500, 0, 1200], [300, 60, 300]),
    'no-fans': hours([0, 0], [300, 30]),
    'refused-fans-that-make-electricity': hours([-1], [10]),
    'refused-lamps-that-make-electricity': hours([10], [-1]),
}
