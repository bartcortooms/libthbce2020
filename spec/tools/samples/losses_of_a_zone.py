from samples import pick

NAMES = ['H_gr_Th_ophh', 'H_gr_Th_opv', 'H_ges_hiver_gr', 'H_gr_Th_ophb', 'H_Th_pt', 'H_vent_hiver_gr']


def zone(groups):
    """groups: roofs, vertical walls, windows, lowest floors, bridges and ventilation of each, in W/K."""
    return {name: [str(g[i]) for g in groups] for i, name in enumerate(NAMES)}


def draw(rng):
    return zone([(pick(rng, 0, 30), pick(rng, 2, 60), pick(rng, 2, 50), pick(rng, 0, 30), pick(rng, 0, 40), pick(rng, 0, 30)) for _ in range(rng.randint(1, 5))])


# Cases chosen for a reason. The name says which.
NAMED = {
    'a-house-of-one-group': zone([(7.2, 21, 24, 12, 15, 17)]),
    'three-groups': zone([(7.2, 21, 24, 12, 15, 17), (0, 8, 10, 0, 3, 6), (4, 0, 2, 0, 1, 2)]),
    'a-wall-that-gains-heat-from-a-buffer-space': zone([(7.2, -3, 24, 12, 15, 17), (0, 8, -1, 0, 3, 6)]),
    'nothing-lost': zone([(0, 0, 0, 0, 0, 0)]),
    'refused-no-groups': zone([]),
    'refused-ventilation-that-brings-heat': zone([(7.2, 21, 24, 12, 15, -1)]),
}
