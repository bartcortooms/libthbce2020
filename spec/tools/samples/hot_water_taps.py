KINDS = ['showers', 'small-bath', 'standard-bath', 'large-bath', 'none']
USES = ['house', 'collective', 'office', 'lodging-or-sport', 'nursery', 'other']


def draw(rng):
    def shares():
        if rng.random() < 0.3:
            return rng.choice([(1, 0, 0), (0, 1, 0), (0, 0, 1)])
        if rng.random() < 0.1:
            return 0.333, 0.333, 0.333
        first = rng.randint(0, 100)
        second = rng.randint(0, 100 - first)
        return first / 100, second / 100, (100 - first - second) / 100

    n = rng.choice([1, 1, 1, 2, 3])
    taps = [shares() for _ in range(n)]
    return {
        'Usage_zone': rng.choice(USES + ['house', 'house', 'collective']),
        **{name: [str(row[i]) for row in taps] for i, name in enumerate(['part_melangeur', 'part_mitigeur', 'part_temporisateur'])},
        'App_ecs': [rng.choice(KINDS) for _ in range(n)],
    }


def taps(ordinary, economical, timed):
    return {'part_melangeur': [ordinary], 'part_mitigeur': [economical], 'part_temporisateur': [timed]}


HOUSE = {'Usage_zone': 'house', **taps('0', '1', '0'), 'App_ecs': ['showers']}
PLAIN = {'Usage_zone': 'house', **taps('1', '0', '0'), 'App_ecs': ['standard-bath']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'house-with-showers-and-thermostatic-taps': HOUSE,
    'house-with-ordinary-taps-and-a-bath': PLAIN,
    'house-with-ordinary-taps-and-showers': {**PLAIN, 'App_ecs': ['showers']},
    'house-with-a-small-bath': {**PLAIN, 'App_ecs': ['small-bath']},
    'house-with-a-large-bath': {**PLAIN, 'App_ecs': ['large-bath']},
    'thermostatic-taps-and-a-large-bath': {**HOUSE, 'App_ecs': ['large-bath']},
    'timed-taps-and-showers': {**HOUSE, **taps('0', '0', '1')},
    'thermostatic-shower-and-ordinary-kitchen-tap': {**HOUSE, **taps('0.3', '0.7', '0')},
    'three-kinds-of-taps': {**HOUSE, **taps('0.2', '0.5', '0.3'), 'App_ecs': ['small-bath']},
    'house-with-two-systems': {'Usage_zone': 'house', 'part_melangeur': ['0', '1'], 'part_mitigeur': ['1', '0'], 'part_temporisateur': ['0', '0'],
                               'App_ecs': ['showers', 'none']},
    'flats-with-showers': {**HOUSE, 'Usage_zone': 'collective'},
    'flats-with-a-large-bath-in-one': {**HOUSE, 'Usage_zone': 'collective', 'App_ecs': ['large-bath']},
    'office-with-showers': {**HOUSE, 'Usage_zone': 'office'},
    'office-with-small-bath': {**HOUSE, 'Usage_zone': 'office', 'App_ecs': ['small-bath']},
    'hotel-with-showers': {**HOUSE, 'Usage_zone': 'lodging-or-sport'},
    'nursery-with-small-bath': {**HOUSE, 'Usage_zone': 'nursery', 'App_ecs': ['small-bath']},
    'shop-with-timed-taps': {**HOUSE, 'Usage_zone': 'other', **taps('0', '0', '1'), 'App_ecs': ['none']},
    'three-shares-of-0.333': {**HOUSE, **taps('0.333', '0.333', '0.333')},
    'group-without-hot-water': {'Usage_zone': 'house', 'part_melangeur': [], 'part_mitigeur': [], 'part_temporisateur': [], 'App_ecs': []},
    'refused-three-shares-of-0.33': {**HOUSE, **taps('0.33', '0.33', '0.33')},
    'refused-shares-above-1-in-total': {**HOUSE, **taps('0.5', '0.4', '0.2')},
    'refused-negative-ordinary-taps': {**HOUSE, **taps('-0.1', '0.6', '0.5')},
    'refused-negative-thermostatic-taps': {**HOUSE, **taps('0.6', '-0.1', '0.5')},
    'refused-negative-timed-taps': {**HOUSE, **taps('0.5', '0.6', '-0.1')},
    'refused-ordinary-taps-above-1': {**HOUSE, **taps('1.001', '0', '0')},
    'refused-thermostatic-taps-above-1': {**HOUSE, **taps('0', '1.001', '0')},
    'refused-timed-taps-above-1': {**HOUSE, **taps('0', '0', '1.001')},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: abs(part_melangeur + part_mitigeur + part_temporisateur - 1) <= 1 / 900 -> abs(part_melangeur + part_mitigeur + part_temporisateur - 1) < 1 / 900':
        'No sum of decimal shares differs from 1 by exactly 1/900.',
}
