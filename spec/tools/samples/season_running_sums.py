from fractions import Fraction

from samples import pick


def heating(j, stop=None, restart=None, second=None, autumn=None):
    """Whether the heating season is on, on day j: off from stop, on again from restart, off from second, on from autumn."""
    if j >= 183:
        return int(autumn is not None and j >= autumn)
    if stop is None or j < stop:
        return 1
    return int(restart is not None and j >= restart and (second is None or j < second))


def given(j, days, area='100', lag=0, **season):
    """All inputs of day j. days(d) gives the five totals from 9 h of day d. Yesterday's results come from adding up the days again.

    The equipment follows the season of the group `lag` days later.
    """
    def pro(d):
        return heating(d, **season)

    def eff(d):
        return max(pro(d), pro(d - lag)) if d > lag else pro(d)

    def total(name, last, count):
        return sum(Fraction(days(d)[name]) for d in range(last - count, last))

    restarted = season.get('restart')
    length = 0
    for d in range(1, j):
        runs = d > 1 and pro(d - 1) == 0 and (d >= 253 or (57 <= d <= 182 and eff(d - 2) == 0))
        length = min(28, length + 1) if runs else 0
    y = j - 1
    warm = y - 1 if 8 <= y <= 29 else 28 if 29 < y <= 182 else 0
    if 57 <= y <= 182 and pro(y - 1) and restarted and y > restarted:
        mean = min(28, y - restarted) if y >= restarted + 7 else 0
    else:
        mean = 28 if 57 <= y <= 182 and pro(y - 1) else 0
    cold = 28 if y >= 246 else 0
    past = list(range(j - 1, max(0, j - 30), -1))
    names = ['Nb_h_occ_jour', 'DH_ch_jour', 'DH_fr_jour', 'B_ch_jour', 'B_fr_jour']
    state = {
        'Nb_redemarrage_1': int(restarted is not None and y >= restarted),
        'Nb_j_integration_ch_1': length, 'Nb_h_occ_somme_ch_1': total('Nb_h_occ_jour', y, length), 'MG_dh_ch_1': total('DH_ch_jour', y, length),
        'Nb_h_total_somme_ch_1': 24 * mean, 'MG_bch_1': total('B_ch_jour', y, mean) / (24 * mean) / Fraction(area) if mean else 0,
        'Nb_h_occ_somme_fr_1': total('Nb_h_occ_jour', y, warm), 'MG_dh_fr_1': total('DH_fr_jour', y, warm),
        'MG_bfr_1': total('B_fr_jour', y, cold) / 672 / Fraction(area) if cold else 0,
    }
    return {
        'j': str(j), 'A_gr': area, 'age': [str(j - 1 - d) for d in past],
        **{name: [str(days(d)[name]) for d in past] for name in names},
        'Aut_ch_pro': [str(pro(d)) for d in past], 'Aut_ch_eff': [str(eff(d)) for d in past],
        **{name: str(value) for name, value in state.items()},
    }


def ordinary(d):
    """Invented totals that differ from day to day."""
    return {'Nb_h_occ_jour': 24 if d % 7 in (0, 6) else 16, 'DH_ch_jour': (7 * d) % 11 + 2, 'DH_fr_jour': (5 * d) % 13,
            'B_ch_jour': 5000 + 100 * ((3 * d) % 17), 'B_fr_jour': 3000 + 100 * ((4 * d) % 19)}


def draw(rng):
    made = {}

    def days(d):
        if d not in made:
            made[d] = {'Nb_h_occ_jour': rng.randint(0, 24), 'DH_ch_jour': pick(rng, 0, 90), 'DH_fr_jour': pick(rng, 0, 70),
                       'B_ch_jour': pick(rng, 0, 40000, 0), 'B_fr_jour': pick(rng, 0, 30000, 0)}
        return made[d]
    stop = rng.randint(57, 150)
    restart = stop + rng.randint(2, 40) if rng.random() < 0.8 else None
    season = {'stop': stop, 'restart': restart, 'second': restart and restart + rng.randint(7, 60), 'autumn': rng.randint(254, 330)}
    lag = rng.choice([0, 0, 1, 4])
    if restart:
        season['restart'] = restart = restart + lag
        season['second'] += lag
    near = [d + n for d in (stop, restart or stop) for n in (0, 1, 2, 3, 7, 8, 10, 27, 28, 29, 30)] + [57, 58, 60, season['autumn'], season['autumn'] + 1]
    if rng.random() < 0.2:
        return given(183, days, pick(rng, 30, 400), autumn=290)  # heating that ran until the last day of June
    j = rng.choice([rng.choice(near), rng.choice(near), rng.randint(1, 365), rng.randint(6, 40), rng.randint(180, 300), rng.choice([8, 246, 253, 254, 281])])
    return given(j, days, pick(rng, 30, 400), lag, **season)


SPRING = {'stop': 80, 'restart': 90, 'second': 130, 'autumn': 290}


def at(j):
    return given(j, ordinary, **SPRING)


# Cases chosen for a reason. The name says which.
NAMED = {
    'day-1': at(1),
    'day-7-before-any-sum': at(7),
    'day-8-first-warm-sum': at(8),
    'day-9': at(9),
    'day-29-warm-sum-is-full': at(29),
    'day-30-a-day-leaves': at(30),
    'day-57-first-mean-need': at(57),
    'day-57-heating-already-off': given(57, ordinary, stop=54),
    'day-58-heating-was-off-in-february': {
        **given(58, ordinary), 'Aut_ch_pro': ['0' if age == 7 else '1' for age in range(29)], 'Aut_ch_eff': ['0' if age == 7 else '1' for age in range(29)],
    },
    'day-58-mean-moves-on': at(58),
    'day-80-heating-stops': at(80),
    'day-after-the-stop': at(81),
    'second-day-after-the-stop': at(82),
    'cold-sum-grows': at(90),
    'cold-sum-of-four-weeks': given(120, ordinary, stop=80),
    'day-after-the-restart': at(91),
    'a-week-after-the-restart': at(97),
    'eight-days-after-the-restart': at(98),
    'four-weeks-after-the-restart': at(118),
    'and-a-day-later': at(119),
    'equipment-stops-four-days-later': given(84, ordinary, lag=4, stop=80),
    'and-the-cold-sum-two-days-after-that': given(86, ordinary, lag=4, stop=80),
    'day-182-heating-is-still-on': given(182, ordinary, autumn=290),
    'day-365': at(365),
    'day-183-nothing-runs': at(183),
    'day-183-after-heating-without-a-stop': given(183, ordinary, autumn=290),
    'day-246-first-mean-need-of-cold': at(246),
    'day-253-first-cold-sum-in-autumn': at(253),
    'day-281-cold-sum-in-autumn-moves-on': at(281),
    'day-300-heating-is-on': at(300),
    'refused-day-0': {**at(8), 'j': '0'},
    'refused-a-day-missing': {**at(100), **{k: v[:-1] for k, v in at(100).items() if isinstance(v, list)}},
    'refused-a-day-twice': {**at(100), 'age': ['0', *[str(a) for a in range(28)]]},
    'refused-no-floor': {**at(20), 'A_gr': '0'},
}

# Comparisons that give the same result in both forms, and why.
AT_THE_LIMIT = {
    **{f'{name}: j <= fin_extension -> j < fin_extension': 'On day 29 no line has age 28 yet, so nothing is taken away.' for name in ('Nb_h_occ_somme_fr', 'MG_dh_fr')},
    **{f'{name}: age < premiers_jours -> age <= premiers_jours': 'On day 8 there are only the ages 0 to 6.' for name in ('Nb_h_occ_somme_fr', 'MG_dh_fr')},
    'domain: age < count(day) -> age <= count(day)': 'No case has a list without the day that ended today, whose ages run from 1. Only this condition refuses it.',
}
