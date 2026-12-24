def heater(hours, energy):
    """hours: heat, cold, hot water and auxiliaries. energy: for the three services, of the year."""
    given = {name: [str(h[i]) for h in hours] for i, name in enumerate(('Q_fou_ch', 'Q_fou_fr', 'Q_fou_ecs', 'W_aux'))}
    return {**given, **{name: str(q) for name, q in zip(('C_ef_ch', 'C_ef_fr', 'C_ef_ecs'), energy, strict=True)}}


def draw(rng):
    has = [rng.random() < 0.7 for _ in range(3)]
    hours = [(*(rng.randint(0, 9000) * h for h in has), rng.randint(0, 200)) for _ in range(rng.randint(1, 8))]
    return heater(hours, [rng.randint(1, 60000) if h else 0 for h in has])


NAMED = {
    'gas-boiler': heater([(9000, 0, 0, 40), (4000, 0, 3000, 45), (0, 0, 2000, 15)], (14200, 0, 5900)),
    'reversible-heat-pump': heater([(6000, 0, 0, 30), (4500, 0, 0, 30), (0, 5000, 0, 20)], (3000, 1600, 0)),
    'heat-pump-with-three-services': heater([(6000, 0, 1500, 60), (0, 4000, 1500, 70)], (1700, 1100, 1250)),
    'electric-heater-gives-what-it-takes': heater([(1500, 0, 0, 0), (700, 0, 0, 0)], (2200, 0, 0)),
    'standby-without-heat': heater([(0, 0, 0, 12), (0, 0, 0, 12)], (24, 0, 0)),
    'never-switched-on': heater([(0, 0, 0, 0)], (0, 0, 0)),
    'refused-heat-from-nothing': heater([(1000, 0, 0, 0)], (0, 0, 0)),
    'refused-cold-from-nothing': heater([(0, 1000, 0, 0)], (0, 0, 0)),
    'refused-hot-water-from-nothing': heater([(0, 0, 1000, 0)], (0, 0, 0)),
    'refused-negative-heat': heater([(-1, 0, 0, 0)], (10, 0, 0)),
    'refused-cold-as-a-negative-number': heater([(0, -1000, 0, 0)], (0, 300, 0)),
    'refused-negative-hot-water': heater([(0, 0, -1, 0)], (0, 0, 10)),
    'refused-negative-auxiliaries': heater([(0, 0, 0, -1)], (10, 0, 0)),
    'refused-negative-energy-for-heating': heater([(0, 0, 0, 0)], (-1, 0, 0)),
    'refused-negative-energy-for-cooling': heater([(0, 0, 0, 0)], (0, -1, 0)),
    'refused-negative-energy-for-hot-water': heater([(0, 0, 0, 0)], (0, 0, -1)),
}
