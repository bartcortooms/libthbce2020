def hour(made, heating, hot_water, *groups):
    """Each group: demand and share for heating, then for hot water."""
    columns = [[str(g[i]) for g in groups] for i in range(4)]
    return {'Q_prelec': [str(q) for q in made], 'A_dess_ch': [str(a) for a in heating], 'A_dess_ecs': [str(a) for a in hot_water],
            'Q_req_gr_ch': columns[0], 'Rat_bes_ch': columns[1], 'Q_req_gr_ecs': columns[2], 'Rat_bes_ecs': columns[3]}


def shares(rng, count):
    cuts = sorted(rng.randint(0, 100) for _ in range(count - 1))
    return [str((b - a) / 100) for a, b in zip([0, *cuts], [*cuts, 100])]


def draw(rng):
    count = rng.randint(1, 4)
    heats, makes = rng.choice(((True, True), (True, True), (True, False), (False, True)))

    def service(there):
        if not there:
            return [0] * count, [0] * count, []
        part, total = shares(rng, count), rng.choice((0, rng.randint(1, 90) * 100))
        return [round(float(p) * total) for p in part], part, [rng.randint(50, 900) for _ in range(rng.randint(1, 2))]
    asked, part, area = service(heats)
    asked_e, part_e, area_e = service(makes)
    return hour([rng.choice((0, rng.randint(1, 9000))) for _ in range(rng.randint(0, 2))], area, area_e, *zip(asked, part, asked_e, part_e))


# The numbers in the comments are worked out by hand from Eqs. 1492 and 1493.
NAMED = {
    'one-group': hour([1800], [120], [120], (5000, 1, 400, 1)),
    # 3750 and 4250 of 8000
    'two-groups': hour([2000], [300], [300], (3000, '0.6', 750, '0.25'), (2000, '0.4', 2250, '0.75')),
    # 1000 of 4000 and 3000 of 4000
    'heating-only': hour([1200, 400], [300], [], (1000, '0.25', 0, 0), (3000, '0.75', 0, 0)),
    'hot-water-only': hour([1200], [], [300], (0, 0, 1000, '0.25'), (0, 0, 3000, '0.75')),
    # (300 * 0.25 + 100 * 0.75) / 400 = 0.375
    'nobody-asks': hour([800], [300], [100], (0, '0.25', 0, '0.75'), (0, '0.75', 0, '0.25')),
    'nobody-asks-two-networks': hour([800], [200, 100], [60, 40], (0, '0.25', 0, '0.75'), (0, '0.75', 0, '0.25')),
    'nobody-asks-for-heating-only': hour([0], [300], [], (0, '0.25', 0, 0), (0, '0.75', 0, 0)),
    'only-one-service-is-asked': hour([800], [300], [100], (0, '0.25', 600, '0.75'), (0, '0.75', 200, '0.25')),
    'network-without-floor-area': hour([800], [300, 0], [0, 100], (0, '0.25', 0, '0.75'), (0, '0.75', 0, '0.25')),
    'no-machine': hour([], [300], [], (1000, '0.25', 0, 0), (3000, '0.75', 0, 0)),
    'refused-no-group': hour([800], [300], [100]),
    'refused-negative-electricity': hour([-1], [300], [], (1000, 1, 0, 0)),
    'refused-negative-heating': hour([800], [300], [100], (-1, '0.5', 10, '0.5'), (10, '0.5', 10, '0.5')),
    'refused-negative-hot-water': hour([800], [300], [100], (10, '0.5', -1, '0.5'), (10, '0.5', 10, '0.5')),
    'refused-negative-share': hour([800], [300], [], (10, '-0.5', 0, 0), (10, '1.5', 0, 0)),
    'refused-share-above-1': hour([800], [], [100], (0, '1.5', 10, 1)),
    'refused-negative-share-of-hot-water': hour([800], [300], [], (10, 1, 0, '-0.5')),
    'refused-share-of-hot-water-above-1': hour([800], [300], [], (10, 1, 0, '1.5')),
    'refused-negative-area': hour([800], [300, -1], [], (10, 1, 0, 0)),
    'refused-negative-area-for-hot-water': hour([800], [300], [100, -1], (10, 1, 0, 1)),
    'refused-no-area': hour([800], [0], [0], (10, 1, 10, 1)),
    'refused-shares-below-1': hour([800], [300], [], (10, '0.5', 0, 0), (10, '0.4', 0, 0)),
    'refused-shares-of-hot-water-below-1': hour([800], [], [300], (0, 0, 10, '0.5'), (0, 0, 10, '0.4')),
}

ROUNDING = 'Only a margin for rounding. No case lies exactly a billionth away.'
AT_THE_LIMIT = {
    'domain: Rat_bes_ch <= 1 + 1e-09 -> Rat_bes_ch < 1 + 1e-09': ROUNDING,
    'domain: Rat_bes_ecs <= 1 + 1e-09 -> Rat_bes_ecs < 1 + 1e-09': ROUNDING,
    'domain: abs(sum_over(group, Rat_bes_ch) - 1) <= 1e-09 -> abs(sum_over(group, Rat_bes_ch) - 1) < 1e-09': ROUNDING,
    'domain: abs(sum_over(group, Rat_bes_ecs) - 1) <= 1e-09 -> abs(sum_over(group, Rat_bes_ecs) - 1) < 1e-09': ROUNDING,
}
