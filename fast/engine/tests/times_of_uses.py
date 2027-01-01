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
