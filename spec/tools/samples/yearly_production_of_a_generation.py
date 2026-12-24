from samples import pick


def year(made=(), loops=()):
    """loops: use of the tank, solar heat, power of the pump, and the three shares."""
    names = ('id_fousto', 'Q_sol', 'P_p', 'Rat_bes_ch', 'Rat_bes_ecs', 'Rat_bes_ch_ecs')
    return {'Q_prelec': [str(x) for x in made], **{name: [str(loop[i]) for loop in loops] for i, name in enumerate(names)}}


def draw(rng):
    made = [rng.choice([0, rng.randint(1, 9000)]) for _ in range(rng.randint(0, 9))]
    if rng.random() < 0.2:
        made = [rng.randint(1, 900)] * rng.randint(1, 5)
    shares = rng.choice([lambda: '0', lambda: '1', *[lambda: pick(rng, 0, 1)] * 4])
    loops = [(rng.choice('134'), rng.choice([rng.randint(0, 9000), rng.randint(-300, 9000)]), rng.choice([0, rng.randint(20, 200)]), shares(), shares(), shares())
             for _ in range(rng.randint(0, 6))]
    return year(made, loops)


# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'nothing': year(),
    'machine-that-rests-for-an-hour': year([1500, 0, 900]),
    'one-loop-for-each-use': year(loops=[('1', 1000, 40, '0.5', '0.3', '0.4'), ('3', 2000, 60, '0.5', '0.3', '0.4'), ('4', 3000, 80, '0.5', '0.3', '0.4')]),
    'loop-that-cools-the-tank': year(loops=[('3', -150, 60, 0, 1, 1)]),
    'shares-that-are-1-but-for-rounding': year(loops=[('3', 500, 60, '1.000000001', '1.000000001', '1.000000001')]),
    'both': year([700], [('4', 800, 50, '0.2', '0.6', '0.5')]),
    'refused-machine-that-takes-electricity': year([-1]),
    'refused-pump-that-makes-electricity': year(loops=[('3', 500, -1, 0, 1, 1)]),
    'refused-share-above-1-ch': year(loops=[('3', 500, 1, '1.1', 1, 1)]),
    'refused-share-above-1-ecs': year(loops=[('3', 500, 1, 1, '1.1', 1)]),
    'refused-share-above-1-both': year(loops=[('3', 500, 1, 1, 1, '1.1')]),
    'refused-negative-share-ch': year(loops=[('3', 500, 1, '-0.1', 1, 1)]),
    'refused-negative-share-ecs': year(loops=[('3', 500, 1, 1, '-0.1', 1)]),
    'refused-negative-share-both': year(loops=[('3', 500, 1, 1, 1, '-0.1')]),
}
