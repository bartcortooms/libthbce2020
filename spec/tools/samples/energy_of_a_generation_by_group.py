def cell(service, heaters, *groups):
    return {'id_fonction': service, 'Q_cef': [str(q) for q in heaters], 'Rat_bes': [str(share) for share, _ in groups], 'Q_cef_BE': [str(own) for _, own in groups]}


def draw(rng):
    count = rng.randint(1, 5)
    cuts = sorted(rng.randint(0, 100) for _ in range(count - 1))
    shares = [str((b - a) / 100) for a, b in zip([0, *cuts], [*cuts, 100])]
    loop = [rng.choice((0, rng.randint(1, 900))) for _ in shares] if rng.random() < 0.4 else [0] * count
    rest = [] if sum(loop) and rng.random() < 0.3 else [rng.choice((0, rng.randint(1, 9000))) for _ in range(rng.randint(1, 3))]
    return cell(rng.choice(('heating', 'cooling', 'hot-water')), [*rest, *(q for q in loop if q)], *zip(shares, loop))


# The numbers in the comments are worked out by hand from Eqs. 1484 to 1491.
NAMED = {
    'one-group': cell('heating', [1800], (1, 0)),
    # 0.25 and 0.75 of 4000
    'gas-of-a-shared-boiler': cell('heating', [4000], ('0.25', 0), ('0.75', 0)),
    'two-boilers-for-hot-water': cell('hot-water', [3000, 1000], ('0.5', 0), ('0.5', 0), (0, 0)),
    'cold-from-a-network': cell('cooling', [900], ('0.2', 0), ('0.3', 0), ('0.5', 0)),
    'nothing-used': cell('heating', [0], ('0.25', 0), ('0.75', 0)),
    'no-heater': cell('heating', [], ('0.25', 0), ('0.75', 0)),
    # A boiler of 1000 keeps the loop warm. 0.25 * 1000 + 300 = 550, and 0.75 * 1000 + 100 = 850
    'heat-pumps-on-a-loop': cell('heating', [1000, 300, 100], ('0.25', 300), ('0.75', 100)),
    'heat-pumps-on-a-loop-that-cool': cell('cooling', [1000, 300, 100], ('0.25', 300), ('0.75', 100)),
    'only-heat-pumps-on-a-loop': cell('heating', [300, 100], ('0.25', 300), ('0.75', 100)),
    # Eq. 1490: a single machine of the second group
    'one-machine-on-a-loop': cell('heating', [100], ('0.25', 0), ('0.75', 100)),
    # Eq. 1486 has no term for the loop: 0.25 and 0.75 of 1400
    'hot-water-from-a-loop': cell('hot-water', [1000, 300, 100], ('0.25', 300), ('0.75', 100)),
    'refused-no-group': cell('heating', [1000]),
    'refused-shares-below-1': cell('heating', [1000], ('0.25', 0), ('0.7', 0)),
    'refused-shares-above-1': cell('heating', [1000], ('0.25', 0), ('0.8', 0)),
    'refused-negative-share': cell('heating', [1000], ('-0.25', 0), ('1.25', 0)),
    'refused-share-above-1-with-a-negative-one': cell('heating', [1000], ('1.5', 0), ('-0.5', 0)),
    'refused-negative-energy': cell('heating', [-1, 1000], ('0.25', 0), ('0.75', 0)),
    'refused-negative-energy-on-the-loop': cell('heating', [1000], ('0.25', -1), ('0.75', 0)),
    'refused-more-on-the-loop-than-in-all': cell('heating', [300], ('0.25', 300), ('0.75', 100)),
}

ROUNDING = 'Only a margin for rounding. No case lies exactly a billionth away.'
AT_THE_LIMIT = {
    'domain: Rat_bes <= 1 + 1e-09 -> Rat_bes < 1 + 1e-09': ROUNDING,
    'domain: abs(sum_over(group, Rat_bes) - 1) <= 1e-09 -> abs(sum_over(group, Rat_bes) - 1) < 1e-09': ROUNDING,
}
