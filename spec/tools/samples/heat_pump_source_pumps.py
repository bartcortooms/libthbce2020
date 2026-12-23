from samples import pick

SOURCES = ['probes', 'water-loop', 'ground-water', 'ground-water-with-exchanger', 'soil']
CONTROL = {'always': ('permanent', 'on-off'), 'on-off': ('on-demand', 'on-off'), 'variable': ('on-demand', 'variable-speed')}


def pumps(source, control, first, second, *machines):
    """first, second: power of the pumps. Each machine: nominal power, load, heat given to the source in the hour before."""
    nominal, load, heat = ([str(m[i]) for m in machines] for i in range(3))
    return {'source': source, 'id_gest_captage': CONTROL[control][0], 'id_gest_pompe_captage_cont_var': CONTROL[control][1], 'P_pompes_captage': str(first), 'P_pompes_inter': str(second),
            'P_ngen': nominal, 'tau_charge_gnr': load, 'phi_rejet_gnr_previous': heat}


def draw(rng):
    sign = rng.choice([-1, -1, 1])
    mixed = rng.random() < 0.3
    machines = []
    for _ in range(rng.choice([1, 1, 2, 3])):
        heat = rng.choice([0, rng.randint(100, 6000)]) * (rng.choice([-1, 1]) if mixed else sign)
        machines.append((rng.randint(10, 90) * 100, rng.choice(['0', '1', '0.3', pick(rng, 0, 1, 2), pick(rng, 0, 1, 2)]), heat))
    return pumps(rng.choice(SOURCES + ['ground-water-with-exchanger'] * 3), rng.choice(['always', 'on-off', 'variable', 'variable']), rng.randint(10, 400), rng.randint(10, 200), *machines)


ONE = (8000, '0.6', -4000)
TWO = ((6000, '0.5', -3000), (2000, '1', -1000))

# Cases chosen for a reason. The name says which.
NAMED = {
    'probes-always-on': pumps('probes', 'always', 150, 80, ONE),
    'probes-always-on-without-load': pumps('probes', 'always', 150, 80, (8000, 0, 0)),
    'probes-on-demand': pumps('probes', 'on-off', 150, 80, (8000, '0.05', -400)),
    'probes-on-demand-without-load': pumps('probes', 'on-off', 150, 80, (8000, 0, -4000)),
    'probes-at-variable-speed': pumps('probes', 'variable', 150, 80, ONE),
    'variable-speed-exactly-at-its-least': pumps('probes', 'variable', 150, 80, (8000, '0.3', -4000)),
    'variable-speed-just-above-its-least': pumps('probes', 'variable', 150, 80, (8000, '0.31', -4000)),
    'variable-speed-below-its-least': pumps('probes', 'variable', 150, 80, (8000, '0.1', -4000)),
    'variable-speed-without-load': pumps('ground-water-with-exchanger', 'variable', 150, 80, (8000, 0, -4000)),
    'variable-speed-at-full-load': pumps('ground-water-with-exchanger', 'variable', 150, 80, (8000, 1, -4000)),
    'water-loop': pumps('water-loop', 'variable', 150, 80, ONE),
    'ground-water': pumps('ground-water', 'variable', 150, 80, ONE),
    'exchanger-always-on': pumps('ground-water-with-exchanger', 'always', 150, 80, ONE),
    'exchanger-on-demand': pumps('ground-water-with-exchanger', 'on-off', 150, 80, ONE),
    'exchanger-on-demand-without-load': pumps('ground-water-with-exchanger', 'on-off', 150, 80, (8000, 0, 0)),
    'exchanger-at-variable-speed': pumps('ground-water-with-exchanger', 'variable', 150, 80, ONE),
    'pipes-in-the-soil': pumps('soil', 'always', 150, 80, ONE),
    'two-machines': pumps('ground-water-with-exchanger', 'variable', 150, 80, *TWO),
    'two-machines-after-an-hour-of-rest': pumps('probes', 'variable', 150, 80, (6000, '0.5', 0), (2000, '1', 0)),
    'one-of-two-machines-works': pumps('probes', 'variable', 150, 80, (6000, 0, 0), (2000, '1', -1000)),
    'one-heated-and-one-cooled': pumps('probes', 'on-off', 100, 80, (6000, '0.5', 200), (2000, '1', -300)),
    'heating-and-cooling-cancel': pumps('probes', 'on-off', 100, 80, (6000, '0.5', 300), (2000, '1', -300)),
    'pumps-without-power': pumps('probes', 'always', 0, 0, ONE),
    'machine-without-nominal-power': pumps('probes', 'variable', 150, 80, (6000, '0.5', 0), (0, '1', 0)),
    'refused-negative-power-of-the-first-pump': pumps('probes', 'always', -1, 80, ONE),
    'refused-negative-power-of-the-second-pump': pumps('probes', 'always', 150, -1, ONE),
    'refused-negative-nominal-power': pumps('probes', 'always', 150, 80, ONE, (-500, '0.4', -1000)),
    'refused-no-nominal-power': pumps('probes', 'always', 150, 80, (0, '0.4', -1000)),
    'refused-no-machine': pumps('probes', 'always', 150, 80),
    'refused-negative-load': pumps('probes', 'always', 150, 80, (8000, '-0.1', -4000)),
}
