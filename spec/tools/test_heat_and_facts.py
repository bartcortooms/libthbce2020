"""Two checks of the buildings with data that need no second program: heat in a tank comes from somewhere and goes somewhere, and a fact that is written in several places is the same in each."""
import unittest
from collections import defaultdict

from join import FOLDER, calculations, read, results

NAMES = sorted(p.stem for p in FOLDER.glob('*.yaml'))
WATER = 1.163       # Wh for each litre and kelvin (p. 1091)
ZONES = '1234'
# The same name with another meaning in each component, or for each run
OTHER_MEANING = {'service', 'z_ap', 'poste', 'energie', 'id_fonction', 'id_fougen', 'convection', 'theta_min_am', 'theta_max_av'}
WOOD = {'logs': 'buche', 'pellets': 'granules', 'chips': 'plaquettes'}
ENERGY = {'natural-gas': 'gaz', 'lpg': 'gaz', 'oil': 'fioul', **dict.fromkeys(WOOD, 'bois')}


def one(value):
    return value[0] if isinstance(value, list) and len(value) == 1 else value


def facts(data):
    """{(thing, name): {component: value}} of the values in data."""
    found = defaultdict(dict)
    for row in data['data']:
        for key, value in row['values'].items():
            found[row['at'].partition('/')[0], key][row['component']] = one(value)
    return found


def disagreements(data):
    known = facts(data)
    for (thing, key), values in known.items():
        if key not in OTHER_MEANING:
            # the two components of a boiler have kW, all others W
            same = {c: v * 1000 if key in ('P_ngen', 'P_int') and c in ('boiler-performance', 'combustion-boiler') else v for c, v in values.items()}
            # a machine or an emitter has other facts for heating than for cooling
            for service in ([c for c in same if 'cooling' in c], [c for c in same if 'cooling' not in c]):
                if any(same[c] != same[service[0]] for c in service):
                    yield f'{thing}: {key} is { {c: values[c] for c in service} }'

    def get(component, key):
        return next((values[component] for (_, name), values in known.items() if name == key and component in values), None)
    fuel, kind = get('boiler-performance', 'type_combustible'), get('combustion-boiler', 'type_chaudiere')
    if fuel is not None:
        if (fuel in WOOD) != (kind == 'wood'):
            yield f'the boiler burns {fuel}, and its type is {kind}'
        for component in ('energy-use-of-a-zone-or-building', 'cep-of-a-building', 'yearly-energy-of-a-generation'):
            burnt = set(get(component, 'energie') or []) - {'elec'}
            if burnt - {ENERGY[fuel]}:
                yield f'the boiler burns {fuel}, and {component} counts {sorted(burnt)}'
        if set(get('wood-by-heater-and-fuel', 'Type_Combustible_Bois') or []) - {WOOD.get(fuel)}:
            yield f'the boiler burns {fuel}, and wood-by-heater-and-fuel counts another wood'
        power, most = get('combustion-boiler', 'P_ngen'), get('exchanger-of-a-tank-heater', 'P_max')
        if most is not None and most != 1000 * power:
            yield f'the exchanger limits the heat to {most} W, and the boiler has {power} kW'
    zone = get('heating-from-a-solar-tank', 'z_ech_ch')
    if zone is not None:
        coil = [row['values']['z_ap'] for row in data['data'] if row['component'] == 'tank-zones' and row['at'].endswith('/coil') and 'z_ap' in row['values']]
        if coil != [zone]:
            yield f'the coil stands in zone {zone} and takes its heat from {coil}'
        order, place = get('heat-of-several-heaters', 'id_priorite'), get('demand-on-one-of-several-heaters', 'id_priorite')
        if get('heating-from-a-solar-tank', 'appoint_ch') == 'connected' and (order, place) != ([1, 2], 2):
            yield f'the tank comes first and its boiler second, and not {order} and {place}'
        warm, places = get('tank-thermostat-of-a-backup', 'z_ap'), (get('combustion-boiler', 'id_pos_gen'), get('tank-totals', 'Id_pos_gen'))
        zones = {row['at']: row['values']['z_ap'] for row in data['data'] if row['component'] == 'tank-zones' and 'z_ap' in row['values'] and not row['at'].endswith('/coil')}
        if any(z != warm for z in zones.values()):
            yield f'the backup warms from zone {warm}, and tank-zones has {zones}'
        if places[0] is not None and places[0] != places[1]:
            yield f'the boiler and its tank stand in different places: {places}'
        if fuel is not None and get('tank-totals', 'id_engen') != 'other':
            yield f'the heater burns {fuel}, and tank-totals counts {get("tank-totals", "id_engen")}'
    for row in data['data']:
        runs = row['at'].partition('/')[2].split('|')
        if row['component'] == 'tank-draw' and 'passage' in row['values'] and any((run == 'draw-1') != (row['values']['passage'] == 'first') for run in runs if run.startswith('draw-')):
            yield f'{row["at"]}: only draw-1 is the first'


def heat_faults(rows):
    """What is wrong with the heat of the tanks in one hour. `rows` has the calculations in their order."""
    tanks = defaultdict(list)
    for row in rows:
        component, _, place = row['step'].partition('@')
        if component == 'tank-zones':
            tanks[place.partition('/')[0]].append(row)
    for tank, runs in tanks.items():
        lost = 0
        for before, row in zip([None, *runs], runs):
            given, result = row['inputs'], row['results']
            if before and any(abs(given[f'theta_b{z}_before'] - before['results'][f'theta_b{z}']) > 1e-9 for z in ZONES):
                yield f'{row["step"]} does not start from what {before["step"]} left'
            losses = sum(given[f'phi_pertes_{z}'] for z in ZONES)
            lost += losses
            if given['V_p'] == 0:
                stored = sum(result[f'theta_b{z}'] - given[f'theta_b{z}_before'] for z in ZONES) * one(given['V_z']) * WATER
                added = sum(given[f'Q_inj_{z}'] for z in ZONES) + given['Q_inj_ap'] - losses
                if abs(stored - added) > 1e-3:
                    yield f'{row["step"]}: {added} Wh come in, and the tank holds {stored} Wh more'
        last = {row['step']: row for row in rows}       # a calculation that stands twice counts the second time
        boiler, order, totals = (next((row for step, row in last.items() if step.startswith(name)), None) for name in ('combustion-boiler@', 'heat-of-several-heaters@generation/heating', f'tank-totals@{tank}'))
        if boiler and order and totals and one(order['results']['hors_compte'][-1:]) == 1:
            most = boiler['results']['phi_vc'] - boiler['results']['phi_vc_ch']
            if totals['inputs']['phi_vc_base'] > most + 1e-6:
                yield f'the boiler does not count for the rooms in this hour, and still warms them with {totals["inputs"]["phi_vc_base"]} Wh, not {most}'
        for row in rows:
            if row['step'] == f'tank-losses@{tank}' and abs(row['results']['phi_pertes'] - lost) > 1e-6:
                yield f'{tank} loses {row["results"]["phi_pertes"]} Wh, and {lost} Wh are taken from its water'


class HeatAndFacts(unittest.TestCase):
    def test_the_heat_in_a_tank_comes_from_somewhere(self):
        for name in NAMES:
            for part, found in results(name).items():
                for kind, hour in found['hours'].items():
                    with self.subTest(name, calculation=part, hour=kind):
                        self.assertEqual(list(heat_faults(hour['expected'])), [])

    def test_a_fact_is_the_same_in_every_place(self):
        for name in NAMES:
            for part, data in calculations(read(name)).items():
                with self.subTest(name, calculation=part):
                    self.assertEqual(list(disagreements(data)), [])

    def test_a_wrong_fact_is_noticed(self):
        for component, key, value in (('tank-losses', 'V_tot', 500), ('tank-draw', 'theta_c_base', 60), ('exchanger-of-a-tank-heater', 'P_max', 15), ('combustion-boiler', 'type_chaudiere', 'classic'),
                                      ('cep-of-a-building', 'energie', ['elec', 'gaz']), ('heating-from-a-solar-tank', 'z_ech_ch', 3), ('heat-of-several-heaters', 'id_priorite', [2, 1]),
                                      ('tank-thermostat-of-a-backup', 'z_ap', 2), ('combustion-boiler', 'id_pos_gen', 0), ('tank-totals', 'id_engen', 'electricity'), ('tank-draw', 'passage', 'first')):
            data = calculations(read('pellet-boiler-and-sun-with-one-tank'))['Th-C']
            for row in data['data']:
                if row['component'] == component and key in row['values']:
                    row['values'][key] = value
            with self.subTest(component, key=key):
                self.assertNotEqual(list(disagreements(data)), [])

    def test_heat_from_nowhere_is_noticed(self):
        rows = results('pellet-boiler-and-sun-with-one-tank')['Th-C']['hours']['sun-for-the-rooms']['expected']
        for run, key in (('coil', 'Q_inj_ap'), ('base', 'phi_pertes_1'), ('base', 'theta_b1_before')):
            changed = [{**row, 'inputs': {**row['inputs'], key: 0}} if row['step'] == f'tank-zones@tank/{run}' else row for row in rows]
            with self.subTest(run, key=key):
                self.assertNotEqual(list(heat_faults(changed)), [])
        rows = results('pellet-boiler-and-sun-with-one-tank')['Th-C']['hours']['restart']['expected']
        changed = [{**row, 'inputs': {**row['inputs'], 'phi_vc_base': 8}} if row['step'] == 'tank-totals@tank' else row for row in rows]
        self.assertNotEqual(list(heat_faults(changed)), [])


if __name__ == '__main__':
    unittest.main()
