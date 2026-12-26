"""Two checks of the buildings with data that need no second program: heat in a tank comes from somewhere and goes somewhere, and a fact that is written in several places is the same in each."""
import re
import unittest
from collections import defaultdict

from join import FOLDER, calculations, Joined, read, results, sources
from order import component

NAMES = sorted(p.stem for p in FOLDER.glob('*.yaml'))
SUNSPACE = 'house-with-a-sunspace-and-automatic-shutters'
WATER = 1.163       # Wh for each litre and kelvin (p. 1091)
ZONES = '1234'
# The same name with another meaning or other words in each component, or for each run or heater
OTHER_MEANING = {'service', 'id_type', 'Statut_dtheta', 'z_ap', 'poste', 'energie', 'id_fonction', 'id_fougen', 'convection', 'class_em', 'theta_min_am', 'theta_max_av'}
WOOD = {'logs': 'buche', 'pellets': 'granules', 'chips': 'plaquettes'}
ENERGY = {'natural-gas': 'gaz', 'lpg': 'gaz', 'oil': 'fioul', **dict.fromkeys(WOOD, 'bois')}


def one(value):
    return value[0] if isinstance(value, list) and len(value) == 1 else value


def listed(value):
    return value if isinstance(value, list) else [value]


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
    hottest = {get('solar-loop', 'theta_max'), get('tank-zones', 'theta_max')} - {None}
    if len(hottest) > 1:        # the meaning of theta_max of solar-loop: the same value as in tank-zones
        yield f'the solar loop and its tank have different highest temperatures: {sorted(hottest)}'
    steps = [step.partition('@')[0] for part in data['order'].values() for step in (part if isinstance(part, list) else [])]
    stoves = get('wood-by-heater-and-fuel', 'Is_Generateur_Poele')
    if stoves is not None and ('yes' in listed(stoves)) != ('wood-stove' in steps):
        yield f'wood-by-heater-and-fuel says {stoves} to the question whether it is a stove, and wood-stove {"runs" if "wood-stove" in steps else "does not run"}'
    for row in data['data']:
        runs = row['at'].partition('/')[2].split('|')
        if row['component'] == 'tank-draw' and 'passage' in row['values'] and any((run == 'draw-1') != (row['values']['passage'] == 'first') for run in runs if run.startswith('draw-')):
            yield f'{row["at"]}: only draw-1 is the first'


# The use of an amount, as the name of the result says it: Q_cef_ch_bois, W_elec_cons_ch, or the line of the table of the page in Q_cef_1_50
USES = {'1': 'ch', '2': 'fr', '3': 'ecs', 'depl': 'deplacement', 'heating': 'ch', 'hot-water': 'ecs'}
USE = re.compile(r'_(?:cef|cef_gen|elec_cons)_(ch|fr|ecs|ecl|auxvent|auxdist|depl|mobilier|[123])(?:_|$)')


def uses(rule, lines):
    """The use of each amount that a rule lists, or None where the name does not say it."""
    found = []
    for step, run, name in re.findall(r"([a-z-]+)(?:@[a-z-]+)?(?:/([a-z-]+))?\.([A-Za-z]\w*)[\]'|]", rule):
        if name == 'W_elec_IMP':        # what the building buys, use by use, in the order of W_elec_cons
            found += uses(next(rule for where, rule in lines.items() if where.startswith('own-electricity-of-a-building') and where.endswith('.W_elec_cons')), lines)
        else:
            use = USE.search(name)
            found.append(USES.get(use[1], use[1]) if use else USES.get(run))
    return found


def exchanged_uses(lines):
    """Lists of amounts whose words of `poste` stand in another order than the amounts. `lines` has the source of each input."""
    for amounts in ('Q_imp', 'Q_cef_gen_gr', 'Q_cef', 'Q'):
        for where, rule in lines.items():
            place, _, name = where.rpartition('.')
            if name == amounts and f'{place}.poste' in lines and rule.startswith('rule: '):
                words, named = re.findall(r"'([a-z]+)'", lines[f'{place}.poste']), uses(rule, lines)
                if named:       # a source may have an amount for each group, which then stand side by side
                    named = [use for use in named for _ in range(max(1, len(words) // len(named)))]
                if len(words) != len(named) or any(use not in (None, word) for use, word in zip(named, words)):
                    yield f'{where} has amounts for {named}, and poste says {words}'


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


def space_faults(rows):
    """What is wrong with the heat of each glazed buffer space in one hour. The house and the space must agree on what lies between them, and the temperature must follow from the flows, here added up in small steps."""
    last = {row['step']: row for row in rows}       # a calculation that stands twice counts the second time
    for step, row in last.items():
        if not step.startswith('glazed-buffer-space@'):
            continue
        given, found, place = row['inputs'], row['results'], step.partition('@')[2]
        side = last[f'buffer-space-heated-side@{place}']['inputs']
        walls, bridges = (next(row['results'] for step, row in last.items() if step.startswith(name)) for name in ('opaque-walls@', 'thermal-bridges@'))
        for what, with_space, without, behind in (('walls', walls['H_Th_k'], walls['H_Th_set_k'], side['H_Th_set_op']), ('bridges', bridges['H_Th_l'], bridges['H_Th_set_l'], side['H_Th_set_pt'])):
            less, wanted = sum(without) - sum(with_space), (1 - found['b_therm']) * sum(listed(behind))
            if abs(less - wanted) > 1e-9:
                yield f'{step}: the {what} of the house lose {less} W/K less, and what lies at the space should lose {wanted} W/K less'
        blind, light = given['Rprot_et'], [a + b + c for a, b, c in zip(given['Drp_ev'], given['Dfp_ev'], given['Rrp_ev'])]
        sun = 0.8 * sum(area * (blind * closed + (1 - blind) * open_) * i for area, closed, open_, i in zip(given['A_ue'], given['S_we_ap'], given['S_we_sp'], light))       # Eqs. 118 and 119, p. 126
        outward = sum(a * u for a, u in zip(given['A_ue'], given['U_ue'])) + given['U_et_pb'] * given['A_et'] + 0.34 * found['Q_v_et_ent']
        theta, parts = given['theta_et_previous'], 2000
        for _ in range(parts):          # each step with the mean of its start and its end
            change = lambda t: (sun + outward * (given['theta_ext'] - t) + given['H_et_th_int_eq'] * (given['theta_i_eq'] - t)) / (200 / 3.6 * given['A_et']) / parts
            theta += change(theta + change(theta) / 2)
        if abs(theta - found['theta_et']) > 1e-5:
            yield f'{step}: the flows give {theta} °C, and the result is {found["theta_et"]} °C'


def table_faults(data):
    """Where the rows or columns of heat-pump-at-full-load are not those of the table that its values come from. The heat still balances then, but the temperatures belong to other values."""
    home, full = Joined(data), component('heat-pump-at-full-load')
    inputs = full['inputs']
    for name, tag in dict.fromkeys(home.steps('hour')):
        if name != 'heat-pump-at-full-load':
            continue
        for source, there, _ in home.links(name, tag, 'COP_util_1', inputs['COP_util_1']):
            table = component(source)
            rows = home.value(source, there, 'theta_aval', table['inputs'].get('theta_aval', {}))[1]
            kind = next((home.value(source, there, key, table['inputs'][key])[1] for key in ('Sys_Thermo', 'Sys_Thermo_Fr') if key in table['inputs']), None)
            found = home.value(name, tag, 'Val_theta_aval', inputs['Val_theta_aval'])[1]
            if rows and found and [*map(float, rows)] != [*map(float, found)]:
                yield f'{name}@{tag} has the rows {found}, and {source}@{there} {rows}'
            tables = table.get('tables', {})
            if 'T_amont' not in tables:
                continue
            wanted = tables['T_amont']['values']
            if tables['T_amont']['by'] == ['column']:
                wanted = {kind: wanted}
            count = next((tables[n]['values'] for n in ('N_amont', 'nb_amont') if n in tables), {})
            printed = {k: [float(v) for v in columns.values()][:int(count.get(k, 9))] for k, columns in wanted.items() if kind in (None, k)}      # every kind if a link gives the kind
            columns = [home.value(name, tag, key, inputs[key])[1] for key in (f'Val_theta_amont_{n}' for n in range(1, 7))]
            if None not in columns and not any([*map(float, columns)][:len(right)] == right for right in printed.values()):
                yield f'{name}@{tag} has the columns {columns}, and {source}@{there} {printed}'


class HeatAndFacts(unittest.TestCase):
    def test_the_heat_in_a_tank_comes_from_somewhere(self):
        for name in NAMES:
            for part, found in results(name).items():
                for kind, hour in found['hours'].items():
                    with self.subTest(name, calculation=part, hour=kind):
                        self.assertEqual(list(heat_faults(hour['expected'])), [])

    def test_the_heat_of_a_sunspace_comes_from_somewhere(self):
        found = results(SUNSPACE)
        for part, one in found.items():
            for kind, hour in one['hours'].items():
                with self.subTest(calculation=part, hour=kind):
                    self.assertEqual(list(space_faults(hour['expected'])), [])
        rows = found['Th-B']['hours']['sunny']['expected']

        def changed(name, part, key, value):         # the last of the calculations with this name
            at = max(n for n, row in enumerate(rows) if row['step'].startswith(name))
            return [{**row, part: {**row[part], key: value(row[part][key])}} if n == at else row for n, row in enumerate(rows)]
        for name, part, key, value in (('opaque-walls@', 'results', 'H_Th_k', lambda v: [*v[:-1], v[-1] + 1]), ('buffer-space-heated-side@', 'inputs', 'H_Th_set_op', lambda v: [listed(v)[0] + 3.5]),
                                       ('thermal-bridges@', 'results', 'H_Th_l', lambda v: [v[0], v[1] + 0.1, *v[2:]]), ('glazed-buffer-space@', 'inputs', 'Drp_ev', lambda v: [*v[1:], v[0]]),
                                       ('glazed-buffer-space@', 'inputs', 'theta_et_previous', lambda v: v + 1)):
            with self.subTest(name, key=key):
                self.assertEqual(len(list(space_faults(changed(name, part, key, value)))), 1)

    def test_a_fact_is_the_same_in_every_place(self):
        for name in NAMES:
            for part, data in calculations(read(name)).items():
                with self.subTest(name, calculation=part):
                    self.assertEqual(list(disagreements(data)), [])

    def test_each_amount_of_energy_has_the_word_of_its_use(self):
        for name in NAMES:
            lines = [line.split(' <- ', 1) for line in sources(name)[0]]
            for part in {where.partition(' ')[0] if ' ' in where else '' for where, _ in lines}:
                here = {where.removeprefix(f'{part} '): rule for where, rule in lines if where.startswith(part)}
                with self.subTest(name, calculation=part):
                    self.assertEqual(list(exchanged_uses(here)), [])

    def test_an_exchanged_use_is_noticed(self):
        lines = dict(line.removeprefix('Th-C ').split(' <- ', 1) for line in sources('pellet-boiler-and-sun-with-one-tank')[0] if line.startswith('Th-C '))
        for component in ('cep-of-a-building@building', 'wood-by-heater-and-fuel@building', 'energy-use-of-a-zone-or-building@building', 'yearly-energy-of-a-generation@boiler/heater'):
            right = lines[f'{component}.poste']
            wrong = right.replace("'ecs'", "'x'").replace("'ch'", "'ecs'").replace("'x'", "'ch'")
            with self.subTest(component):
                self.assertNotEqual(right, wrong)
                self.assertNotEqual(list(exchanged_uses({**lines, f'{component}.poste': wrong})), [])

    def test_the_table_of_a_machine_has_the_same_rows_and_columns_in_both_places(self):
        for name in NAMES:
            for part, data in calculations(read(name)).items():
                with self.subTest(name, calculation=part):
                    self.assertEqual(list(table_faults(data)), [])

    def test_rows_in_another_order_are_noticed(self):
        for name, key in (('reversible-heat-pump-with-a-tank', 'Val_theta_aval'), ('home-with-split-units-and-a-water-heater-on-stale-air', 'Val_theta_aval'), ('home-with-split-units-and-a-water-heater-on-stale-air', 'Val_theta_amont_2')):
            data = [*calculations(read(name)).values()][-1]
            for row in data['data']:
                if row['component'] == 'heat-pump-at-full-load' and key in row['values']:
                    right = row['values'][key]
                    row['values'][key] = sorted(right, reverse=True) if isinstance(right, list) else right + 1
                    with self.subTest(name, at=row['at'], key=key):
                        self.assertEqual(len(list(table_faults(data))), 1)
                    row['values'][key] = right

    def test_a_wrong_fact_is_noticed(self):
        for component, key, value in (('tank-losses', 'V_tot', 500), ('tank-draw', 'theta_c_base', 60), ('exchanger-of-a-tank-heater', 'P_max', 15), ('combustion-boiler', 'type_chaudiere', 'classic'),
                                      ('cep-of-a-building', 'energie', ['elec', 'gaz']), ('heating-from-a-solar-tank', 'z_ech_ch', 3), ('heat-of-several-heaters', 'id_priorite', [2, 1]),
                                      ('tank-thermostat-of-a-backup', 'z_ap', 2), ('combustion-boiler', 'id_pos_gen', 0), ('tank-totals', 'id_engen', 'electricity'), ('tank-draw', 'passage', 'first'), ('solar-loop', 'theta_max', 60), ('tank-zones', 'theta_max', 60),
                                      ('wood-by-heater-and-fuel', 'Is_Generateur_Poele', ['yes', 'yes'])):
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
