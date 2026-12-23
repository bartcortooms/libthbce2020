def draw(rng):
    """Each season has its own chance of being on, so that days with no season at all also come up in long lists."""
    number = rng.choice([1, 2, 2, 3, 4])
    heating, cooling = rng.choice([0, 0.2, 0.5, 1]), rng.choice([0, 0.2, 0.5, 1])
    return groups(*(f'{int(rng.random() < heating)}{int(rng.random() < cooling)}' for _ in range(number)))


def groups(*rows):
    """One word per group: heated, cooled."""
    return {'Aut_ch_eff': [row[0] for row in rows], 'Aut_fr_eff': [row[1] for row in rows]}


# Cases chosen for a reason. The name says which.
NAMED = {
    'one-group-in-winter': groups('10'),
    'one-group-in-summer': groups('01'),
    'one-group-between-seasons': groups('00'),
    'one-group-in-both-seasons': groups('11'),
    'one-of-two-groups-still-heats': groups('00', '10'),
    'one-of-two-groups-is-cooled': groups('01', '00'),
    'one-group-heats-and-another-cools': groups('10', '01'),
    'all-groups-have-stopped': groups('00', '00', '00'),
    'refused-no-group': groups(),
    'refused-half-a-heating-season': {**groups('10'), 'Aut_ch_eff': ['0.5']},
    'refused-half-a-cooling-season': {**groups('10'), 'Aut_fr_eff': ['0.5']},
}
