from samples import pick

DRAWN = ('theta_b1_drawn', 'theta_b2_drawn', 'theta_b3_drawn', 'theta_b4_drawn')
LOSSES = ('phi_pertes_1', 'phi_pertes_2', 'phi_pertes_3', 'phi_pertes_4')


def draw(rng):
    zone = pick(rng, 5, 150, 0)
    water = [pick(rng, 20, 50) for _ in DRAWN]
    # Three tanks in four are ordered, as every run of tank-zones leaves them.
    if rng.random() < 0.75:
        water.sort(key=float)
    # Heat for about 0 to 5 zones that are 15 K too cool.
    heat = '0' if rng.random() < 0.05 else pick(rng, 5, 90 * float(zone), 0)
    return {
        'Q_fou_sto_base': heat, 'theta_injecte_base': pick(rng, 50, 65) if rng.random() < 0.8 else pick(rng, 30, 50), 'V_z': zone,
        **{name: pick(rng, -5, 25) for name in LOSSES}, **dict(zip(DRAWN, water)),
    }


def water(*zones):
    return dict(zip(DRAWN, map(str, zones)))


def lost(*zones):
    return dict(zip(LOSSES, map(str, zones)))


# A zone of 50 L takes 58.15 Wh for each kelvin.
BUFFER = {'Q_fou_sto_base': '1000', 'theta_injecte_base': '55', 'V_z': '50', **lost(0, 0, 0, 0), **water(20, 40, 52, 55)}

# Cases chosen for a reason. The name says which.
NAMED = {
    'less-than-one-zone': BUFFER,
    'with-losses': {**BUFFER, **lost(2, 8, 13, 14)},
    'no-heat': {**BUFFER, 'Q_fou_sto_base': '0', **lost(2, 8, 13, 14)},
    'exactly-one-zone': {**BUFFER, 'Q_fou_sto_base': '2035.25'},
    'one-zone-and-a-part': {**BUFFER, 'Q_fou_sto_base': '2500'},
    'exactly-two-zones': {**BUFFER, 'Q_fou_sto_base': '2907.5'},
    'two-zones-and-a-part': {**BUFFER, 'Q_fou_sto_base': '3000'},
    'whole-tank-to-the-setpoint': {**BUFFER, 'Q_fou_sto_base': '3081.95'},
    'more-than-the-tank-can-take': {**BUFFER, 'Q_fou_sto_base': '4000'},
    'uniform-tank': {**BUFFER, **water(45, 45, 45, 45), 'Q_fou_sto_base': '1500'},
    'uniform-tank-to-the-setpoint': {**BUFFER, **water(45, 45, 45, 45), 'Q_fou_sto_base': '2326'},
    'three-zones-and-a-part': {**BUFFER, **water(45, 45, 45, 45), 'Q_fou_sto_base': '2000'},
    'bottom-as-warm-as-the-water-sent-in': {**BUFFER, **water(55, 55, 55, 55)},
    'bottom-warmer-than-the-water-sent-in': {**BUFFER, **water(56, 57, 58, 59)},
    'bottom-just-below-the-water-sent-in-by-its-losses': {**BUFFER, **water(55, 55, 55, 55), **lost(1, 1, 1, 1), 'Q_fou_sto_base': '4'},
    'top-warmer-than-the-water-sent-in': {**BUFFER, 'theta_injecte_base': '45', 'Q_fou_sto_base': '1800'},
    'stops-when-the-bottom-is-warm-enough': {**BUFFER, 'theta_injecte_base': '45', 'Q_fou_sto_base': '4000'},
    'buffer-of-a-heated-floor': {**BUFFER, 'theta_injecte_base': '35', 'V_z': '25', **water(28, 29, 31, 33), 'Q_fou_sto_base': '430'},
    'refused-negative-heat': {**BUFFER, 'Q_fou_sto_base': '-1'},
    'refused-no-volume': {**BUFFER, 'V_z': '0'},
}

AT_THE_LIMIT = {
    'domain: V_z > 0 -> V_z >= 0': 'Refused either way: the losses are divided by it.',
}
