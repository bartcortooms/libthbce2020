from samples import pick


def ground(month, coldest, low, high):
    return {'IMOIS': str(month), 'id_mois_mini': str(coldest), 'theta_min_source': str(low), 'theta_max_source': str(high)}


def draw(rng):
    low = pick(rng, -4, 15)
    return ground(rng.randint(1, 12), rng.randint(1, 12), low, rng.choice([low, str(round(float(low) + rng.uniform(0, 15), 1))]) if rng.random() < 0.3 else str(round(float(low) + rng.uniform(1, 15), 1)))


# Cases chosen for a reason. The name says which.
NAMED = {
    'coldest-month': ground(2, 2, 8, 14),
    'month-after-the-coldest': ground(3, 2, 8, 14),
    'month-before-the-coldest': ground(1, 2, 8, 14),
    'quarter-of-a-year-later': ground(5, 2, 8, 14),
    'warmest-month': ground(8, 2, 8, 14),
    'coldest-in-december-seen-from-january': ground(1, 12, 6, 13),
    'soil-below-zero': ground(1, 1, -3, 12),
    'water-that-is-always-the-same': ground(7, 2, 12, 12),
    'loop-that-is-coldest-in-summer': ground(12, 7, 20, 30),
    'refused-month-0': ground(0, 2, 8, 14),
    'refused-month-13': ground(13, 2, 8, 14),
    'refused-half-a-month': ground('2.5', 2, 8, 14),
    'refused-coldest-month-0': ground(3, 0, 8, 14),
    'refused-coldest-month-13': ground(3, 13, 8, 14),
    'refused-coldest-half-month': ground(3, '1.5', 8, 14),
    'refused-lowest-above-highest': ground(3, 2, 14, 8),
}
