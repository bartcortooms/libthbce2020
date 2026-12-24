from samples import pick

BEFORE = ('theta_b1_before', 'theta_b2_before', 'theta_b3_before', 'theta_b4_before')
LOSSES = ('phi_pertes_1', 'phi_pertes_2', 'phi_pertes_3', 'phi_pertes_4')


def water(*zones):
    return dict(zip(BEFORE, map(str, zones)))


def lost(*zones):
    return dict(zip(LOSSES, map(str, zones)))


REST = {'V_z': '375', 'V_p': '0', 'theta_entrant': '15', 'Q_fou_sto_recup': '0', 'Q_sto_fou_ch': '0', **lost(0, 0, 0, 0), **water(18.2, 36, 50, 59.9)}


def draw(rng):
    zone = pick(rng, 75, 1200, 0)
    now = [pick(rng, 12, 60) for _ in BEFORE]
    # Every run leaves the zones in order. A few tanks here are not, to test the mixing.
    if rng.random() < 0.7:
        now.sort(key=float)
    given, kind, full = {**REST, 'V_z': zone, **water(*now)}, rng.random(), float(zone) * 1.163
    if kind < 0.35:
        return {**given, 'V_p': zone if rng.random() < 0.2 else pick(rng, 0, float(zone)), 'theta_entrant': pick(rng, 12, 45)}
    if kind < 0.55:
        return {**given, 'Q_sto_fou_ch': pick(rng, 0, full * 25, 0)}
    heat = pick(rng, 0, full * rng.choice([5, 40, 120]), 0)
    if kind < 0.75:
        return {**given, 'Q_fou_sto_recup': heat}
    return {**given, 'Q_fou_sto_recup': rng.choice(['0', heat]), **lost(pick(rng, -30, 60), pick(rng, 0, 60), pick(rng, 0, 90), pick(rng, 0, 90))}


DRAW = {**REST, 'V_p': '150', 'theta_entrant': '20', **water(24.4, 41, 53.2, 59.6)}
HEAT = {**REST, 'Q_fou_sto_recup': '3900', **lost(4, 25, 45, 50), **water(21.3, 38, 52, 58)}
# Cases chosen for a reason. The name says which. A zone of 100 L needs 116.3 Wh for 1 K, and one of 375 L needs 436.125 Wh.
NAMED = {
    'a-run-in-which-nothing-happens': REST,
    'part-of-a-zone-is-drawn': DRAW,
    'a-whole-zone-is-drawn': {**DRAW, 'V_p': '375'},
    'water-that-comes-back-warmer-than-the-bottom': {**DRAW, 'theta_entrant': '45', 'V_p': '300'},
    'losses-and-heat': HEAT,
    'losses-alone': {**HEAT, 'Q_fou_sto_recup': '0'},
    'a-bottom-that-takes-heat-from-the-room': {**HEAT, 'Q_fou_sto_recup': '0', 'phi_pertes_1': '-6'},
    'heat-that-warms-two-zones': {**HEAT, 'Q_fou_sto_recup': '14000'},
    'heat-that-warms-the-whole-tank': {**HEAT, 'Q_fou_sto_recup': '30940.2125'},
    'heat-for-the-rooms': {**REST, 'Q_sto_fou_ch': '2200'},
    'heat-for-the-rooms-that-cools-the-top-below-the-next': {**REST, 'Q_sto_fou_ch': '9000'},
    'the-whole-tank-mixes': {**REST, **water(60, 50, 40, 30)},
    'the-three-lowest-zones-mix': {**REST, **water(50, 40, 30, 60)},
    'the-three-highest-zones-mix': {**REST, **water(20, 60, 50, 40)},
    'two-pairs-mix': {**REST, **water(30, 20, 60, 50)},
    'the-lowest-pair-mixes': {**REST, **water(40, 20, 45, 60)},
    'the-middle-pair-mixes': {**REST, **water(20, 50, 40, 60)},
    'the-highest-pair-mixes': {**REST, **water(20, 30, 60, 50)},
    'a-pair-that-then-mixes-with-the-zone-above': {**REST, **water(50, 20, 34, 60)},
    'refused-tank-without-water': {**REST, 'V_z': '0'},
    'refused-negative-draw': {**DRAW, 'V_p': '-1'},
    'refused-draw-of-more-than-a-zone': {**DRAW, 'V_p': '376'},
    'refused-refrigeration-that-cools': {**HEAT, 'Q_fou_sto_recup': '-10'},
    'refused-rooms-that-give-heat': {**REST, 'Q_sto_fou_ch': '-10'},
}

AT_THE_LIMIT = {
    'domain: V_z > 0 -> V_z >= 0': 'Refused either way: the change of temperature divides by it.',
}
