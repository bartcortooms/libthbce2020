import copy
import unittest

import yaml

import join
from join import FOLDER, ROOT, Joined, NoValue, Rule, calculations, far, flat, listed, one_hour, read, results, sources

NAMES = sorted(p.stem for p in FOLDER.glob('*.yaml'))


class Buildings(unittest.TestCase):
    def test_every_input_has_a_value_and_every_value_an_input(self):
        for name in NAMES:
            with self.subTest(name):
                self.assertEqual(sources(name)[1], [])

    def test_the_three_hours(self):
        for name in NAMES:
            for part, data in calculations(read(name)).items():
                home = Joined(data)
                for kind, hour in results(name)[part]['hours'].items():
                    with self.subTest(name, calculation=part, hour=kind):
                        self.assertEqual(list(far(one_hour(home, hour['h'], hour['start'], hour['standing']), hour['expected'], kind)), [])

    def test_the_heat_of_the_year_balances(self):
        for name in NAMES:
            found = results(name)
            count = (found.get('') or found['Th-C'])['checks']
            total = lambda *words: sum(v for k, v in count.items() if any(k.startswith(w) for w in words) and 'appliances' not in k)
            into = total('heat of the', 'heat from the sun')
            out = total('hot water given', 'losses of the tank', 'heating given by the tank', 'heating given by the coil')
            with self.subTest(name):
                self.assertLess(abs(into - out), 8)         # kWh. What the tank holds more at the end
                self.assertAlmostEqual(total('heating asked'), total('heating given', 'heat still owed at the end'), places=3)
                self.assertEqual(count.get('gas of the boiler, kWh'), count.get('gas of the home, kWh'))

    def test_the_power_found_gives_the_temperatures_promised(self):
        '''heating-and-cooling-need predicts what group-heat-balance then finds. A trial power for another floor area breaks this, and nothing else shows it.'''
        first, compared = lambda x: x[0] if isinstance(x, list) else x, 0
        for name in NAMES:
            for part, one in results(name).items():
                for kind, hour in one['hours'].items():
                    found = {row['step']: row['results'] for row in hour['expected']}
                    for step, need in found.items():
                        balance = found.get(step.replace('heating-and-cooling-need', 'group-heat-balance') + '/real-power')
                        if step.startswith('heating-and-cooling-need@') and balance:
                            for n, key in enumerate(f'theta_{x}_{when}' for when in ('mean', 'end') for x in ('i', 's', 'mq', 'rm')):
                                with self.subTest(name, calculation=part, hour=kind, value=key):
                                    self.assertAlmostEqual(first(balance[key]), need['theta'][n + n // 4], places=6)
                            compared += 1
        self.assertGreater(compared, 10)

    def test_an_office(self):
        found = results('office-with-electric-radiators')
        year = lambda part, step, key: found[part]['year'][step][key]
        area = year('Th-C', 'cep-of-a-building@building', 'SREF')
        light, checks = 'electricity of the light, kWh', found['Th-C']['checks']
        self.assertAlmostEqual(year('Th-B', 'bbio-of-a-zone-or-building@group', 'B_Ecl') * area, found['Th-B']['checks'][light], places=3)
        self.assertAlmostEqual(year('Th-C', 'cep-of-a-building@building', 'O_Cef_imp_ecl_annuel') * area, checks[light], places=3)
        self.assertAlmostEqual(checks['electricity of the appliances, kWh'], checks['heat of the appliances, kWh'], places=3)
        self.assertGreater(year('Th-C', 'cep-of-a-building@building', 'O_Cef_imp_fr_annuel'), 0)       # its DH, of Th-D, is above 350
        first = lambda x: x[0] if isinstance(x, list) else x
        for part in ('Th-D', 'Th-C'):
            for kind, hour in found[part]['hours'].items():             # the air of the zone
                result = {row['step'].partition('@')[0]: row['results'] for row in hour['expected']}
                leaks = sum(first(result['zone-air-balance'][k]) for k in ('q_m_def', 'q_m_EA', 'q_m_hall'))
                unit = first(result['supply-ducts-of-an-air-unit']['q_m_spec_souffle']) + first(result['flows-of-a-balanced-ventilation-unit']['q_m_spec_repris'])
                with self.subTest(part, hour=kind):
                    self.assertAlmostEqual(leaks + unit, 0, places=9)

    @unittest.skipUnless('block-of-flats-with-a-shared-boiler' in NAMES, 'the building is not here')
    def test_a_block_of_flats(self):
        name = 'block-of-flats-with-a-shared-boiler'
        found, groups = results(name), ('crossing-flats', 'one-sided-flats')
        for part in ('Th-D', 'Th-C'):
            for kind, hour in found[part]['hours'].items():
                result = {row['step']: row['results'] for row in hour['expected']}
                zone = result['zone-air-balance@building']
                with self.subTest(part, hour=kind):
                    drawn = [result[f'extract-ventilation-of-a-dwelling@{g}']['q_m_spec_repris'] for g in groups]
                    for n in (0, 1):         # leaks, inlets, outlets and the hall, where a positive number comes from the hall
                        self.assertAlmostEqual(zone['q_m_def'][n] + zone['q_m_EA'][n] + drawn[n] + zone['q_m_hall'][n], 0, places=9)
                    self.assertAlmostEqual(sum(zone['q_m_hall']), 0, places=9)
        for row in found['Th-C']['hours']['both-services']['expected']:         # what a boiler room shares out comes back
            if row['step'].startswith('energy-of-a-generation-by-group'):
                self.assertEqual(len(row['results']['Q_cef_gen_gr']), 2)

    @unittest.skipUnless('block-of-flats-with-a-shared-boiler' in NAMES, 'the building is not here')
    def test_what_belongs_to_one_group(self):
        data = calculations(read('block-of-flats-with-a-shared-boiler'))['Th-C']
        self.assertEqual(sources('block-of-flats-with-a-shared-boiler')[1], [])
        home = Joined(data)
        self.assertEqual(home.named, {'crossing-flats': 'g0', 'one-sided-flats': 'g1'})
        steps = home.of_hour(12, ['g1'])
        self.assertLess(steps.index(('group-heat-balance', 'g1/real-power')), steps.index(('group-heat-balance', 'g0/real-power')))       # the group that gives air to the hall comes first

    def test_a_source_that_is_said_to_be_zero_is_zero(self):
        def wrong(name, rows):
            """(number of results compared, those that are not 0) for the `zero` of the rows of a building."""
            count, bad = 0, []
            for part, one in results(name).items():
                for kind, hour in one['hours'].items() if part != 'Th-B' else ():
                    found = {f'{row["step"]}.{key}': value for row in hour['expected'] for key, value in row['results'].items()}
                    for label in (label for row in rows for label in listed(row.get('zero')) if label in found):
                        count += 1
                        bad += [f'{part} {kind} {label}'] if any(abs(x) > 1e-9 for x in flat([found[label]])) else []
            return count, bad
        compared = 0
        for name in NAMES:
            rows = yaml.safe_load((ROOT / 'buildings' / f'{name}.yaml').read_text(encoding='utf8')).get('expected') or []
            count, bad = wrong(name, rows)
            compared += count
            with self.subTest(name):
                self.assertEqual(bad, [])
        self.assertGreater(compared, 5)
        name = 'home-with-split-units-and-a-water-heater-on-stale-air'
        if name not in NAMES:
            return
        cold = {'zero': ['energy-use-of-a-zone-or-building@building.W_elec_cons_fr']}       # copied from a home without cooling
        self.assertEqual(wrong(name, [cold])[1], ['Th-C summer energy-use-of-a-zone-or-building@building.W_elec_cons_fr'])

    def test_a_house_with_more_than_ten_bridges(self):
        data, kept = calculations(read('office-with-electric-radiators'))['Th-C'], join.read_json

        def longer(path):
            found = copy.deepcopy(kept(path))
            if path == f'buildings/{data["house"]}':
                found['bridges'] *= 3
            return found
        join.read_json = longer
        try:
            links = Joined(data).links('thermal-bridges', '', 'Drp_l', join.component('thermal-bridges')['inputs']['Drp_l'])
        finally:
            join.read_json = kept
        self.assertEqual([tag for _, tag, _ in links], [f'l{n}' for n in range(12)])

    def test_an_office_with_two_ventilation_units(self):
        found = results('office-heated-and-cooled-by-its-air-units')
        groups, total = ('east', 'west', 'meeting-rooms'), lambda x: sum(x) if isinstance(x, list) else x
        checks = found['Th-C']['checks']
        self.assertAlmostEqual(checks['gas of the boiler, kWh'], total(found['Th-C']['year']['cep-of-a-building@building']['O_Cef_gaz_annuel']) * 360, places=3)
        for part in ('Th-D', 'Th-C'):
            for kind, hour in found[part]['hours'].items():
                rows = {row['step']: row for row in hour['expected']}
                out = lambda step: rows[step]['results']
                air = out('zone-air-balance@building')
                blown = [*out('supply-ducts-of-an-air-unit@sides-unit/neutral')['q_m_spec_souffle'], *out('supply-ducts-of-an-air-unit@meeting-unit/neutral')['q_m_spec_souffle']]
                drawn = [*out('supply-ducts-of-an-air-unit@sides-unit/neutral')['q_m_spec_repris'], *out('flows-of-an-air-handling-unit@meeting-unit/neutral')['q_m_spec_repris']]
                with self.subTest(part, hour=kind):
                    self.assertAlmostEqual(sum(air['q_m_hall']), 0, places=9)
                    for n, group in enumerate(groups):              # the air of each group, with that of the hall
                        self.assertAlmostEqual(air['q_m_def'][n] + air['q_m_EA'][n] + air['q_m_hall'][n] + blown[n] + drawn[n], 0, places=9)
                    for unit, side in (('sides', groups[:2]), ('meeting', groups[2:])):         # the heat from the rooms to the pipes, each network with its own unit
                        for run, pipes, need, coil in (('heating', 'warm', 'Q_sys_ch', 'Q_chaud_rec'), ('cooling', 'cold', 'Q_sys_fr', 'Q_froid_rec'))[:2 if part == 'Th-C' else 1]:
                            if rows[f'active-coils-of-an-air-handling-unit@{unit}-unit/{run}'].get('inputs'):       # empty in an hour without that need
                                self.assertAlmostEqual(out(f'active-supply-air-of-an-air-handling-unit@{unit}-unit/{run}')['Q_besoin'], sum(out(f'heating-and-cooling-need@{g}')[need] for g in side), places=6)
                            asked = out(f'pipes-to-an-air-handling-unit@{pipes}-pipes-{unit}')['Q_sys']
                            lost = out(f'losses-of-the-pipes-to-an-air-handling-unit@{pipes}-pipes-{unit}')
                            self.assertAlmostEqual(out(f'active-coils-of-an-air-handling-unit@{unit}-unit/{run}')[coil], asked, places=6)
                            self.assertAlmostEqual(lost['Q_sys'], asked + lost['phi_pertes_vc'] + lost['phi_pertes_hvc'], places=6)
                            self.assertEqual(rows[f'temperatures-of-the-{run}-pipes@{pipes}-pipes-{unit}']['inputs'][need + '_em'], [asked])

    def test_what_is_wrong_is_noticed(self):
        data = read('boiler-with-one-tank-for-both-services')

        def faults(change):
            other = copy.deepcopy(data)
            change(other)
            kept, join.read = join.read, lambda name: other
            try:
                return ' '.join(sources('x')[1])
            finally:
                join.read = kept
        self.assertIn('is used by nothing', faults(lambda d: d['data'].append({'at': 'building', 'component': 'tank-losses', 'source': 'x', 'values': {'V_tot': 1}})))
        self.assertIn('no such input', faults(lambda d: d['given'].append({'input': 'tank-losses@tank.V_tott', 'is': 1})))
        self.assertIn('no source', faults(lambda d: d['data'][0].update(source='')))
        self.assertIn('no value', faults(lambda d: d['data'].remove(next(r for r in d['data'] if r['component'] == 'tank-losses'))))
        self.assertIn('none of its words', faults(lambda d: next(r for r in d['data'] if r['component'] == 'tank-losses')['values'].update(Statut_UA='good')))
        self.assertIn('comes later', faults(lambda d: d['order']['hour'].remove('tank-losses@tank')))


class Rules(unittest.TestCase):
    class Get:
        year = hours_of = of = own = years_ahead = None

        def __call__(self, label):
            return [1]

    def test_a_list_is_not_compared_with_a_number(self):
        self.assertEqual(Rule('[a@b.c][0] == 1')(self.Get()), True)
        for text in ('[a@b.c] == 1', '0 if [a@b.c] != 1 else 2'):
            with self.assertRaises(NoValue):
                Rule(text)(self.Get())


if __name__ == '__main__':
    unittest.main()
