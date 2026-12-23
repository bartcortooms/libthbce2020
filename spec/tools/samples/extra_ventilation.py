from samples import pick

GROUP = {'Aut_fr_pro': '1', 'theta_op_1': '26', 'q_rep_rafnoc': '-300', 'q_souf_rafnoc': '280', 'q_rep_fuites': '-20', 'q_souf_fuites': '24', 'Ratfuitevc_rep': '0.25', 'Ratfuitevc_souffle': '0.5',
         'q_spec_repris_normal': '-125', 'q_spec_souffle_normal': '132', 'q_repris_cond_normal': '-140', 'q_souffle_cond_normal': '144'}


def hour(*groups, both=None, **changed):
    """One hour of one system, with a list of what differs from GROUP for each group. `both` sets the settings of both seasons."""
    groups = groups or ({},)
    settings = {'hleg_deb_rafnoc': ('22', '23'), 'hleg_fin_rafnoc': ('6', '5'), 'theta_sd_dec_rafnoc': ('25', '27'), 'theta_sd_arr_rafnoc': ('21', '23'),
                'Dtheta_lim_rafnoc': ('3', '5'), 'theta_ext_rafnoc': ('12', '15')}
    settings.update({name: (value, value) for name, value in (both or {}).items()})
    given = {'Is_rafnoc': '1', 'Hleg_deb': '23', 'theta_an': '18', 'isbypass': '1', 'delta_bypass_normal': '0',
             'P_vent_rafnoc_rep': '95', 'P_vent_rafnoc_souf': '110', 'P_vent_rep_normal': '20', 'P_vent_souf_normal': '24', 'i_rafnoc_comm_1': '0', 'i_rafnoc_active_1': '0',
             **{f'{name}_{season}': value for name, values in settings.items() for season, value in zip(('ete', 'mis'), values)},
             **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def period(rng):
    """A start and an end that pass Eq. 767."""
    night = [21, 22, 23, *range(9)]
    first, last = sorted(rng.sample(range(len(night)), 2))
    return str(night[first]), str(night[last])


def draw(rng):
    groups = []
    warm = rng.uniform(21, 29)
    cooled = rng.random() < 0.7
    for _ in range(rng.choice([1, 1, 2, 3])):
        extract, supply, other, blown = rng.uniform(20, 180), rng.uniform(20, 180), rng.uniform(0, 40), rng.uniform(0, 40)
        groups.append({'Aut_fr_pro': '1' if cooled or rng.random() < 0.2 else '0', 'theta_op_1': str(round(warm + rng.uniform(-1.5, 1.5), 1)),
                       'q_rep_rafnoc': pick(rng, -500, -50, 0), 'q_souf_rafnoc': pick(rng, 50, 500, 0), 'q_rep_fuites': pick(rng, -40, 0), 'q_souf_fuites': pick(rng, 0, 40),
                       'Ratfuitevc_rep': rng.choice(['0.25', '0.5', pick(rng, 0, 1, 2)]), 'Ratfuitevc_souffle': rng.choice(['0.25', '0.5', pick(rng, 0, 1, 2)]),
                       'q_spec_repris_normal': str(-round(extract)), 'q_repris_cond_normal': str(-round(extract) - round(other)),
                       'q_spec_souffle_normal': str(round(supply)), 'q_souffle_cond_normal': str(round(supply) + round(blown))})
    given = hour(*groups, Is_rafnoc=rng.choice(['0', *'11222233344444']), Hleg_deb=rng.choice([20, 21, 22, 23, 0, 3, 5, 6, 7, 8, 9]) if rng.random() < 0.8 else rng.randint(0, 23),
                 theta_an=pick(rng, 8, 27), P_vent_rafnoc_rep=pick(rng, 40, 200, 0), P_vent_rafnoc_souf=pick(rng, 40, 200, 0),
                 P_vent_rep_normal=pick(rng, 5, 60, 0), P_vent_souf_normal=pick(rng, 5, 60, 0))
    call = rng.choice([0, 1])
    given.update({'i_rafnoc_comm_1': str(call), 'i_rafnoc_active_1': str(rng.choice([0, 1]) if call else 0)})
    given['isbypass'] = rng.choice(['0', '1', '1'])
    given['delta_bypass_normal'] = rng.choice(['0', '1']) if given['isbypass'] == '1' else '0'
    for season in ('ete', 'mis'):
        given[f'hleg_deb_rafnoc_{season}'], given[f'hleg_fin_rafnoc_{season}'] = period(rng)
        stop = rng.uniform(19, 25)
        given[f'theta_sd_arr_rafnoc_{season}'] = str(round(stop, 1))
        given[f'theta_sd_dec_rafnoc_{season}'] = str(round(stop + rng.uniform(0, 4), 1))
        given[f'Dtheta_lim_rafnoc_{season}'] = pick(rng, 0, 6)
        given[f'theta_ext_rafnoc_{season}'] = pick(rng, 8, 16)
    return given


NO_SENSOR = {'theta_sd_dec_rafnoc': '-20', 'theta_sd_arr_rafnoc': '-20', 'Dtheta_lim_rafnoc': '-20', 'theta_ext_rafnoc': '-20'}
OUT = {'Aut_fr_pro': 0}

# Cases chosen for a reason. The name says which. In the cooling season: 22 to 6 h, start at 25, stop below 21, fresh air 3 K colder and at least 12.
NAMED = {
    'runs-at-night': hour(),
    'no-function': hour(Is_rafnoc=0),
    'summer-only-out-of-season': hour(OUT),
    'summer-only-one-group-out-of-season': hour({}, OUT),
    'freecooling-summer-only-out-of-season': hour(OUT, Is_rafnoc=3),
    'all-year-out-of-season-too-cool-for-its-settings': hour(OUT, Is_rafnoc=2),
    'all-year-out-of-season': hour({**OUT, 'theta_op_1': 27}, Is_rafnoc=2),
    'all-year-in-season': hour(Is_rafnoc=2),
    'all-year-one-group-out-of-season': hour({'theta_op_1': 27}, {**OUT, 'theta_op_1': 24}, Is_rafnoc=2),
    'all-year-hour-of-the-other-season': hour({**OUT, 'theta_op_1': 28}, Is_rafnoc=2, Hleg_deb=22),
    'first-hour-of-the-period': hour(Hleg_deb=22),
    'hour-before-the-period': hour(Hleg_deb=21),
    'last-hour-of-the-period': hour(Hleg_deb=6),
    'hour-after-the-period': hour(Hleg_deb=7),
    'midnight': hour(Hleg_deb=0),
    'at-noon': hour(Hleg_deb=12),
    'freecooling-at-noon': hour(Is_rafnoc=3, Hleg_deb=12),
    'freecooling-all-year-at-noon': hour({**OUT, 'theta_op_1': 28}, Is_rafnoc=4, Hleg_deb=12),
    'period-after-midnight-first-hour': hour(both={'hleg_deb_rafnoc': '1', 'hleg_fin_rafnoc': '5'}, Hleg_deb=1),
    'period-after-midnight-last-hour': hour(both={'hleg_deb_rafnoc': '1', 'hleg_fin_rafnoc': '5'}, Hleg_deb=5),
    'period-after-midnight-before': hour(both={'hleg_deb_rafnoc': '1', 'hleg_fin_rafnoc': '5'}, Hleg_deb=0),
    'period-after-midnight-after': hour(both={'hleg_deb_rafnoc': '1', 'hleg_fin_rafnoc': '5'}, Hleg_deb=6),
    'period-of-one-hour': hour(both={'hleg_deb_rafnoc': '23', 'hleg_fin_rafnoc': '23'}),
    'period-of-one-hour-in-the-morning': hour(both={'hleg_deb_rafnoc': '3', 'hleg_fin_rafnoc': '3'}, Hleg_deb=3),
    'period-of-one-hour-an-hour-later': hour(both={'hleg_deb_rafnoc': '23', 'hleg_fin_rafnoc': '23'}, Hleg_deb=0),
    'refused-end-at-21-after-start-at-23': hour(hleg_deb_rafnoc_ete=23, hleg_fin_rafnoc_ete=21),
    'refused-end-at-21-after-start-at-3': hour(hleg_deb_rafnoc_ete=3, hleg_fin_rafnoc_ete=21),
    'refused-end-before-start-at-8': hour(hleg_deb_rafnoc_ete=8, hleg_fin_rafnoc_ete=7),
    'refused-other-end-at-21-after-start-at-3': hour(Is_rafnoc=2, hleg_deb_rafnoc_mis=3, hleg_fin_rafnoc_mis=21),
    'longest-period': hour(both={'hleg_deb_rafnoc': '21', 'hleg_fin_rafnoc': '8'}, Hleg_deb=8),
    'longest-period-first-hour': hour(both={'hleg_deb_rafnoc': '21', 'hleg_fin_rafnoc': '8'}, Hleg_deb=21),
    'longest-period-all-year': hour({**OUT, 'theta_op_1': 28}, both={'hleg_deb_rafnoc': '21', 'hleg_fin_rafnoc': '8'}, Is_rafnoc=2, Hleg_deb=8),
    'period-within-the-evening': hour(both={'hleg_deb_rafnoc': '21', 'hleg_fin_rafnoc': '23'}, Hleg_deb=21),
    'period-within-the-evening-all-year': hour({**OUT, 'theta_op_1': 28}, both={'hleg_deb_rafnoc': '21', 'hleg_fin_rafnoc': '21'}, Is_rafnoc=2, Hleg_deb=21),
    'period-that-starts-and-ends-at-8': hour({**OUT, 'theta_op_1': 28}, both={'hleg_deb_rafnoc': '8', 'hleg_fin_rafnoc': '8'}, Is_rafnoc=2, Hleg_deb=8),
    'warmest-group-exactly-at-the-start': hour({'theta_op_1': 25}),
    'warmest-group-just-below-the-start': hour({'theta_op_1': '24.9'}),
    'between-the-temperatures-after-a-call': hour({'theta_op_1': 23}, i_rafnoc_comm_1=1, i_rafnoc_active_1=1),
    'between-the-temperatures-after-a-call-by-day': hour({'theta_op_1': 23}, Hleg_deb=22, i_rafnoc_comm_1=1),
    'coldest-group-exactly-at-the-stop': hour({'theta_op_1': 21}, i_rafnoc_comm_1=1, i_rafnoc_active_1=1),
    'coldest-group-just-below-the-stop': hour({'theta_op_1': '20.9'}, i_rafnoc_comm_1=1, i_rafnoc_active_1=1),
    'warm-group-beside-a-cold-one': hour({'theta_op_1': 28}, {'theta_op_1': 20}),
    'warm-group-beside-a-cool-one': hour({'theta_op_1': 28}, {'theta_op_1': 22, 'q_rep_rafnoc': '-120', 'q_souf_rafnoc': '160'}),
    'fresh-air-warmer-than-the-coldest-group': hour({'theta_op_1': 28}, {'theta_op_1': 22}, theta_an=24),
    'fresh-air-exactly-at-the-lowest': hour(theta_an=12),
    'fresh-air-just-too-cold': hour(theta_an='11.9'),
    'fresh-air-exactly-cold-enough': hour(theta_an=23),
    'fresh-air-just-too-warm': hour(theta_an='23.1'),
    'no-sensors-in-a-cold-room': hour({'theta_op_1': 15}, both=NO_SENSOR, theta_an=30),
    'exchanger-without-a-bypass': hour(isbypass=0),
    'bypass-open-already': hour(delta_bypass_normal=1),
    'bypass-open-without-extra-ventilation': hour(Hleg_deb=12, delta_bypass_normal=1),
    'extraction-only': hour({'q_souf_rafnoc': 0, 'q_souf_fuites': 0, 'q_spec_souffle_normal': 0, 'q_souffle_cond_normal': 0}, isbypass=0, P_vent_rafnoc_souf=0, P_vent_souf_normal=0),
    'supply-runs-faster-and-extract-stands-still': hour({'q_rep_rafnoc': 0}, P_vent_rafnoc_rep=0),
    'extract-runs-faster-and-supply-stands-still': hour({'q_souf_rafnoc': 0}, P_vent_rafnoc_souf=0),
    'extra-flow-below-the-normal-flow': hour({'q_rep_rafnoc': -60, 'q_souf_rafnoc': 50}),
    'ducts-in-the-heated-volume': hour({'Ratfuitevc_rep': 1, 'Ratfuitevc_souffle': 1}),
    'ducts-outside': hour({'Ratfuitevc_rep': 0, 'Ratfuitevc_souffle': 0}),
    'no-air-and-no-power': hour({name: 0 for name in GROUP if name.startswith('q_')}, P_vent_rafnoc_rep=0, P_vent_rafnoc_souf=0, P_vent_rep_normal=0, P_vent_souf_normal=0),
    'summer-only-ignores-the-other-hours': hour(hleg_deb_rafnoc_mis=12, hleg_fin_rafnoc_mis=14),
    'freecooling-ignores-the-hours': hour(both={'hleg_deb_rafnoc': '12', 'hleg_fin_rafnoc': '14'}, Is_rafnoc=4),
    'refused-no-group': {**hour(), **{name: [] for name in GROUP}},
    'refused-start-in-daytime': hour(hleg_deb_rafnoc_ete=9),
    'refused-start-in-the-early-evening': hour(hleg_deb_rafnoc_ete=20),
    'refused-end-in-daytime': hour(hleg_fin_rafnoc_ete=9),
    'refused-end-in-the-early-evening': hour(hleg_fin_rafnoc_ete=20),
    'refused-end-before-start-in-the-evening': hour(hleg_deb_rafnoc_ete=23, hleg_fin_rafnoc_ete=22),
    'refused-end-before-start-in-the-morning': hour(hleg_deb_rafnoc_ete=5, hleg_fin_rafnoc_ete=3),
    'refused-end-in-the-evening-after-start-in-the-morning': hour(hleg_deb_rafnoc_ete=3, hleg_fin_rafnoc_ete=22),
    'refused-end-at-21-after-start-at-8': hour(hleg_deb_rafnoc_ete=8, hleg_fin_rafnoc_ete=21),
    'refused-other-start-in-daytime': hour(Is_rafnoc=2, hleg_deb_rafnoc_mis=9),
    'refused-other-end-in-the-early-evening': hour(Is_rafnoc=2, hleg_fin_rafnoc_mis=20),
    'refused-other-end-before-start-in-the-evening': hour(Is_rafnoc=2, hleg_deb_rafnoc_mis=22, hleg_fin_rafnoc_mis=21),
    'refused-other-end-before-start-in-the-morning': hour(Is_rafnoc=2, hleg_deb_rafnoc_mis=8, hleg_fin_rafnoc_mis=7),
    'refused-other-end-at-21-after-start-at-8': hour(Is_rafnoc=2, hleg_deb_rafnoc_mis=8, hleg_fin_rafnoc_mis=21),
    'settings-at-their-limits': hour(both={'hleg_deb_rafnoc': '0', 'hleg_fin_rafnoc': '0', 'theta_sd_dec_rafnoc': '50', 'theta_sd_arr_rafnoc': '50', 'Dtheta_lim_rafnoc': '50', 'theta_ext_rafnoc': '50'}, Hleg_deb=0),
    'hours-at-their-upper-limit': hour(both={'hleg_deb_rafnoc': '23', 'hleg_fin_rafnoc': '23'}, Is_rafnoc=4),
    'stop-above-start': hour({'theta_op_1': 24}, theta_sd_arr_rafnoc_ete=26, i_rafnoc_comm_1=1),
    'refused-period-from-a-negative-hour': hour(hleg_deb_rafnoc_mis=-1),
    'refused-period-to-hour-24': hour(hleg_fin_rafnoc_mis=24),
    'refused-setting-below-20-under-0': hour(theta_sd_arr_rafnoc_mis=-21),
    'refused-setting-above-50': hour(theta_sd_dec_rafnoc_mis=51),
    'refused-difference-below-20-under-0': hour(Dtheta_lim_rafnoc_mis=-21),
    'refused-difference-above-50': hour(Dtheta_lim_rafnoc_mis=51),
    'refused-hour-24': hour(Hleg_deb=24),
    'refused-negative-hour': hour(Hleg_deb=-1),
    'refused-season-of-2': hour({'Aut_fr_pro': 2}),
    'refused-call-of-2': hour(i_rafnoc_comm_1=2),
    'refused-running-status-of-half': hour(i_rafnoc_comm_1=1, i_rafnoc_active_1='0.5'),
    'refused-ran-without-a-call': hour(i_rafnoc_active_1=1),
    'refused-bypass-of-half': hour(delta_bypass_normal='0.5'),
    'refused-open-bypass-that-is-not-there': hour(isbypass=0, delta_bypass_normal=1),
    'refused-share-above-1': hour({'Ratfuitevc_rep': '1.1'}),
    'refused-share-below-0': hour({'Ratfuitevc_rep': '-0.1'}),
    'refused-supply-share-above-1': hour({'Ratfuitevc_souffle': '1.1'}),
    'refused-supply-share-below-0': hour({'Ratfuitevc_souffle': '-0.1'}),
    'refused-positive-extract-flow': hour({'q_rep_rafnoc': 300}),
    'refused-positive-extract-leaks': hour({'q_rep_fuites': 20}),
    'refused-positive-normal-extract-flow': hour({'q_spec_repris_normal': 5, 'q_repris_cond_normal': 0}),
    'refused-extract-fan-moves-too-little': hour({'q_repris_cond_normal': -100}),
    'refused-negative-supply-flow': hour({'q_souf_rafnoc': -280}),
    'refused-negative-supply-leaks': hour({'q_souf_fuites': -24}),
    'refused-negative-normal-supply-flow': hour({'q_spec_souffle_normal': -5}),
    'refused-supply-fan-moves-too-little': hour({'q_souffle_cond_normal': 100}),
    'refused-negative-power': hour(P_vent_rafnoc_rep=-1),
    'refused-negative-supply-power': hour(P_vent_rafnoc_souf=-1),
    'refused-negative-normal-power': hour(P_vent_rep_normal=-1),
    'refused-negative-normal-supply-power': hour(P_vent_souf_normal=-1),
}
