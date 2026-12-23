from decimal import Decimal as D

from samples import pick

NAMES = ['categorie_CE1_CE2', 'SREF_gr', 'A_gr_opv', 'A_gr_ophh', 'A_gr_ophb', 'A_baies_sud', 'A_baies_nord', 'A_baies_ouest', 'A_baies_est',
         'A_baies_h', 'L_gr_pt', 'Q_4Pa_surf']


def zone(groups, usage='1'):
    """groups: category, floor, vertical walls, roofs, lowest floors, windows to the south, north, west, east and in the roof, bridges, leak."""
    given = {'Usage_number': usage, **{name: [str(g[i]) for g in groups] for i, name in enumerate(NAMES)}}

    def total(*names):
        return [str(sum(D(given[name][i]) for name in names)) for i in range(len(groups))]

    given['A_gr_op'] = total('A_gr_opv', 'A_gr_ophh', 'A_gr_ophb')
    given['A_baies_v'] = total('A_baies_sud', 'A_baies_nord', 'A_baies_ouest', 'A_baies_est')
    given['A_baies'] = total('A_baies_v', 'A_baies_h')
    return given


def draw(rng):
    def glass():
        return '0' if rng.random() < 0.2 else pick(rng, 1, 12)

    return zone([(rng.choice([1, 1, 2]), pick(rng, 20, 200), pick(rng, 20, 150), pick(rng, 0, 100), pick(rng, 0, 100), glass(), glass(), glass(), glass(),
                  '0' if rng.random() < 0.6 else pick(rng, 1, 5), pick(rng, 10, 90), pick(rng, 0.2, 1.7)) for _ in range(rng.randint(1, 4))],
                str(rng.choice([1, 1, 2, rng.randint(3, 28)])))


HOUSE = (1, 100, 105, 60, 60, 10, 2, 4, 3, 0, 60, 0.5)

# Cases chosen for a reason. The name says which.
NAMED = {
    'a-house-of-one-group': zone([HOUSE]),
    'a-house-with-roof-windows': zone([(*HOUSE[:9], 3, 60, 0.5)]),
    'all-windows-to-the-south': zone([(1, 100, 105, 60, 60, 18, 0, 0, 0, 0, 60, 0.5)]),
    'a-small-leaky-group-beside-a-large-tight-one': zone([(1, 90, 80, 50, 50, 10, 2, 4, 3, 0, 50, 0.4), (2, 10, 20, 10, 10, 0, 1, 0, 0, 0, 12, 1.6)]),
    'flats-of-both-categories': zone([(1, 60, 40, 0, 0, 6, 0, 2, 0, 0, 20, 1), (2, 45, 30, 0, 0, 0, 5, 0, 2, 0, 18, 1)], usage='2'),
    'offices-of-both-categories': zone([(1, 200, 90, 0, 0, 20, 10, 5, 5, 0, 70, 1.7), (2, 150, 60, 150, 0, 0, 20, 5, 5, 0, 60, 1.7)], usage='16'),
    'no-windows': zone([(1, 40, 60, 40, 40, 0, 0, 0, 0, 0, 30, 0.6)], usage='3'),
    'a-group-without-floor-area': zone([HOUSE, (1, 0, 8, 0, 0, 0, 1, 0, 0, 0, 5, 0.5)]),
    'walls-that-do-not-leak': zone([(*HOUSE[:11], 0)]),
    'a-zone-that-touches-the-outdoors-nowhere': zone([(1, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1)], usage='2'),
    'only-a-lowest-floor': zone([(1, 50, 0, 0, 50, 0, 0, 0, 0, 0, 0, 1)], usage='2'),
    'refused-no-floor-area': zone([(1, 0, *HOUSE[2:])]),
    'refused-no-groups': zone([]),
    'refused-negative-window': zone([(*HOUSE[:6], -1, *HOUSE[7:])]),
    'refused-opaque-walls-that-do-not-add-up': {**zone([HOUSE]), 'A_gr_op': ['300']},
    'refused-roof-windows-spread-over-the-directions': {**zone([(*HOUSE[:9], 3, 60, 0.5)]), 'A_baies_sud': ['13']},
    'refused-windows-that-do-not-add-up': {**zone([HOUSE]), 'A_baies': ['25']},
}

# Comparisons that give the same result either way.
AT_THE_LIMIT = {'domain: SREF_zn > 0 -> SREF_zn >= 0': 'Without a floor the ratios divide by zero, which is refused too.'}
