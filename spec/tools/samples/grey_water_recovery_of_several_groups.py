from samples import pick

GROUP = ('V_uw_em', 'Rat_douches_bains', 'V_eg_recup', 'debit_eg_recup', 'debit_ef_groupe', 'theta_eg_groupe', 'theta_2nd_e', 'theta_ec_previous')
SOURCES = ('certified', 'justified', 'declared', 'default')


def groups(*rows):
    return {name: list(column) for name, column in zip(GROUP, zip(*rows))}


def draw(rng):
    exchangers, rows = rng.choice([1, 1, 2]), []
    for _ in range(rng.choice([1, 2, 2, 3])):
        water = 0 if rng.random() < 0.15 else rng.randint(20, 600)
        waste = round(water * rng.choice([0.8, 0.8, 0.4]) / exchangers, 2)
        flow = round(waste * rng.uniform(4, 12), 1)
        rows.append((str(water), '80', str(waste), str(flow), str(round(flow * rng.uniform(0.4, 1.6), 1)), pick(rng, 30, 37),
                     rng.choice(['53', '53', pick(rng, 45, 65)]), pick(rng, 26, 40) if rng.random() < 0.3 else pick(rng, 45, 75)))
    pipe = rng.random() > 0.3
    return {
        'T_position': rng.choice(['taps-and-heater', 'heater', 'taps']), 'Nb_echangeurs': str(exchangers), **groups(*rows),
        'theta_cw': pick(rng, 4, 22), 'theta_ext': pick(rng, -15, 35), 'L_evac_vc': pick(rng, 0, 25) if pipe else '0', 'L_evac_vnc': pick(rng, 0, 25) if pipe else '0',
        'valeur_eps': rng.choice(SOURCES), 'eps_saisie': pick(rng, 0.05, 0.8, 2), 'C_trans': pick(rng, 0.7, 1, 2),
    }


LARGE, SMALL = ('300', '80', '240', '1300', '1300', '36.5', '53', '56'), ('100', '80', '80', '500', '500', '35', '55', '50')
FLATS = {
    'T_position': 'taps-and-heater', 'Nb_echangeurs': '1', **groups(LARGE, SMALL), 'theta_cw': '10', 'theta_ext': '5',
    'L_evac_vc': '10', 'L_evac_vnc': '5', 'valeur_eps': 'certified', 'eps_saisie': '0.5', 'C_trans': '0.9',
}
DRY = ('0', '80', '0', '0', '0', '37', '53', '55')
TAPS = {**FLATS, 'T_position': 'taps'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'two-groups-to-taps-and-heater': FLATS,
    'two-groups-to-the-heater': {**FLATS, 'T_position': 'heater'},
    'two-groups-to-the-taps': TAPS,
    'one-group-alone': {**FLATS, **groups(LARGE)},
    'three-groups': {**FLATS, **groups(LARGE, SMALL, SMALL)},
    'more-cold-water-than-waste-water': {**FLATS, **groups((*LARGE[:4], '2600', *LARGE[5:]), SMALL)},
    'less-cold-water-than-waste-water': {**FLATS, 'T_position': 'heater', **groups((*LARGE[:4], '600', *LARGE[5:]), SMALL)},
    'one-group-without-water': {**FLATS, **groups(LARGE, DRY)},
    'nobody-draws-water': {**FLATS, **groups(DRY, DRY)},
    'nobody-draws-water-at-the-taps': {**TAPS, **groups(DRY, DRY)},
    'one-tank-below-40-degrees': {**TAPS, **groups((*LARGE[:7], '35'), SMALL)},
    'both-tanks-at-40-degrees': {**TAPS, **groups((*LARGE[:7], '40'), (*SMALL[:7], '40'))},
    'shared-drain-without-length': {**FLATS, 'L_evac_vc': '0', 'L_evac_vnc': '0'},
    'shared-drain-in-the-heated-volume': {**FLATS, 'L_evac_vnc': '0'},
    'shared-drain-outside': {**FLATS, 'L_evac_vc': '0', 'L_evac_vnc': '20', 'theta_ext': '-10'},
    'drain-that-loses-the-whole-difference': {**FLATS, 'L_evac_vc': '625', 'L_evac_vnc': '0'},
    'waste-water-as-cold-as-the-cold-water': {**FLATS, 'theta_cw': '20', 'L_evac_vc': '625', 'L_evac_vnc': '0'},
    'two-shared-exchangers': {**TAPS, 'Nb_echangeurs': '2', **groups(('600', *LARGE[1:]), ('200', *SMALL[1:]))},
    'showers-that-are-not-connected': {**TAPS, **groups(('600', *LARGE[1:]), SMALL)},
    'other-share-of-showers': {**FLATS, **groups(('480', '50', *LARGE[2:]), SMALL)},
    'all-water-for-showers': {**FLATS, **groups(('240', '100', *LARGE[2:]), ('80', '100', *SMALL[2:]))},
    'justified-efficiency': {**FLATS, 'valeur_eps': 'justified'},
    'declared-efficiency-above-the-limit': {**FLATS, 'valeur_eps': 'declared'},
    'declared-efficiency-below-the-limit': {**FLATS, 'valeur_eps': 'declared', 'eps_saisie': '0.1'},
    'default-efficiency': {**FLATS, 'valeur_eps': 'default'},
    'exchanger-that-recovers-nothing': {**FLATS, 'eps_saisie': '0'},
    'perfect-exchanger': {**TAPS, 'eps_saisie': '1', 'C_trans': '1'},
    'hot-water-of-40-degrees-at-the-taps': {**FLATS, **groups((*LARGE[:6], '40', '56'), SMALL)},
    'refused-no-exchanger': {**FLATS, 'Nb_echangeurs': '0'},
    'refused-negative-volume': {**FLATS, **groups(('-1', *LARGE[1:]), SMALL)},
    'refused-negative-waste-water': {**FLATS, **groups((*LARGE[:2], '-1', *LARGE[3:]), SMALL)},
    'refused-negative-flow-of-waste-water': {**FLATS, **groups((*LARGE[:3], '-1', *LARGE[4:]), SMALL)},
    'refused-negative-flow-of-cold-water': {**FLATS, **groups((*LARGE[:4], '-1', *LARGE[5:]), SMALL)},
    'refused-share-above-100': {**FLATS, **groups(('300', '101', *LARGE[2:]), SMALL)},
    'refused-negative-share': {**FLATS, **groups(('0', '-1', '0', '0', '0', *LARGE[5:]), SMALL)},
    'refused-more-waste-water-than-the-showers-draw': {**FLATS, **groups(('299', *LARGE[1:]), SMALL)},
    'refused-efficiency-above-1': {**FLATS, 'eps_saisie': '1.1'},
    'refused-negative-efficiency': {**FLATS, 'eps_saisie': '-0.1'},
    'refused-transient-factor-above-1': {**FLATS, 'C_trans': '1.1'},
    'refused-negative-transient-factor': {**FLATS, 'C_trans': '-0.1'},
    'refused-negative-length': {**FLATS, 'L_evac_vc': '-1'},
    'refused-negative-length-outside': {**FLATS, 'L_evac_vnc': '-1'},
    'refused-drain-that-loses-more-than-all': {**FLATS, 'L_evac_vnc': '400'},
    'refused-waste-water-colder-than-the-cold-water': {**FLATS, 'theta_cw': '21', 'L_evac_vc': '625', 'L_evac_vnc': '0'},
    'refused-waste-water-heated-to-40-degrees': {**FLATS, 'theta_ext': '47', 'L_evac_vc': '0', 'L_evac_vnc': '200'},
    'refused-waste-water-of-exactly-40-degrees': {**FLATS, **groups((*LARGE[:5], '37', *LARGE[6:]), (*SMALL[:5], '37', *SMALL[6:])), 'theta_ext': '42', 'L_evac_vc': '0', 'L_evac_vnc': '200'},
    'transient-factor-of-0': {**FLATS, 'C_trans': '0'},
    'group-without-showers': {**FLATS, **groups((LARGE[0], '0', '0', '0', *LARGE[4:]), SMALL)},
    'refused-hot-water-as-cold-as-the-cold-water': {**FLATS, **groups((*LARGE[:7], '10'), SMALL)},
    'refused-lukewarm-water-at-the-taps': {**FLATS, **groups((*LARGE[:6], '39', '56'), SMALL)},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'debit_ef: theta_ec_previous > theta_uw -> theta_ec_previous >= theta_uw': 'No cold water is mixed in at 40 °C: the share is 0 either way.',
}
