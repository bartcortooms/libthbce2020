from samples import pick


def runs(free, by_air, by_radiation):
    """Each run: mean air and mean radiant temperature, then the other temperatures wanted."""
    names = [('0_0', free), ('10_0', by_air), ('0_10', by_radiation)]
    given = {}
    for name, (air, radiant, *others) in names:
        given |= {f'theta_i_moy_{name}': str(air), f'theta_rm_moy_{name}': str(radiant), f'theta_{name}': [str(x) for x in (air, radiant, *others)]}
    return given


# The conventional emitter of p. 513, and no restart
BBIO = {'theta_iich_relance': '0', 'theta_iifr_relance': '100', 'P_em_eq_ch': '0.5', 'P_em_eq_fr': '0.5', 'P_sd_eq_ch': '0.5', 'P_sd_eq_fr': '0.5',
        'delta_vs_eq_ch': '0', 'delta_vs_eq_fr': '0', 'delta_vt_eq_ch': '0', 'delta_vt_eq_fr': '0', 'delta_presence_eq_ch': '0',
        'id_em_chaud': ['1'], 'id_em_froid': ['1'], 'Rat_eff_ch': ['1'], 'Rat_eff_fr': ['1'], 'P_per': ['0'],
        'theta_i_fin': '19', 'theta_rm_fin': '19'}      # for an option only
# A heated and cooled floor, and a fan coil for heating only
REAL = {**BBIO, 'P_em_eq_ch': '0.68', 'P_em_eq_fr': '0.2', 'delta_vs_eq_ch': '0.16', 'delta_vs_eq_fr': '0.1', 'delta_vt_eq_ch': '1.92', 'delta_vt_eq_fr': '-1.8',
        'delta_presence_eq_ch': '-0.06', 'id_em_chaud': ['1', '1'], 'id_em_froid': ['1', '0'], 'Rat_eff_ch': ['0.6', '0.4'], 'Rat_eff_fr': ['1', '0'], 'P_per': ['0.08', '0']}


def hour(free, by_air, by_radiation, area=100, heat=19, cold=26, may_heat=1, may_cool=1, system=1, kinds=None, **emitters):
    """An hour in Th-B, unless `emitters` gives other values. The third temperature is operative, unless `kinds` says otherwise."""
    kinds = kinds or ['operative' if i == 2 else 'other' for i in range(len(free))]
    return {'A_gr': str(area), 'theta_iich': str(heat), 'theta_iifr': str(cold), 'Aut_ch_pro': str(may_heat), 'Aut_fr_pro': str(may_cool),
            'i_clim': str(system), **BBIO, **emitters, 'temperature_kind': kinds, **runs(free, by_air, by_radiation)}


def shares(rng, able):
    """Shares of the emitters that can do it, adding up to 1. All 0 if none can."""
    parts = [rng.randint(1, 9) * (one == '1') for one in able]
    return [f'{part}/{sum(parts)}' if part else '0' for part in parts]


def draw_emitters(rng):
    n = rng.choice([1, 2, 2, 3])
    heats, cools = ([rng.choice(['1', '1', '0']) for _ in range(n)] for _ in range(2))
    sensed = rng.choice(['0.5', '0.5', '0.3', '0.8'])
    return {
        'theta_iich_relance': rng.choice(['0', '0', '19', '20.5']), 'theta_iifr_relance': rng.choice(['100', '100', '26', '24']),
        'P_em_eq_ch': pick(rng, 0.2, 0.95, 2), 'P_em_eq_fr': pick(rng, 0.2, 0.95, 2), 'P_sd_eq_ch': sensed, 'P_sd_eq_fr': rng.choice([sensed, sensed, '0.6']),
        'delta_vs_eq_ch': pick(rng, 0, 1.2, 2), 'delta_vs_eq_fr': pick(rng, -0.3, 0.8, 2), 'delta_vt_eq_ch': pick(rng, 0.2, 2.5, 2), 'delta_vt_eq_fr': pick(rng, -2, -0.4, 2),
        'delta_presence_eq_ch': rng.choice(['0', '-0.15', '-0.06']), 'id_em_chaud': heats, 'id_em_froid': cools, 'Rat_eff_ch': shares(rng, heats),
        'Rat_eff_fr': shares(rng, cools), 'P_per': [rng.choice(['0', pick(rng, 0, 0.3, 2)]) for _ in range(n)]}


def draw(rng):
    air = rng.choice([rng.uniform(6, 20), rng.uniform(18, 28), rng.uniform(25, 38)])
    emitters = draw_emitters(rng) if rng.random() < 0.7 else BBIO
    free = [round(air + rng.uniform(-1.5, 1.5), 1) for _ in range(rng.randint(2, 4))]
    by_air = [round(x + rng.uniform(0.6, 2.5), 1) for x in free]
    by_radiation = [round(x + rng.uniform(0.4, 2), 1) for x in free]
    # What the thermostat for heating senses, twice, and a temperature that rises by the same in both runs.
    share = float(emitters['P_sd_eq_ch'])
    for run in (free, by_air, by_radiation):
        sensed = round(share * run[0] + (1 - share) * run[1], 2)
        run[2:2] = [sensed, sensed, 17 if run is free else 18.2]
    kinds = ['other', 'other', 'operative', 'other', *(rng.choice(['operative', 'other']) for _ in free[4:])]
    heat, cold = rng.choice([(19, 26), (16, 30), (7, 30), (21, 24)])
    # Power that no emitter can give is refused, so such a group has no permission.
    may = (int('1' in emitters[able] and rng.random() < 0.6) for able in ('id_em_chaud', 'id_em_froid'))
    return hour(free, by_air, by_radiation, pick(rng, 15, 400), heat, cold, *may, int(rng.random() < 0.7), kinds=kinds, **emitters)


# Mean air, mean radiant and, for the next hour, the mass at the end.
COLD = ([16, 16.4, 17], [17.8, 16.8, 17.1], [16.6, 17.2, 17.3])
WARM = ([28, 27.6, 27], [29.8, 28, 27.1], [28.6, 28.4, 27.3])
MILD = ([22, 21.6, 21], [23.8, 22, 21.1], [22.6, 22.4, 21.3])
EXACT = ([19, 19, 19], [20.6, 19.4, 19.1], [19.6, 20.4, 19.3])
EXACT_HIGHER = ([22.6, 21.4, 21.1], [21.6, 22.4, 21.3])
# Too cold for heating and too warm for cooling, once the variations of the emitters are counted
CROSSED = ([22.6, 22.6, 22.6], [24.2, 23, 22.7], [23.2, 24, 22.9])

# Cases chosen for a reason. The name says which.
NAMED = {
    'cold-hour-in-the-heating-season': hour(*COLD, may_cool=0),
    'warm-hour-in-the-cooling-season': hour(*WARM, may_heat=0),
    'nothing-needed-between-the-setpoints': hour(*MILD),
    'exactly-at-the-heating-setpoint': hour(*EXACT),
    'cold-hour-out-of-the-heating-season': hour(*COLD, may_heat=0),
    'cold-hour-in-the-cooling-season-only': hour(*COLD, may_heat=0, may_cool=1),
    'warm-hour-out-of-the-cooling-season': hour(*WARM, may_cool=0),
    'warm-hour-without-a-cooling-system-in-a-cooling-season': hour(*WARM, system=0),
    'cold-hour-without-a-cooling-system': hour(*COLD, system=0),
    'summer-comfort-warm-hour-in-the-adaptive-period': hour(*WARM, may_heat=0, may_cool=0, system=0),
    'summer-comfort-cold-hour-in-the-heating-season': hour(*COLD, may_cool=0, system=0),
    'reduced-setpoint-at-night': hour(*COLD, heat=16),
    'small-room': hour(*COLD, area=12.5),
    'air-colder-than-the-setpoint-but-walls-warm-enough': hour([18, 20.4], [19.6, 20.8], [18.6, 21.2]),
    'equal-setpoints': hour(*WARM, heat=22, cold=22),
    'no-other-temperatures-asked': {**hour(*COLD), 'temperature_kind': [], 'theta_0_0': [], 'theta_10_0': [], 'theta_0_10': []},
    # Real emitters
    'real-emitters-cold-hour': hour(*COLD, **REAL),
    'real-emitters-warm-hour': hour(*WARM, **REAL),
    'real-emitters-nothing-needed': hour(*MILD, **REAL),
    'real-emitters-cold-hour-out-of-the-heating-season': hour(*COLD, may_heat=0, **REAL),
    'real-emitters-warm-hour-out-of-the-cooling-season': hour(*WARM, may_cool=0, **REAL),
    'warm-enough-for-the-setpoint-but-not-for-its-variations': hour(*EXACT, **REAL),
    'exactly-at-the-corrected-heating-setpoint': hour([21, 21, 21], *EXACT_HIGHER, **{**REAL, 'delta_presence_eq_ch': '-0.08'}),
    'exactly-at-the-corrected-cooling-setpoint': hour([24.3, 24.3, 24.3], [26, 24.7, 24.4], [24.9, 25.7, 24.6], **REAL),
    'exactly-at-the-corrected-heating-setpoint-and-too-warm': hour([23, 23, 23], [24.6, 23.4, 23.1], [23.6, 24.4, 23.3], heat=21, cold=24, **{**REAL, 'delta_presence_eq_ch': '-0.08'}),
    'heating-restart-running': hour(*COLD, heat=16, **{**REAL, 'theta_iich_relance': '19'}),
    'heating-restart-lower-than-the-setpoint': hour(*COLD, heat=21, **{**REAL, 'theta_iich_relance': '19'}),
    'cooling-restart-running': hour(*WARM, cold=30, **{**REAL, 'theta_iifr_relance': '26'}),
    'floor-that-loses-a-fifth': hour(*COLD, **{**REAL, 'P_per': ['0.2', '0']}),
    'refused-emitter-that-cannot-heat-but-has-a-share': hour(*COLD, **{**REAL, 'id_em_chaud': ['1', '0']}),
    'refused-emitter-that-cannot-cool-but-has-a-share': hour(*WARM, **{**REAL, 'Rat_eff_fr': ['0.5', '0.5']}),
    'refused-heat-without-emitters': hour(*COLD, **{**REAL, 'id_em_chaud': [], 'id_em_froid': [], 'Rat_eff_ch': [], 'Rat_eff_fr': [], 'P_per': []}),
    'emitter-that-cannot-heat-but-has-a-share-in-a-warm-hour': hour(*WARM, **{**REAL, 'id_em_chaud': ['1', '0']}),
    'group-without-emitters-or-permission': hour(*COLD, may_heat=0, may_cool=0, system=0, **{**REAL, 'id_em_chaud': [], 'id_em_froid': [], 'Rat_eff_ch': [], 'Rat_eff_fr': [], 'P_per': []}),
    'uncooled-group-whose-neighbour-is-cooled': hour(*WARM, system=0, **{**REAL, 'id_em_froid': ['0', '0'], 'Rat_eff_fr': ['0', '0']}),
    'shares-that-are-rounded-thirds': hour(*COLD, **{**REAL, 'Rat_eff_ch': ['0.3333333333', '0.6666666666']}),
    'crossed-setpoints-in-both-seasons': hour(*CROSSED, heat=21, cold=24, **REAL),
    'crossed-setpoints-in-the-cooling-season-only': hour(*CROSSED, heat=21, cold=24, may_heat=0, **REAL),
    'crossed-setpoints-in-the-heating-season-only': hour(*CROSSED, heat=21, cold=24, may_cool=0, **REAL),
    'thermostat-of-air-for-heating-and-of-radiation-for-cooling': hour(*COLD, **{**REAL, 'P_sd_eq_ch': '1', 'P_sd_eq_fr': '0'}),
    'thermostat-of-radiation-for-heating-and-of-air-for-cooling': hour(*WARM, **{**REAL, 'P_sd_eq_ch': '0', 'P_sd_eq_fr': '1'}),
    'all-power-to-the-air': hour(*COLD, **{**REAL, 'P_em_eq_ch': '1', 'P_em_eq_fr': '0'}),
    'all-power-as-radiation': hour(*WARM, **{**REAL, 'P_em_eq_ch': '1', 'P_em_eq_fr': '0'}),
    'all-heat-as-radiation': hour(*COLD, **{**REAL, 'P_em_eq_ch': '0', 'P_em_eq_fr': '1'}),
    'all-cold-to-the-air': hour(*WARM, **{**REAL, 'P_em_eq_ch': '0', 'P_em_eq_fr': '1'}),
    'refused-cooling-setpoint-below-heating-setpoint': hour(*COLD, heat=22, cold=20),
    'refused-trial-power-that-does-not-warm': hour(COLD[0], COLD[0], COLD[0]),
    'refused-trial-power-that-cools': hour(COLD[1], COLD[0], COLD[0]),
    'refused-no-floor-area': hour(*COLD, area=0),
    'refused-half-a-permission': hour(*COLD, may_heat=0.5),
    'refused-half-a-permission-to-cool': hour(*COLD, may_cool=0.5),
    'refused-half-a-cooling-system': hour(*COLD, system=0.5),
    'refused-emitter-that-loses-everything': hour(*COLD, **{**REAL, 'P_per': ['1', '0']}),
    'refused-negative-back-loss': hour(*COLD, **{**REAL, 'P_per': ['-0.1', '0']}),
    'refused-negative-share-for-heating': hour(*COLD, **{**REAL, 'Rat_eff_ch': ['1.1', '-0.1']}),
    'refused-negative-share-for-cooling': hour(*COLD, **{**REAL, 'Rat_eff_fr': ['1.1', '-0.1']}),
    'refused-half-an-indicator-for-heating': hour(*COLD, **{**REAL, 'id_em_chaud': ['1', '0.5']}),
    'refused-half-an-indicator-for-cooling': hour(*COLD, **{**REAL, 'id_em_froid': ['1', '0.5']}),
    **{f'refused-{name}-{word}'.lower().replace('_', '-'): hour(*COLD, **{**REAL, name: value})
       for name in ('P_em_eq_ch', 'P_em_eq_fr', 'P_sd_eq_ch', 'P_sd_eq_fr') for word, value in (('below-0', '-0.1'), ('above-1', '1.1'))},
}

# Comparisons that give the same result either way.
AT_THE_SETPOINT = 'Exactly at the setpoint the temperature to reach is the one that is there, so the power is 0.'
ON_THE_MARGIN = 'Floating-point numbers cannot represent a sum that differs from 1 by exactly 1e-9, so no fair case can ask for it.'
AT_THE_LIMIT = {
    'sollicite: theta_sd_eq_fr > theta_i_eq_fr -> theta_sd_eq_fr >= theta_i_eq_fr': AT_THE_SETPOINT,
    'phi_util: theta_sd_eq_ch < theta_ich -> theta_sd_eq_ch <= theta_ich': AT_THE_SETPOINT,
    'phi_util: theta_sd_eq_fr > theta_ifr -> theta_sd_eq_fr >= theta_ifr': AT_THE_SETPOINT,
    'domain: abs(sum_over(emitter, id_em_chaud * Rat_eff_ch) - 1) <= rounding -> abs(sum_over(emitter, id_em_chaud * Rat_eff_ch) - 1) < rounding': ON_THE_MARGIN,
    'domain: abs(sum_over(emitter, id_em_froid * Rat_eff_fr) - 1) <= rounding -> abs(sum_over(emitter, id_em_froid * Rat_eff_fr) - 1) < rounding': ON_THE_MARGIN,
    'domain: P_per < 1 -> P_per <= 1': 'At 1 Eq. 810 divides by zero, which is refused too.',
    'domain: A_gr > 0 -> A_gr >= 0': 'Without an area the trial power is 0 and Eq. 825 divides by it, which is refused too.',
    'domain: theta_sd_10 > theta_sd_0 -> theta_sd_10 >= theta_sd_0': 'Without a difference Eq. 806 divides by zero, which is refused too.',
}
