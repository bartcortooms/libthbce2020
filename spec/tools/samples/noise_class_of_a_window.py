from samples import pick

# Greatest distance of each category, for drawing only.
FAR = {'1': 700, '2': 500, '3': 250, '4': 100, '5': 30}


def draw(rng):
    beta = rng.choice(['90', '90', '90', '60', '65', '45', '30', '0'])
    roads = []
    # Distances from 5 m, and angles up to 150 degrees, leave room for the properties that move them.
    for _ in range(rng.choice([0, 1, 1, 2, 3, 8])):
        category = rng.choice(list(FAR))
        rear = rng.random() < 0.2
        seen = not rear and rng.random() < 0.6
        roads.append((category, pick(rng, 5, FAR[category] * 1.2, 0), pick(rng, 5, 150, 0) if seen else rng.choice(['0', pick(rng, 5, 150, 0)]),
                      'yes' if seen else 'no', 'yes' if rear else 'no'))
    return {**listed(roads), 'beta_b': beta, 'zone_PEB': rng.choice(['outside', 'outside', 'outside', 'D', 'C', 'B', 'A']), 'loc_occ_pass': rng.choice(['0', '1', '1'])}


def listed(roads):
    """Roads as (category, distance, angle, in sight, rear)."""
    return {name: [road[i] for road in roads] for i, name in enumerate(['categorie', 'd', 'alpha', 'in_sight', 'rear'])}


def case(*roads, beta_b='90', zone='outside', passing='1'):
    return {**listed(roads), 'beta_b': beta_b, 'zone_PEB': zone, 'loc_occ_pass': passing}


# Angle, in sight and rear that give each column of the tables.
VIEWS = {'in-direct-view': ('120', 'yes', 'no'), 'in-partial-view': ('40', 'yes', 'no'), 'behind-slightly-protective-obstacles': ('40', 'no', 'no'),
         'behind-very-protective-obstacles': ('0', 'no', 'no'), 'at-the-back': ('0', 'no', 'yes')}
INSIDE = {'1': [30, 100, 200, 300, 500, 600, 800], '2': [20, 50, 100, 200, 300, 400, 600], '3': [10, 40, 80, 130, 200, 300], '4': [10, 20, 50, 80, 120], '5': [5, 15, 25, 40]}
LIMITS = {'1': [0, 65, 125, 250, 400, 550, 700], '2': [0, 30, 65, 125, 250, 370, 500], '3': [0, 25, 50, 100, 160, 250], '4': [0, 15, 30, 60, 100], '5': [0, 10, 20, 30]}


def all_of(distances, view):
    return case(*[(category, str(d), *view) for category, row in distances.items() for d in row])


# Cases chosen for a reason. The name says which.
NAMED = {
    'one-road-in-direct-view': case(('3', '40', '130', 'yes', 'no')),
    'no-road-and-no-airport': case(),
    **{f'every-band-{name}': all_of(INSIDE, view) for name, view in VIEWS.items()},
    **{f'every-limit-{name}': all_of(LIMITS, view) for name, view in VIEWS.items()},
    **{f'one-metre-beyond-every-limit-{name}': all_of({c: [d + 1 for d in row] for c, row in LIMITS.items()}, view) for name, view in VIEWS.items()},
    'just-beyond-the-greatest-distance': case(('1', '700.5', '100', 'yes', 'no'), ('5', '30.5', '100', 'yes', 'no')),
    'exactly-90-degrees': case(('4', '80', '90', 'yes', 'no')),
    'just-under-90-degrees': case(('4', '80', '89.5', 'yes', 'no')),
    'window-at-65-degrees-with-a-view-of-70': case(('4', '80', '70', 'yes', 'no'), beta_b='65'),
    'half-a-degree-behind-a-slightly-protective-obstacle': case(('4', '50', '0.5', 'no', 'no')),
    'the-noisier-of-two-roads': case(('4', '50', '120', 'yes', 'no'), ('2', '100', '60', 'yes', 'no')),
    'the-quiet-side-of-one-road-faces-another': case(('3', '60', '0', 'no', 'yes'), ('5', '25', '110', 'yes', 'no')),
    'hidden-by-both-kinds-of-obstacle': case(('2', '100', '20', 'no', 'no')),
    'at-the-back-the-angle-has-no-effect': case(('1', '100', '80', 'no', 'yes')),
    'a-wall-with-half-of-the-surroundings-in-view': case(('5', '15', '180', 'yes', 'no')),
    'roof-window-with-a-narrow-view': case(('4', '80', '30', 'yes', 'no'), beta_b='45'),
    'window-at-60-degrees-with-a-narrow-view': case(('4', '80', '30', 'yes', 'no'), beta_b='60'),
    'window-just-under-60-degrees-with-a-narrow-view': case(('4', '80', '30', 'yes', 'no'), beta_b='59.5'),
    'roof-window-above-a-road-at-the-foot-of-the-wall': case(('3', '10', '0', 'no', 'no'), beta_b='45'),
    'roof-window-in-the-far-slope': case(('3', '10', '0', 'no', 'yes'), beta_b='45'),
    'roof-window-behind-a-slightly-protective-obstacle': case(('1', '200', '60', 'no', 'no'), beta_b='45'),
    'flat-roof-window-inside-a-bend': case(('5', '15', '360', 'yes', 'no'), beta_b='0'),
    'zone-A': case(zone='A'),
    'zone-B': case(zone='B'),
    'zone-C': case(zone='C'),
    'zone-D': case(zone='D'),
    'zone-D-and-a-noisier-road': case(('1', '50', '120', 'yes', 'no'), zone='D'),
    'zone-C-and-a-quieter-road': case(('5', '25', '120', 'yes', 'no'), zone='C'),
    'room-of-passing-occupation': case(('2', '40', '120', 'yes', 'no'), passing='0'),
    'refused-negative-distance': case(('3', '-1', '120', 'yes', 'no')),
    'refused-negative-angle': case(('3', '40', '-1', 'no', 'no')),
    'refused-more-than-a-full-turn': case(('3', '40', '361', 'yes', 'no'), beta_b='0'),
    'refused-wall-that-sees-behind-itself': case(('3', '40', '181', 'yes', 'no')),
    'refused-the-same-at-60-degrees': case(('3', '40', '200', 'yes', 'no'), beta_b='60'),
    'refused-in-sight-without-an-angle': case(('3', '40', '0', 'yes', 'no')),
    'refused-in-sight-from-the-back': case(('3', '40', '60', 'yes', 'yes')),
    'refused-window-that-faces-down': case(beta_b='100'),
    'refused-negative-slope': case(beta_b='-1'),
    'refused-unknown-category': case(('6', '40', '60', 'yes', 'no')),
    'refused-half-a-passing-room': case(passing='0.5'),
}
