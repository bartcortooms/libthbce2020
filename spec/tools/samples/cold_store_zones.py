from samples import pick

BEFORE = ('theta_b1_before', 'theta_b2_before', 'theta_b3_before', 'theta_b4_before')
LOSSES = ('phi_pertes_1', 'phi_pertes_2', 'phi_pertes_3', 'phi_pertes_4')


def water(*zones):
    return dict(zip(BEFORE, map(str, zones)))


def lost(*zones):
    return dict(zip(LOSSES, map(str, zones)))


REST = {'V_z': '375', 'V_p': '0', 'theta_entrant': '15', 'Q_sout': '0', 'Q_inj_3': '0', **lost(0, 0, 0, 0), 'Q_fou_ball_CO2': '0', **water(18.2, 36, 50, 60.9)}


def draw(rng):
    zone = pick(rng, 75, 1200, 0)
    now = [pick(rng, 12, 64) for _ in BEFORE]
    # Every run leaves the zones in order. A few tanks here are not, to test the mixing.
    if rng.random() < 0.7:
        now.sort(key=float)
    given, kind, full = {**REST, 'V_z': zone, **water(*now)}, rng.random(), float(zone) * 1.163
    if kind < 0.3:
        return {**given, 'V_p': zone if rng.random() < 0.2 else pick(rng, 0, float(zone)), 'theta_entrant': pick(rng, 7, 22)}
    if kind < 0.6:
        most = full * (65 - float(now[0]))
        return {**given, 'Q_fou_ball_CO2': str(round(most * rng.choice([1, 0.999, rng.random(), rng.random()]) - 0.5)) if most > 1 else '0'}
    if kind < 0.7:
        return {**given, 'Q_inj_3': pick(rng, -full * 15, 0, 0)}
    if kind < 0.8:
        return {**given, 'Q_sout': pick(rng, -full * 10, 0, 0), 'Q_inj_3': pick(rng, 0, full * 14, 0)}
    return {**given, 'Q_sout': rng.choice(['0', pick(rng, -full * 10, 0, 0)]), 'Q_inj_3': pick(rng, 0, full * 14, 0), **lost(pick(rng, -30, 30), pick(rng, 0, 60), pick(rng, 0, 90), pick(rng, 0, 90))}


DRAW = {**REST, 'V_p': '150', 'theta_entrant': '13.5', **water(15.4, 41, 63.2, 64.6)}
MACHINE = {**REST, 'Q_sout': '-2700', 'Q_inj_3': '3900', **lost(4, 25, 45, 50), **water(21.3, 38, 52, 58)}
# Cases chosen for a reason. The name says which. A zone of 100 L needs 116.3 Wh for 1 K, and one of 375 L needs 436.125 Wh.
NAMED = {
    'a-run-in-which-nothing-happens': REST,
    'part-of-a-zone-is-drawn': DRAW,
    'a-whole-zone-is-drawn': {**DRAW, 'V_p': '375'},
    'water-that-comes-back-warmer-than-the-bottom': {**DRAW, 'theta_entrant': '22', 'theta_b1_before': '15', 'V_p': '300'},
    'losses-and-the-water-heat-pump': MACHINE,
    'losses-alone': {**MACHINE, 'Q_sout': '0', 'Q_inj_3': '0'},
    'a-bottom-that-takes-heat-from-the-room': {**MACHINE, 'Q_sout': '0', 'Q_inj_3': '0', 'phi_pertes_1': '-6'},
    'zone-3-becomes-warmer-than-the-top': {**MACHINE, 'Q_inj_3': '6000'},
    'heat-for-the-rooms': {**REST, 'Q_inj_3': '-5200'},
    'heat-for-the-rooms-that-cools-zone-3-below-zone-2': {**REST, 'Q_inj_3': '-9000'},
    'the-whole-tank-mixes': {**REST, **water(60, 50, 40, 30)},
    'the-three-lowest-zones-mix': {**REST, **water(50, 40, 30, 60)},
    'the-three-highest-zones-mix': {**REST, **water(20, 60, 50, 40)},
    'two-pairs-mix': {**REST, **water(30, 20, 60, 50)},
    'the-lowest-pair-mixes': {**REST, **water(40, 20, 45, 60)},
    'the-middle-pair-mixes': {**REST, **water(20, 50, 40, 60)},
    'the-highest-pair-mixes': {**REST, **water(20, 30, 60, 50)},
    'a-pair-that-then-mixes-with-the-zone-above': {**REST, **water(50, 20, 34, 60)},
    'co2-heat-pump-fills-one-zone': {**REST, 'Q_fou_ball_CO2': '20410.65'},
    'co2-heat-pump-fills-part-of-a-zone': {**REST, 'Q_fou_ball_CO2': '8000'},
    'co2-heat-pump-with-an-even-tank': {**REST, 'V_z': '100', 'Q_fou_ball_CO2': '2326', **water(25, 25, 25, 25)},
    'co2-heat-pump-gives-nothing-to-a-hot-tank': {**REST, **water(65, 65, 65, 65)},
    'co2-heat-pump-gives-more-than-a-millionth-less-than-the-most': {**REST, 'Q_fou_ball_CO2': '20410.66'},
    'refused-tank-without-water': {**REST, 'V_z': '0'},
    'refused-negative-draw': {**DRAW, 'V_p': '-1'},
    'refused-draw-of-more-than-a-zone': {**DRAW, 'V_p': '376'},
    'refused-water-heat-pump-that-warms-the-bottom': {**MACHINE, 'Q_sout': '10'},
    'refused-co2-heat-pump-that-cools': {**REST, 'Q_fou_ball_CO2': '-10'},
    'refused-draw-and-co2-heat-pump-at-once': {**DRAW, 'Q_fou_ball_CO2': '100'},
    'refused-heat-for-water-of-65-degrees': {**REST, 'Q_fou_ball_CO2': '100', **water(65, 65, 65, 65)},
    'refused-more-heat-than-one-zone-takes': {**REST, 'Q_fou_ball_CO2': '20500'},
}

AT_THE_LIMIT = {
    'domain: V_z > 0 -> V_z >= 0': 'Refused either way: the formulas divide by it.',
    'domain: theta_cons_z34 > theta_d1 -> theta_cons_z34 >= theta_d1': 'Refused either way: the next rule then allows no heat at all.',
}
