from samples import pick

CONTROL = {'always': ('permanent', 'on-off'), 'on-off': ('on-demand', 'on-off'), 'variable': ('on-demand', 'variable-speed')}


def well(control, *heat, first='no', theta_b='12', flows=('2', '1.5'), fluid=('1030', '3800'), ua='1500', kind='counter-current', load='0.6', left='7'):
    """heat: what each machine gave to the source in the hour before, in W. flows: ground water and second circuit, in m3/h."""
    return {'premier_pas': first, 'theta_b': str(theta_b), 'id_gest_captage': CONTROL[control][0], 'id_gest_pompe_captage_cont_var': CONTROL[control][1],
            'Qv_nappe_nom': str(flows[0]), 'Qv_inter_nom': str(flows[1]), 'rho_inter': fluid[0], 'C_pe_inter': fluid[1], 'UA': str(ua), 'type_echangeur': kind,
            'tau_charge_previous': str(load), 'phi_rejet_gnr_previous': [str(h) for h in heat], 'T_depart_amont_previous': str(left)}


WATER = ('1000', '4180')


def draw(rng):
    sign = rng.choice([-1, -1, 1])
    return well(rng.choice(['always', 'on-off', 'variable', 'variable']), *[sign * rng.randint(0, 80) * 100 for _ in range(rng.choice([1, 1, 2]))],
                first=rng.choice(['no', 'no', 'no', 'no', 'yes']), theta_b=rng.choice(['12', pick(rng, 6, 18)]), flows=(pick(rng, 0.5, 4), pick(rng, 0.5, 4)) if rng.random() < 0.85 else ('2', '2'),
                fluid=rng.choice([WATER, WATER, ('1030', '3800'), ('1050', '3600')]), ua=rng.randint(3, 60) * 100, kind=rng.choice(['counter-current', 'parallel', 'crossed']),
                load=rng.choice(['0', '1', '0.3', pick(rng, 0, 1, 2), pick(rng, 0, 1, 2), pick(rng, 0, 1, 2)]), left=pick(rng, 2, 25))


# Cases chosen for a reason. The name says which.
NAMED = {
    'pumps-that-always-run': well('always', -4000),
    'pumps-that-always-run-at-rest': well('always', 0, load=0),
    'on-demand': well('on-off', -4000),
    'on-demand-after-an-hour-of-rest': well('on-off', 0, load=0),
    'variable-speed': well('variable', -4000),
    'variable-speed-exactly-at-its-least': well('variable', -4000, load='0.3'),
    'variable-speed-below-its-least': well('variable', -1000, load='0.1'),
    'variable-speed-after-an-hour-of-rest': well('variable', 0, load=0),
    'variable-speed-with-water': well('variable', -4000, fluid=WATER),
    'variable-speed-with-more-than-full-load': well('variable', -4000, load='1.2'),
    'less-ground-water-than-in-the-second-circuit': well('always', -4000, flows=('1', '2')),
    'less-ground-water-side-by-side': well('always', -4000, flows=('1', '2'), kind='parallel'),
    'less-ground-water-crossed': well('always', -4000, flows=('1', '2'), kind='crossed'),
    'equal-flows': well('always', -4000, flows=('2', '2'), fluid=WATER),
    'equal-flows-side-by-side': well('always', -4000, flows=('2', '2'), fluid=WATER, kind='parallel'),
    'equal-flows-crossed': well('always', -4000, flows=('2', '2'), fluid=WATER, kind='crossed'),
    'first-hour-of-a-season': well('always', -4000, first='yes'),
    'first-hour-on-demand': well('on-off', 0, first='yes', load=0),
    'machine-that-cools-rooms': well('on-off', 5000, left='20'),
    'two-machines': well('variable', -4000, -2500),
    'ground-water-as-warm-as-the-other-side': well('always', 0, flows=('1', '2'), left='12'),
    'refused-no-ground-water': well('always', -4000, flows=('0', '1.5')),
    'refused-no-second-circuit': well('always', -4000, flows=('2', '0')),
    'refused-no-density': well('always', -4000, fluid=('0', '3800')),
    'refused-no-specific-heat': well('always', -4000, fluid=('1030', '0')),
    'refused-no-exchanger': well('always', -4000, ua=0),
    'refused-negative-load': well('always', -4000, load='-0.1'),
}

AT_THE_LIMIT = {'T_retour_amont: C_min > 0 -> C_min >= 0': 'Without flow nothing is exchanged, and T_retour_marche is T_dep too.'}
