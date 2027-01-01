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
