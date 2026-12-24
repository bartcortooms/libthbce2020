from samples import pick


def zone(*rooms, area='100', building=None):
    """rooms: area, heat per m², factor of the week and factor of the hour of each kind of room in each hour."""
    names = ['A_l', 'Q_max_proc', 't_a_ch', 't_s_ch']
    return {**{n: [str(r[i]) for r in rooms] for i, n in enumerate(names)}, 'SREF_zn': area, 'SREF_bat': building or area}


def draw(rng):
    def share():
        return rng.choice(['0', '1', pick(rng, 0, 1, 2), pick(rng, 0, 1, 2)])
    area = rng.randint(10, 30000) / 10
    rooms = [(pick(rng, 0, 900), pick(rng, 0, 30), share(), share()) for _ in range(rng.randint(1, 6))]
    return zone(*rooms, area=str(area), building=str(area + rng.choice([0, rng.randint(1, 3000)])))


# Cases chosen for a reason. The name says which. The numbers are invented.
NAMED = {
    'one-room': zone((90, 6, 1, '0.5')),
    'full-use': zone((90, 6, 1, 1)),
    'two-kinds-of-room': zone((450, 12, '0.5', '0.8'), (50, 2, 1, '0.3'), area='500'),
    'three-hours-of-one-room': zone((90, 6, 1, '0.2'), (90, 6, 1, 1), (90, 6, '0.5', '0.4')),
    'half-a-week': zone((90, 6, '0.5', 1)),
    'holidays': zone((90, 6, 0, 1)),
    'devices-off': zone((90, 6, 1, 0)),
    'room-without-devices': zone((90, 0, 1, 1)),
    'kind-of-room-that-the-zone-lacks': zone((0, 6, 1, 1), (90, 5, 1, 1)),
    'zone-of-a-larger-building': zone((90, 6, 1, 1), area='80', building='300'),
    'reference-area-is-not-the-useful-area': zone((90, 6, 1, 1), area='80'),
    'refused-no-room': zone(),
    'refused-negative-area': zone((-1, 6, 1, 1)),
    'refused-negative-heat': zone((90, '-0.1', 1, 1)),
    'refused-factor-of-the-week-above-1': zone((90, 6, '1.1', 1)),
    'refused-factor-of-the-hour-above-1': zone((90, 6, 1, '1.1')),
    'refused-negative-factor-of-the-week': zone((90, 6, '-0.1', 1)),
    'refused-negative-factor-of-the-hour': zone((90, 6, 1, '-0.1')),
    'refused-no-reference-area': zone((90, 6, 1, 1), area='0', building='10'),
    'refused-zone-larger-than-the-building': zone((90, 6, 1, 1), area='100', building='99'),
}
