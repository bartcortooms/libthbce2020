def texts(values):
    return [str(v) for v in values]


def hour(uses, fields=(), plot=(), others=(), generations=()):
    """uses: Wh of each. fields and plot: W of each set of panels. others: Wh of each other building. generations: Wh that each makes."""
    return {'W_elec_cons': texts(uses), 'P_ond': texts(fields), 'P_ond_projet': texts(plot), 'W_elec_tous_usages_autre': texts(others), 'Q_ef_prelec': texts(generations)}


def draw(rng):
    some = lambda top, most: [rng.randint(0, top) for _ in range(rng.randint(0, most))]
    uses = [rng.choice([0, rng.randint(1, 1500)]) for _ in range(rng.randint(1, 8))]
    if rng.random() < 0.5:
        return hour(uses, some(4000, 2))
    return hour(uses, some(3000, 2), some(6000, 2), some(5000, 2), some(2000, 2))


# Heating, cooling, hot water, light, fans, pumps, lifts, plug loads.
HOUSE = [600, 0, 800, 40, 35, 0, 0, 480]

# Cases chosen for a reason. The name says which.
NAMED = {
    'no-production': hour(HOUSE),
    'solar-panels-cover-a-part': hour(HOUSE, [900]),
    'solar-panels-make-too-much': hour(HOUSE, [2600]),
    'solar-panels-make-exactly-enough': hour(HOUSE, [1955]),
    'only-plug-loads-at-noon': hour([0, 0, 0, 0, 0, 0, 0, 480], [2000]),
    'plug-loads-take-their-share': hour([500, 500], [400]),
    'panels-at-night': hour(HOUSE, [0]),
    'two-sets-of-panels': hour(HOUSE, [500, 300]),
    'panels-while-nothing-is-used': hour([0, 0], [1500]),
    'generator-of-heat-and-electricity': hour(HOUSE, generations=[1000]),
    'panels-and-a-generator-make-too-much': hour(HOUSE, [3000], generations=[1000]),
    'panels-and-a-generator-are-not-enough': hour(HOUSE, [300], generations=[1000]),
    'one-building-with-panels-on-its-plot': hour(HOUSE, plot=[900]),
    'two-buildings-share-panels-on-the-plot': hour(HOUSE, [100], [3000], [5865]),
    'panels-on-the-plot-while-only-others-use-electricity': hour([0], plot=[3000], others=[1000]),
    'panels-on-the-plot-while-nobody-uses-electricity': hour([0], plot=[3000], others=[0]),
    'two-zones-of-one-building': hour([600, 480, 300, 520], [950]),
    'no-uses-given': hour([], [500]),
    'panels-on-the-plot-at-night-and-a-generator-that-rests': hour(HOUSE, plot=[0], generations=[0]),
    'panels-on-the-plot-and-hardly-any-use': hour([100], plot=[1000], others=[100]),
    'panels-on-the-plot-and-no-use': hour([0], plot=[1000], others=[100]),
    'one-use-only': hour([700], [400]),
    'two-amounts-for-one-use': hour([350, 350, 480], [400]),
    'nothing-at-all': hour([]),
    'refused-negative-use': hour([-1, 500], [100]),
    'refused-panels-that-take-electricity': hour(HOUSE, [-5]),
    'refused-panels-on-the-plot-that-take-electricity': hour(HOUSE, plot=[-5]),
    'refused-negative-use-of-another-building': hour(HOUSE, plot=[500], others=[-1]),
    'refused-negative-generator': hour(HOUSE, generations=[-1]),
}
