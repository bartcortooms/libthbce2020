ENERGIES = ('Q_cef_ch', 'Q_cef_fr', 'Q_cef_ecs')
REST = ('W_aux_pro_ch', 'W_aux_pro_fr', 'W_aux_pro_ecs')
PARTS = (('1', '0', '0'), ('0', '1', '0'), ('0', '0', '1'), ('0.6', '0', '0.4'), ('0.25', '0', '0.75'), ('0', '0', '0'))


def machine(energies, rest, source, parts):
    return {**dict(zip(ENERGIES, energies)), **dict(zip(REST, rest)), 'W_aux_am_gnr': source, **dict(zip(('part_aux_ch', 'part_aux_fr', 'part_aux_ecs'), parts))}


def draw(rng):
    energies = [rng.choice(('0', str(rng.randint(1, 4000)))) for _ in ENERGIES]
    return machine(energies, [str(round(float(e) * rng.choice((0, 0.01, 0.05)), 2)) for e in energies], rng.choice(('0', str(rng.randint(1, 300)))), rng.choice(PARTS))


NOTHING = ('0', '0', '0')

# Cases chosen for a reason. The name says which.
NAMED = {
    'heats-and-makes-hot-water': machine(('1200', '0', '800'), ('10', '0', '5'), '100', ('0.6', '0', '0.4')),
    'cools': machine(('0', '900', '0'), ('0', '12', '0'), '80', ('0', '1', '0')),
    'at-rest-with-a-pump-that-always-runs': machine(NOTHING, NOTHING, '50', ('1', '0', '0')),
    'electricity-at-the-source-that-no-use-has': machine(NOTHING, NOTHING, '50', NOTHING),
    'without-a-source': machine(('700', '0', '0'), ('7', '0', '0'), '0', NOTHING),
    'nothing': machine(NOTHING, NOTHING, '0', NOTHING),
    'refused-negative-energy': machine(('-1', '0', '0'), NOTHING, '0', NOTHING),
    'refused-negative-energy-for-cooling': machine(('0', '-1', '0'), NOTHING, '0', NOTHING),
    'refused-negative-energy-for-hot-water': machine(('0', '0', '-1'), NOTHING, '0', NOTHING),
    'refused-negative-auxiliaries': machine(('100', '0', '0'), ('-1', '0', '0'), '0', NOTHING),
    'refused-negative-auxiliaries-for-cooling': machine(('100', '0', '0'), ('0', '-1', '0'), '0', NOTHING),
    'refused-negative-auxiliaries-for-hot-water': machine(('100', '0', '0'), ('0', '0', '-1'), '0', NOTHING),
    'refused-negative-electricity-at-the-source': machine(('100', '0', '0'), NOTHING, '-1', NOTHING),
    'refused-negative-part': machine(('100', '0', '0'), NOTHING, '10', ('-0.1', '0', '1')),
    'refused-negative-part-for-cooling': machine(('100', '0', '0'), NOTHING, '10', ('1', '-0.1', '0')),
    'refused-negative-part-for-hot-water': machine(('100', '0', '0'), NOTHING, '10', ('1', '0', '-0.1')),
    'refused-more-than-all': machine(('100', '0', '0'), NOTHING, '10', ('1', '0', '0.5')),
}

AT_THE_LIMIT = {
    'domain: part_aux_ch + part_aux_fr + part_aux_ecs <= 1 + 1e-09 -> part_aux_ch + part_aux_fr + part_aux_ecs < 1 + 1e-09': 'The limit is a room for rounding. No sum of parts has a reason to lie exactly there.',
}
