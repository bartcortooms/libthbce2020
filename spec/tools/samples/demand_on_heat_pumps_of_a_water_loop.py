from samples import pick


def group(*machines, heat=0, cold=0, seasons=(1, 0), left_heat=None, left_cold=None, waiting=(0, 0)):
    """Each machine: number, nominal power for heating and for cooling."""
    zeros = ['0'] * len(machines)
    return {'N_pbe': [str(m[0]) for m in machines], 'P_ngen_ch': [str(m[1]) for m in machines], 'P_ngen_fr': [str(m[2]) for m in machines], 'Q_req_gr_ch': str(heat), 'Q_req_gr_fr': str(cold),
            'Aut_ch': str(seasons[0]), 'Aut_fr': str(seasons[1]), 'Q_rest_ch_1': [str(q) for q in left_heat or zeros], 'Q_rest_fr_1': [str(q) for q in left_cold or zeros],
            'Q_attente_ch_1': str(waiting[0]), 'Q_attente_fr_1': str(waiting[1])}


def draw(rng):
    machines = [(rng.randint(1, 4), rng.randint(10, 60) * 100, rng.randint(10, 60) * 100) for _ in range(rng.choice([1, 2, 3]))]
    left = lambda: [rng.choice([0, 0, rng.randint(1, 900)]) for _ in machines]
    waits = lambda: rng.choice([0, 0, rng.randint(1, 900)])
    return group(*machines, heat=rng.choice([0, rng.randint(100, 9000)]), cold=rng.choice([0, 0, rng.randint(100, 9000)]), seasons=rng.choice([(1, 0), (0, 1), (1, 1), (1, 1), (0, 0)]),
                 left_heat=left(), left_cold=left(), waiting=(waits(), pick(rng, 0, 500, 1)))


PAIR = [(2, 3000, 2000), (1, 2000, 4000)]

# Cases chosen for a reason. The name says which.
NAMED = {
    'winter': group(*PAIR, heat=4000),
    'winter-without-demand': group(*PAIR),
    'winter-with-heat-left-over': group(*PAIR, heat=4000, left_heat=[300, 100]),
    'summer': group(*PAIR, cold=4000, seasons=(0, 1)),
    'summer-without-demand': group(*PAIR, seasons=(0, 1)),
    'summer-with-cold-left-over': group(*PAIR, cold=4000, seasons=(0, 1), left_cold=[300, 100]),
    'between-the-seasons': group(*PAIR, seasons=(0, 0), left_heat=[300, 100], waiting=(50, 70)),
    'both-seasons-and-cold': group(*PAIR, cold=4000, seasons=(1, 1)),
    'both-seasons-and-heat': group(*PAIR, heat=4000, seasons=(1, 1)),
    'both-seasons-and-nothing': group(*PAIR, seasons=(1, 1)),
    'heat-and-cold-in-one-hour': group(*PAIR, heat=1000, cold=4000, seasons=(1, 1)),
    'only-cold-left-over-in-both-seasons': group(*PAIR, seasons=(1, 1), left_cold=[300, 100]),
    'heat-waits-while-cooling': group(*PAIR, cold=4000, seasons=(1, 1), left_heat=[300, 100], waiting=(50, 0)),
    'heat-in-the-cooling-season': group(*PAIR, heat=1000, seasons=(0, 1), left_cold=[300, 100]),
    'heat-and-cold-in-the-cooling-season': group(*PAIR, heat=1000, cold=2000, seasons=(0, 1)),
    'heat-between-the-seasons': group(*PAIR, heat=1000, seasons=(0, 0)),
    'heat-that-waited': group(*PAIR, heat=1000, waiting=(350, 0)),
    'machines-that-only-heat': group((3, 2500, 0), heat=4000),
    'machines-that-only-cool': group((3, 0, 2500), cold=4000, seasons=(0, 1)),
    'rest-just-below-zero': group((1, 3000, 2000), heat=1000, left_heat=['-0.0000001']),
    'refused-negative-heat': group(*PAIR, heat=-1),
    'refused-negative-cold': group(*PAIR, cold=-1, seasons=(0, 1)),
    'refused-half-a-machine': group(('1.5', 3000, 2000), heat=100),
    'refused-no-machine-of-a-kind': group((0, 3000, 2000), heat=100),
    'refused-no-machines': group(heat=100),
    'refused-negative-power': group((1, -3000, 2000), (3, 3000, 2000), heat=100),
    'refused-negative-power-for-cooling': group((1, 3000, -2000), (3, 3000, 2000), heat=100),
    'refused-heat-from-machines-that-only-cool': group((3, 0, 2500), heat=4000),
    'refused-cold-from-machines-that-only-heat': group((3, 2500, 0), cold=4000, seasons=(0, 1)),
    'refused-half-a-season': group(*PAIR, seasons=('0.5', 0)),
    'refused-half-a-season-for-cooling': group(*PAIR, seasons=(0, '0.5')),
    'refused-negative-rest': group((1, 3000, 2000), left_heat=[-5]),
    'refused-negative-rest-of-cold': group((1, 3000, 2000), left_cold=[-5]),
    'refused-negative-wait': group((1, 3000, 2000), waiting=(-5, 0)),
    'refused-negative-wait-for-cold': group((1, 3000, 2000), waiting=(0, -5)),
}
