from samples import pick


def fans(ducted, power, *machines):
    """Each machine: nominal power, load, heat given to the air in the hour before."""
    nominal, load, heat = ([str(m[i]) for m in machines] for i in range(3))
    return {'ducted': ducted, 'P_vent_gaine': str(power), 'P_ngen': nominal, 'tau_charge_gnr': load, 'phi_rejet_gnr_previous': heat}


def draw(rng):
    sign = rng.choice([-1, -1, 1])
    mixed = rng.random() < 0.3
    machines = []
    for _ in range(rng.choice([1, 1, 2, 3])):
        heat = rng.choice([0, rng.randint(100, 6000)]) * (rng.choice([-1, 1]) if mixed else sign)
        machines.append((rng.randint(10, 90) * 100, rng.choice(['0', '1', pick(rng, 0, 1, 2), pick(rng, 0, 1, 2)]), heat))
    return fans(rng.choice(['yes', 'yes', 'yes', 'no']), rng.randint(10, 200), *machines)


# Cases chosen for a reason. The name says which.
NAMED = {
    'one-machine-without-ducts': fans('no', 60, (1500, '0.4', -1000)),
    'one-machine-with-ducts': fans('yes', 60, (1500, '0.4', -1000)),
    'full-load': fans('yes', 60, (1500, '1', -1000)),
    'no-load': fans('yes', 60, (1500, '0', -1000)),
    'first-hour': fans('yes', 60, (1500, '0.4', 0)),
    'ducts-without-extra-power': fans('yes', 0, (1500, '0.4', -1000)),
    'two-machines-that-heat': fans('yes', 100, (6000, '0.5', -3000), (2000, '1', -1000)),
    'two-machines-without-ducts': fans('no', 100, (6000, '0.5', -3000), (2000, '1', -1000)),
    'two-machines-after-an-hour-of-rest': fans('yes', 100, (6000, '0.5', 0), (2000, '1', 0)),
    'machine-that-rested-pays-nothing': fans('yes', 100, (6000, '0', -3000), (2000, '1', 0)),
    'two-machines-that-cool': fans('yes', 100, (6000, '0.5', 4000), (2000, '1', 1000)),
    'one-heated-and-one-cooled': fans('yes', 100, (6000, '0.5', 200), (2000, '1', -300)),
    'heating-and-cooling-cancel': fans('yes', 100, (6000, '0.5', 300), (2000, '1', -300)),
    'machine-without-nominal-power': fans('yes', 100, (6000, '0.5', 0), (0, '1', 0)),
    'refused-negative-fan-power': fans('yes', -1, (1500, '0.4', -1000)),
    'refused-negative-nominal-power': fans('yes', 60, (1500, '0.4', -1000), (-500, '0.4', -1000)),
    'refused-no-nominal-power': fans('yes', 60, (0, '0.4', -1000)),
    'refused-no-machine': fans('yes', 60),
    'refused-negative-load': fans('yes', 60, (1500, '-0.1', -1000)),
}
