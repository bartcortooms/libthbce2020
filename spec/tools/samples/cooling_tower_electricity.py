from samples import pick


def tower(pumps, fans, *machines):
    """Each machine: nominal power, load, heat given to the water in the hour before."""
    nominal, load, heat = ([str(m[i]) for m in machines] for i in range(3))
    return {'P_pompes_tour': str(pumps), 'P_vent_tour': str(fans), 'P_ngen': nominal, 'tau_charge_gnr': load, 'phi_rejet_gnr_previous': heat}


def draw(rng):
    mixed = rng.random() < 0.15
    machines = []
    for _ in range(rng.choice([1, 1, 2, 3])):
        heat = rng.choice([0, rng.randint(1000, 90000), rng.randint(1000, 90000)]) * (rng.choice([-1, 1]) if mixed else 1)
        machines.append((rng.randint(10, 90) * 1000, rng.choice(['0', '1', pick(rng, 0, 1, 2), pick(rng, 0, 1, 2)]), heat))
    return tower(rng.choice([0, rng.randint(100, 3000), rng.randint(100, 3000)]), rng.choice([0, rng.randint(200, 4000), rng.randint(200, 4000)]), *machines)


# Cases chosen for a reason. The name says which.
NAMED = {
    'one-machine': tower(400, 900, (50000, '0.4', 30000)),
    'full-load': tower(400, 900, (50000, '1', 60000)),
    'no-load': tower(400, 900, (50000, '0', 30000)),
    'tower-without-fans': tower(400, 0, (50000, '0.4', 30000)),
    'first-hour': tower(400, 900, (50000, '0.4', 0)),
    'two-machines': tower(400, 900, (60000, '0.5', 36000), (20000, '1', 24000)),
    'two-machines-after-an-hour-of-rest': tower(400, 900, (60000, '0.5', 0), (20000, '1', 0)),
    'machine-that-rested-pays-nothing': tower(400, 900, (60000, '0', 36000), (20000, '1', 0)),
    'one-heated-and-one-cooled': tower(400, 900, (60000, '0.5', 200), (20000, '1', -300)),
    'heating-and-cooling-cancel': tower(400, 900, (60000, '0.5', 300), (20000, '1', -300)),
    'refused-negative-pump': tower(-1, 900, (50000, '0.4', 30000)),
    'refused-negative-fan': tower(400, -1, (50000, '0.4', 30000)),
    'refused-negative-nominal-power': tower(400, 900, (50000, '0.4', 30000), (-500, '0.4', 1000)),
    'refused-no-nominal-power': tower(400, 900, (0, '0.4', 30000)),
    'refused-negative-load': tower(400, 900, (50000, '-0.1', 30000)),
}
