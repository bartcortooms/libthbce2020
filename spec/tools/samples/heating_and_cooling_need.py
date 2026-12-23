from samples import pick


def runs(free, by_air, by_radiation):
    """Each run: mean air and mean radiant temperature, then the other temperatures wanted."""
    names = [('0_0', free), ('10_0', by_air), ('0_10', by_radiation)]
    given = {}
    for name, (air, radiant, *others) in names:
        given |= {f'theta_i_moy_{name}': str(air), f'theta_rm_moy_{name}': str(radiant), f'theta_{name}': [str(x) for x in (air, radiant, *others)]}
    return given


def hour(free, by_air, by_radiation, area=100, heat=19, cold=26, may_heat=1, may_cool=1, system=1):
    return {'A_gr': str(area), 'theta_iich': str(heat), 'theta_iifr': str(cold), 'Aut_ch_pro': str(may_heat), 'Aut_fr_pro': str(may_cool),
            'i_clim': str(system), **runs(free, by_air, by_radiation)}


def draw(rng):
    air = rng.choice([rng.uniform(6, 20), rng.uniform(18, 28), rng.uniform(25, 38)])
    free = [round(air + rng.uniform(-1.5, 1.5), 1) for _ in range(rng.randint(2, 4))]
    by_air = [round(x + rng.uniform(0.6, 2.5), 1) for x in free]
    by_radiation = [round(x + rng.uniform(0.4, 2), 1) for x in free]
    # What the thermostat senses, half air and half radiant, and a temperature that rises by the same in both runs.
    for run in (free, by_air, by_radiation):
        run.insert(2, round((run[0] + run[1]) / 2, 2))
        run.insert(3, 17 if run is free else 18.2)
    heat, cold = rng.choice([(19, 26), (16, 30), (7, 30), (21, 24)])
    return hour(free, by_air, by_radiation, pick(rng, 15, 400), heat, cold, *(int(rng.random() < 0.6) for _ in range(2)), int(rng.random() < 0.6))


# Mean air, mean radiant and, for the next hour, the mass at the end.
COLD = ([16, 16.4, 17], [17.8, 16.8, 17.1], [16.6, 17.2, 17.3])
WARM = ([28, 27.6, 27], [29.8, 28, 27.1], [28.6, 28.4, 27.3])
MILD = ([22, 21.6, 21], [23.8, 22, 21.1], [22.6, 22.4, 21.3])
EXACT = ([19, 19, 19], [20.6, 19.4, 19.1], [19.6, 20.4, 19.3])

# Cases chosen for a reason. The name says which.
NAMED = {
    'cold-hour-in-the-heating-season': hour(*COLD, may_cool=0),
    'warm-hour-in-the-cooling-season': hour(*WARM, may_heat=0),
    'nothing-needed-between-the-setpoints': hour(*MILD),
    'exactly-at-the-heating-setpoint': hour(*EXACT),
    'cold-hour-out-of-the-heating-season': hour(*COLD, may_heat=0),
    'cold-hour-in-the-cooling-season-only': hour(*COLD, may_heat=0, may_cool=1),
    'warm-hour-out-of-the-cooling-season': hour(*WARM, may_cool=0),
    'warm-hour-in-a-home-without-cooling': hour(*WARM, system=0),
    'cold-hour-in-a-home-without-cooling': hour(*COLD, system=0),
    'summer-comfort-warm-hour-in-the-adaptive-period': hour(*WARM, may_heat=0, may_cool=0, system=0),
    'summer-comfort-cold-hour-in-the-heating-season': hour(*COLD, may_cool=0, system=0),
    'reduced-setpoint-at-night': hour(*COLD, heat=16),
    'small-room': hour(*COLD, area=12.5),
    'air-colder-than-the-setpoint-but-walls-warm-enough': hour([18, 20.4], [19.6, 20.8], [18.6, 21.2]),
    'equal-setpoints': hour(*WARM, heat=22, cold=22),
    'no-other-temperatures-asked': {**hour(*COLD), 'theta_0_0': [], 'theta_10_0': [], 'theta_0_10': []},
    'refused-cooling-setpoint-below-heating-setpoint': hour(*COLD, heat=22, cold=20),
    'refused-trial-power-that-does-not-warm': hour(COLD[0], COLD[0], COLD[0]),
    'refused-trial-power-that-cools': hour(COLD[1], COLD[0], COLD[0]),
    'refused-no-floor-area': hour(*COLD, area=0),
    'refused-half-a-permission': hour(*COLD, may_heat=0.5),
}

# Comparisons that give the same result either way.
AT_THE_SETPOINT = 'Exactly at the setpoint the temperature to reach is the one that is there, so the power is 0.'
AT_THE_LIMIT = {
    'theta_ic: theta_sd_0 < theta_i_eq_ch -> theta_sd_0 <= theta_i_eq_ch': AT_THE_SETPOINT,
    'theta_ic: theta_sd_0 > theta_i_eq_fr -> theta_sd_0 >= theta_i_eq_fr': AT_THE_SETPOINT,
    'phi_util: theta_sd_0 > theta_i_eq_fr -> theta_sd_0 >= theta_i_eq_fr': AT_THE_SETPOINT,
    'phi_util: theta_sd_0 < theta_i_eq_ch -> theta_sd_0 <= theta_i_eq_ch': AT_THE_SETPOINT,
    'domain: A_gr > 0 -> A_gr >= 0': 'Without an area the trial power is 0 and Eq. 825 divides by it, which is refused too.',
    'domain: theta_sd_10 > theta_sd_0 -> theta_sd_10 >= theta_sd_0': 'Without a difference Eq. 806 divides by zero, which is refused too.',
}
