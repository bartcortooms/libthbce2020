"""Invented timetables for uses whose hours differ from those of an office. Each starts from the timetables of the office of the specification."""
import copy

DAYS = range(7)


def restaurant(office):
    """Open from 10 to 15 and from 17 to midnight on every day, with heat, cold and light from an hour earlier on. Heating and cooling stop an hour before the people go, except at midnight."""
    t = copy.deepcopy(office)
    t['values'] |= {'Rat_loc': [0.7, 0.3], 'is_hab': [0, 0], 'N_occ_nom': [0.5, 0], 'Q_max_occ': [80, 0], 'w_max_occ': [0.06, 0], 'Q_max_proc': [5, 40], 'w_max_proc': [0.001, 0.01]}
    people = [int(10 <= h < 15 or h >= 17) for h in range(24)]
    early = [int(9 <= h < 15 or h >= 16) for h in range(24)]
    comfort = [int(9 <= h < 14 or h >= 16) for h in range(24)]
    tables = t['tables']
    for name, day in {'p_occ': people, 'p_mob': people, 'p_vent': people, 'p_light': early, 'p_ch': comfort, 'p_fr': comfort}.items():
        tables[name]['week'] = [day for _ in DAYS]
        tables[name]['year'] = [[1] * len(month) for month in tables[name]['year']]
    for name, part in {'t_occ': 0.8, 't_ch': 0.6, 't_w': 0.5}.items():
        tables[name]['rooms'] = [{'week': [[part * x for x in people] for _ in DAYS], 'year': tables['p_occ']['year']} for _ in range(2)]
    tables['p_ECS']['week'] = [[round(x / 12 / 7, 6) for x in people] for _ in DAYS]
    tables['p_ECS']['year'] = tables['p_occ']['year']
    return t


def shop(office):
    """Open from 8 to 20 on six days, with heat and cold from 7 to 19. From 6 to 7 half of the light and half of the ventilation: an hour that counts as occupied for the air and not for the people."""
    t = copy.deepcopy(office)
    t['values'] |= {'Rat_loc': [0.6, 0.4], 'is_hab': [0, 0], 'N_occ_nom': [0.2, 0], 'Q_max_occ': [90, 0], 'w_max_occ': [0.055, 0], 'Q_max_proc': [6, 3], 'w_max_proc': [0, 0]}
    people = [int(8 <= h < 20) for h in range(24)]
    early = [0.5 if h == 6 else int(7 <= h < 20) for h in range(24)]
    comfort = [int(7 <= h < 19) for h in range(24)]
    tables = t['tables']
    for name, day in {'p_occ': people, 'p_mob': people, 'p_vent': early, 'p_light': early, 'p_ch': comfort, 'p_fr': comfort}.items():
        tables[name]['week'] = [day if d < 6 else [-1 if name in ('p_ch', 'p_fr') else 0] * 24 for d in DAYS]
        tables[name]['year'] = [[1] * len(month) for month in tables[name]['year']]
    for name, part in {'t_occ': 0.5, 't_ch': 0.9, 't_w': 0}.items():
        tables[name]['rooms'] = [{'week': [[part * x if d < 6 else 0 for x in people] for d in DAYS], 'year': tables['p_occ']['year']} for _ in range(2)]
    tables['p_ECS']['week'] = [[round(x / 12 / 6, 6) if d < 6 else 0 for x in people] for d in DAYS]
    tables['p_ECS']['year'] = tables['p_occ']['year']
    return t


def every_day(office, first, last, values, shares):
    """A place where people are from `first` to `last` o'clock on every day of the year, with heat, cold, air and light in the same hours and a reduced setpoint in the others."""
    t = copy.deepcopy(office)
    t['values'] |= values
    here = [int(first <= h < last) for h in range(24)]
    tables = t['tables']
    always = [[1] * len(month) for month in tables['p_occ']['year']]
    for name in ('p_occ', 'p_mob', 'p_vent', 'p_light', 'p_ch', 'p_fr'):
        tables[name] |= {'week': [here for _ in DAYS], 'year': always}
    for name, part in shares.items():
        tables[name]['rooms'] = [{'week': [[part * x for x in here] for _ in DAYS], 'year': always} for _ in values['Rat_loc']]
    tables['p_ECS'] |= {'week': [[round(x / (last - first) / 7, 6) for x in here] for _ in DAYS], 'year': always}
    return t


def airport(office):
    """From 5 to 23 o'clock, with many people and few appliances."""
    return every_day(office, 5, 23, {'Rat_loc': [0.8, 0.2], 'is_hab': [0, 0], 'N_occ_nom': [0.25, 0.05], 'Q_max_occ': [90, 90], 'w_max_occ': [0.055, 0.055], 'Q_max_proc': [3, 12], 'w_max_proc': [0, 0]},
                     {'t_occ': 0.6, 't_ch': 0.7, 't_w': 0})


def health_by_day(office):
    """From 7 to 20 o'clock and 21 °C in the hours with people, 18 °C in the others."""
    return every_day(office, 7, 20, {'theta_iich_plus': 21, 'theta_iich_0': 18, 'Rat_loc': [0.5, 0.5], 'is_hab': [0, 0], 'N_occ_nom': [0.15, 0.1], 'Q_max_occ': [90, 90], 'w_max_occ': [0.055, 0.055], 'Q_max_proc': [8, 5], 'w_max_proc': [0.001, 0]},
                     {'t_occ': 0.7, 't_ch': 0.5, 't_w': 0.5})


def workshop(office, half=None):
    """From 6 to 22 o'clock on six days, at 15 °C and never cooled by more than the fresh air of the night. Closed for two weeks in August. In the last week of December the light, the air, the people and the machines are at one half.
    With `half` the occupation, heating and cooling of that week are 0.5 too, as the workbook has them. The specification refuses that, and its option `whole-week` takes 1."""
    t = every_day(office, 6, 22, {'theta_iich_plus': 15, 'theta_iich_0': 7, 'theta_iich_minus': 7, 'theta_iifr_plus': 26, 'theta_iifr_0': 30, 'theta_iifr_minus': 30, 'Rat_loc': [0.8, 0.2], 'is_hab': [0, 0], 'N_occ_nom': [0.03, 0.1],
                                  'Q_max_occ': [120, 90], 'w_max_occ': [0.15, 0.055], 'Q_max_proc': [14, 6], 'w_max_proc': [0.002, 0]}, {'t_occ': 0.9, 't_ch': 0.7, 't_w': 0.4})
    tables = t['tables']
    for name in ('p_occ', 'p_mob', 'p_vent', 'p_light', 'p_ch', 'p_fr', 'p_ECS', 't_occ', 't_ch', 't_w'):
        comfort = name in ('p_ch', 'p_fr')
        for one in tables[name].get('rooms', [tables[name]]):
            one['week'] = [day if d < 6 else [-1 if comfort else 0] * 24 for d, day in enumerate(one['week'])]
            year = [list(month) for month in one['year']]
            year[7][1:3] = [-1 if comfort else 0] * 2
            year[11][3] = half if half is not None and (comfort or name == 'p_occ') else 1 if comfort or name == 'p_occ' else 0.5
            one['year'] = year
    return t


def hotel(office):
    """Guests from 19 to 9 o'clock in every night of the year, with light until 23 and from 6 on, and a reduced setpoint from 10 to 17."""
    t = every_day(office, 0, 24, {'Rat_loc': [0.75, 0.25], 'is_hab': [0, 0], 'N_occ_nom': [0.08, 0], 'Q_max_occ': [65, 0], 'w_max_occ': [0.04, 0], 'Q_max_proc': [5, 2], 'w_max_proc': [0.0015, 0]}, {'t_occ': 0.7, 't_ch': 0.4, 't_w': 0.3})
    here, tables = [int(h < 9 or h >= 19) for h in range(24)], t['tables']
    comfort, light = [int(h < 10 or h >= 17) for h in range(24)], [int(6 <= h < 9 or 18 <= h < 23) for h in range(24)]
    for name, day in {'p_occ': here, 'p_mob': here, 'p_vent': here, 'p_light': light, 'p_ch': comfort, 'p_fr': comfort, 'p_ECS': [round(x / 8 / 7, 6) for x in light]}.items():
        tables[name]['week'] = [day for _ in DAYS]
    for name in ('t_occ', 't_w'):
        for room in tables[name]['rooms']:
            room['week'] = [[x * y for x, y in zip(day, here)] for day in room['week']]
    return t


def beds(office):
    """People at every hour of the year, 21 °C, and 0.35 of the light from 22 to 7 o'clock."""
    t = every_day(office, 0, 24, {'theta_iich_plus': 21, 'theta_iich_0': 18, 'theta_iich_minus': 7, 'Rat_loc': [0.6, 0.4], 'is_hab': [0, 0], 'N_occ_nom': [0.06, 0.02], 'Q_max_occ': [70, 90], 'w_max_occ': [0.045, 0.055], 'Q_max_proc': [5, 6],
                                  'w_max_proc': [0.001, 0]}, {'t_occ': 0.8, 't_ch': 0.5, 't_w': 0.3})
    t['tables']['p_light']['week'] = [[1 if 7 <= h < 22 else 0.35 for h in range(24)] for _ in DAYS]
    return t
