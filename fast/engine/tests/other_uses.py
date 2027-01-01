"""Calculates the Bbio of a school, a nursery, a sports hall, a canteen and other uses with the program of the specification, spec/tools/join.py, which reads the components.
The specification itself has whole years of offices only. All values are invented, and each building has something that the others have not.

    python3 fast/engine/tests/other_uses.py FOLDER [NAME...]     # an empty folder for a copy of the specification. Without a name all of them. Writes tests/other-uses.json
"""
import copy
import json
import shutil
import subprocess
import sys
from pathlib import Path

import yaml

from times_of_uses import airport, beds, health_by_day, hotel, restaurant, shop, workshop
from two_of_a_kind import venetian_blinds

HERE = Path(__file__).resolve().parent
SPEC = HERE.parents[2] / 'spec'
OFFICE = 'office-with-electric-radiators'


def timetables(office):
    """Those of the office with three kinds of rooms, Wednesday afternoon free, a whole month of holidays, and shares of light and of ventilation."""
    t = copy.deepcopy(office)
    t['values'] |= {'Rat_loc': [0.6, 0.1, 0.3], 'is_hab': [0, 0, 0], 'N_occ_nom': [0.5, 0.1, 0], 'Q_max_occ': [75, 90, 0], 'w_max_occ': [0.045, 0.055, 0],
                    'Q_max_proc': [4, 15, 1], 'w_max_proc': [0, 0.001, 0.0005]}
    tables = t['tables']
    for name in ('t_occ', 't_ch', 't_w'):
        tables[name]['rooms'] = tables[name]['rooms'][:3]
    for name in ('p_occ', 'p_vent', 'p_light'):
        tables[name]['week'][2][13:] = [0] * 11
        tables[name]['year'][6] = [0] * 4
    for day in tables['p_light']['week'][:5]:
        day[8] = day[8] * 0.5
    for day in tables['p_vent']['week'][:5]:
        day[7] = 0.4
    return t


# What differs from the office: numbers of the house, of all windows and of single windows, windows that come with it, and the kinds of rooms.
BUILDINGS = {
    'school': {
        'house': {'Usage_number': '5', 'Pocc': 0.7, 'expo_BR': 'BR2', 'origine_Q_4Pa': 'default'},
        'every_window': {'protection': 'shutter', 'drive': 'motor'},
        'rooms': [['classroom', 0.6, 0.85], ['office', 0.08, 0.7], ['documentation-centre', 0.07, 0.6], ['circulation', 0.2, 0.3], ['toilets', 0.05, 0]],
    },
    'sports-hall': {
        'house': {'Usage_number': '25', 'Pocc': 0.9, 'h_zone': 8.0, 'V': 2900},
        'windows': {'south': {'type_baie_l': 0}, 'north': {'type_baie_l': 0}},
        'more': [{'name': 'roof', 'A_b': 24, 'alpha_b': 0, 'beta_b': 0, 'type_baie_l': 1, 'l_p': 1, 'h_p': 1, 'd_hm': 0, 'd_hp': 0}],
        'rooms': [['sports-hall', 0.75, 1], ['showers', 0.15, 0.4], ['circulation', 0.1, 0.25]],
        'spread': 'yes',
    },
    'canteen': {
        'house': {'Usage_number': '26', 'Pocc': 0.9, 'h_zone': 2.9, 'expo_BR': 'BR3'},
        'every_window': {'drive': 'motor'},
        'rooms': [['restaurant', 0.7, 0.8], ['kitchen', 0.22, 0.3], ['service-room', 0.08, 0]],
    },
}
BUILDINGS['nursery'] = {
    'house': {'Usage_number': '12', 'Pocc': 0.7, 'h_zone': 3.0, 'expo_BR': 'BR2'},
    'every_window': {'drive': 'motor'},
    'rooms': [['playroom', 0.5, 0.9], ['rest-room', 0.2, 0.6], ['office', 0.06, 0.7], ['circulation', 0.16, 0.2], ['toilets-and-changing-rooms', 0.08, 0.3]],
}
# The daylight of each kind of rooms times the share of its floor that daylight reaches, over that share of the whole group: a rule of the engine that the specification does not have.
BUILDINGS['school-with-daylight-by-room'] = BUILDINGS['school'] | {'component': ['artificial-lighting-of-other-uses', "if grand_volume == 'yes' else Einat_2\"", "if grand_volume == 'yes' else Einat_2 * Ratio_ecl_nat * A_gr / A_eclnat2\""]}

# The same canteen, cooled to the normal setpoint only for the meals: people are there with a higher setpoint too, which raises the limits of Eq. 58 (p. 76).
BUILDINGS['canteen-cooled-for-the-meals'] = BUILDINGS['canteen'] | {'cooled_from_to': [[8, 9], [12, 14]]}

BUILDINGS['office-with-venetian-blinds'] = {'house': {}, 'build': venetian_blinds, 'rooms': [['office', 0.62, 0.8], ['meeting-room', 0.12, 0.7], ['circulation', 0.22, 0.15], ['toilets', 0.04, 0]]}


# Of the restaurants only the one that is open all day (13) has people at night, and only for the ceiling fans: the Bbio of 13 to 16 differs by the timetables alone.
BUILDINGS['restaurant'] = {
    'house': {'Usage_number': '13', 'Pocc': 0.9, 'h_zone': 3.2, 'expo_BR': 'BR2', 'origine_Q_4Pa': 'default'},
    'every_window': {'protection': 'shutter'},
    'rooms': [['restaurant', 0.66, 0.8], ['kitchen', 0.24, 0.2], ['service-room', 0.1, 0]],
    'times': restaurant,
}
BUILDINGS['private-sports-hall'] = {
    'house': {'Usage_number': '28', 'Pocc': 0.9, 'h_zone': 7.0, 'V': 2600, 'origine_Q_4Pa': 'default'},
    'windows': {'south': {'type_baie_l': 0}},
    'rooms': [['sports-hall', 0.65, 0.7], ['toilets-and-changing-rooms', 0.15, 0.2], ['showers', 0.05, 0], ['circulation', 0.1, 0.5], ['service-room', 0.05, 0]],
}
# The large sales area is a hall of large volume with one of the façades, and the small one an ordinary room.
BUILDINGS['shop'] = {
    'house': {'Usage_number': '17', 'Pocc': 0.7, 'h_zone': 4.5, 'V': 2000, 'origine_Q_4Pa': 'default'},
    'every_window': {'drive': 'motor'},
    'windows': {'south': {'type_baie_l': 0}},
    'rooms': [['sales-area-above-300-m2', 0.5, 0.4], ['sales-area-up-to-300-m2', 0.2, 0.7], ['circulation', 0.2, 0.3], ['service-room', 0.06, 0], ['toilets', 0.04, 0]],
    'times': shop,
}
BUILDINGS['library'] = {
    'house': {'Usage_number': '6', 'Pocc': 0.7, 'h_zone': 3.0, 'origine_Q_4Pa': 'default'},
    'every_window': {'drive': 'motor'},
    'rooms': [['documentation-centre', 0.6, 0.8], ['multi-purpose-room', 0.08, 0.6], ['meeting-room', 0.1, 0.7], ['office', 0.06, 0.9], ['circulation', 0.1, 0.2], ['service-room', 0.03, 0], ['toilets', 0.03, 0]],
}
BUILDINGS['changing-rooms'] = {
    'house': {'Usage_number': '18', 'Pocc': 0.9, 'h_zone': 2.8, 'origine_Q_4Pa': 'default'},
    'every_window': {'protection': 'shutter', 'drive': 'motor'},
    'rooms': [['toilets', 0.5, 0.3], ['showers', 0.3, 0.1], ['circulation', 0.2, 0.5]],
}
# Its windows open for a tenth of their area. With the 0.3 of the other buildings the year hangs on the rounding of a computer: see the test.
BUILDINGS['airport'] = {
    'house': {'Usage_number': '22', 'Pocc': 0.9, 'h_zone': 4.0, 'V': 1800, 'origine_Q_4Pa': 'default'},
    'every_window': {'drive': 'motor', 'Rouvmax_b': 0.1},
    'rooms': [['passenger-area', 0.6, 0.6], ['shop', 0.1, 0.1], ['security-check', 0.08, 0], ['office', 0.07, 0.9], ['circulation', 0.1, 0.3], ['toilets-and-changing-rooms', 0.05, 0]],
    'times': airport,
}
# The rooms of a hotel without beds. Those with one or two stars (10) have no bar and no meeting rooms in Table 78, and less hot water.
BUILDINGS['hotel-by-day'] = {
    'house': {'Usage_number': '11', 'Pocc': 0.8, 'h_zone': 3.0, 'expo_BR': 'BR2', 'origine_Q_4Pa': 'default'},
    'every_window': {'protection': 'shutter'},
    'rooms': [['bar', 0.15, 0.5], ['breakfast-room', 0.3, 0.9], ['meeting-room', 0.15, 0.7], ['office', 0.1, 0.8], ['circulation', 0.25, 0.3], ['toilets', 0.05, 0]],
}
BUILDINGS['health-by-day'] = {
    'house': {'Usage_number': '21', 'Pocc': 0.5, 'h_zone': 3.0, 'origine_Q_4Pa': 'default'},
    'every_window': {'protection': 'shutter', 'drive': 'motor'},
    'rooms': [['waiting-and-consulting-room', 0.35, 0.8], ['production-area', 0.15, 0.3], ['office', 0.1, 0.8], ['meeting-room', 0.05, 0.7], ['showers', 0.05, 0], ['circulation', 0.25, 0.3], ['toilets', 0.05, 0]],
    'times': health_by_day,
}
# The production area is a hall of large volume (p. 474) with roof windows that are spread evenly. Its windows open as little as those of the airport.
BUILDINGS['workshop'] = {
    'house': {'Usage_number': '23', 'Pocc': 0.7, 'h_zone': 6.0, 'V': 2400, 'origine_Q_4Pa': 'default'},
    'every_window': {'drive': 'motor', 'Rouvmax_b': 0.1},
    'windows': {'south': {'type_baie_l': 0}},
    'more': [{'name': 'roof', 'A_b': 20, 'alpha_b': 0, 'beta_b': 0, 'type_baie_l': 1, 'l_p': 1, 'h_p': 1, 'd_hm': 0, 'd_hp': 0}],
    'rooms': [['production-area', 0.75, 1], ['office', 0.08, 0.8], ['service-room', 0.04, 0], ['circulation', 0.08, 0.2], ['toilets-and-changing-rooms', 0.03, 0], ['showers', 0.02, 0]],
    'spread': 'yes',
    'times': workshop,
}
# Where people sleep: no air moves between the storeys of a zone of more than 3 m (p. 146).
BUILDINGS['hotel'] = {
    'house': {'Usage_number': '9', 'Pocc': 0.8, 'h_zone': 3.2, 'expo_BR': 'BR2', 'origine_Q_4Pa': 'default'},
    'every_window': {'protection': 'shutter'},
    'rooms': [['bedroom', 0.7, 0.7], ['circulation', 0.2, 0.1], ['toilets', 0.06, 0], ['service-room', 0.04, 0]],
    'times': hotel,
}
BUILDINGS['care-home'] = {
    'house': {'Usage_number': '19', 'Pocc': 0.8, 'h_zone': 3.2, 'origine_Q_4Pa': 'default'},
    'every_window': {'protection': 'shutter', 'drive': 'motor'},
    'rooms': [['bedroom', 0.5, 0.8], ['common-room', 0.15, 0.9], ['circulation', 0.2, 0.2], ['office', 0.05, 0.8], ['toilets', 0.05, 0], ['service-room', 0.05, 0]],
    'times': beds,
}
BUILDINGS['hospital'] = {
    'house': {'Usage_number': '20', 'Pocc': 0.8, 'h_zone': 3.2, 'expo_BR': 'BR2', 'origine_Q_4Pa': 'default'},
    'every_window': {'drive': 'motor'},
    'rooms': [['bedroom', 0.45, 0.8], ['care-room', 0.15, 0.3], ['waiting-and-consulting-room', 0.05, 0.5], ['circulation', 0.25, 0.2], ['toilets', 0.05, 0], ['showers', 0.05, 0]],
    'times': beds,
}


def cooled_for_the_meals(times, meals):
    t = copy.deepcopy(times)
    for day in t['tables']['p_fr']['week']:
        for h, state in enumerate(day):
            if state == 1 and not any(a <= h < b for a, b in meals):
                day[h] = 0
    return t


def main():
    folder = Path(sys.argv[1])
    there = folder / 'spec'
    shutil.copytree(SPEC, there, ignore=shutil.ignore_patterns('JOURNAL.md', '__pycache__', 'vectors'), dirs_exist_ok=True)
    data = there / 'year' / 'buildings'
    office = json.loads((data / f'{OFFICE}-house.json').read_text())
    times = timetables(json.loads((data / f'{OFFICE}-timetables.json').read_text()))
    (data / 'other-timetables.json').write_text(json.dumps(times))
    file = HERE / 'other-uses.json'
    out = json.loads(file.read_text()) if sys.argv[2:] else {'about': 'Written by other_uses.py. Buildings and timetables are invented.', 'timetables': times, 'buildings': {}}
    for name in sys.argv[2:] or BUILDINGS:
        own = BUILDINGS[name]
        mine = cooled_for_the_meals(times, own['cooled_from_to']) if 'cooled_from_to' in own else own['times'](json.loads((data / f'{OFFICE}-timetables.json').read_text())) if 'times' in own else None
        if mine:
            (data / f'{name}-timetables.json').write_text(json.dumps(mine))
        if 'component' in own:
            component, text, other = own['component']
            component = there / 'components' / f'{component}.yaml'
            before = component.read_text()
            assert before.count(text) == 1
            component.write_text(before.replace(text, other))
        house = copy.deepcopy(office)
        house['house'] |= own['house']
        house['every_window'] |= own.get('every_window', {})
        for w in house['windows']:
            w |= own.get('windows', {}).get(w['name'], {})
        house['windows'] += own.get('more', [])
        plan = yaml.safe_load((data / f'{OFFICE}.yaml').read_text())
        plan |= {'house': f'{name}-house.json', 'timetables': f'{name}-timetables.json' if mine else 'other-timetables.json', 'calculations': {'Th-B': plan['calculations']['Th-B']}}
        plan['data'] = [row for row in plan['data'] if 'Th-B' in row.get('in', ['Th-B'])]
        kinds, shares, daylight = zip(*own['rooms'])
        for row in plan['data']:
            v = row['values']
            for key, value in {'type_local': kinds, 'Ratio_local': shares, 'Ratio_ecl_nat': daylight}.items():
                if key in v:
                    v[key] = list(value)
            if 'baies_type_1' in v:
                v['baies_type_1'] = own.get('spread', 'no')
            for key in ('P_ecl_tot_projet', 'P_ecl_aux_projet', 'Ei_proj', 'Eff_ecl_immo_projet'):      # no effect in the Bbio
                if key in v:
                    v[key] = [0] * len(kinds)
            for key in ('Gest_ecl_projet', 'Grad_ecl_projet', 'Fr_Grad_ecl_projet'):
                if key in v:
                    v[key] = ['1'] * len(kinds)
        if own.get('times') is beds:      # never without people, so there is no such hour to look at
            del plan['calculations']['Th-B']['hours']['night']
        if 'build' in own:
            own['build'](plan, plan['calculations']['Th-B'], house)
        (data / f'{name}-house.json').write_text(json.dumps(house))
        (data / f'{name}.yaml').write_text(yaml.safe_dump(plan, sort_keys=False))
        done = subprocess.run([sys.executable, str(there / 'tools' / 'join.py'), name, '--write'], capture_output=True, text=True)
        if 'component' in own:
            component.write_text(before)
        print(name, done.stdout[-1500:], done.stderr[-1500:])
        found = json.loads((data / f'{name}.json').read_text())['calculations']['Th-B']
        out['buildings'][name] = {**{k: house[k] for k in ('house', 'walls', 'bridges', 'windows', 'every_window')}, 'rooms': own['rooms'], 'spread': own.get('spread', 'no'), 'year': found['year'], 'checks': found['checks'], **({'timetables': mine} if mine else {})}
    file.write_text(json.dumps(out, separators=(',', ':')) + '\n')


main()
