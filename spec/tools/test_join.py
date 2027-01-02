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

    def faults_of(self, data, change):
        """What --sources says of a building after a change in its data."""
        other = copy.deepcopy(data)
        change(other)
        kept, join.read = join.read, lambda name: other
        try:
            return ' '.join(sources('x')[1])
        finally:
            join.read = kept

    def test_a_rule_of_the_known_home_does_not_hide_a_source(self):
        """An office whose unit blows air in, with the rule of a home that only draws air out: that air never reaches the rooms, and every balance of heat still closes."""
        data = read('office-with-electric-radiators')

        def trap(d, *keys):
            d['given'] = [row for row in d['given'] if str(row.get('input')) not in [f'air-entering-a-group@group.{key}' for key in keys]]
        air = {'q_m': 'q_m_spec_souffle', 'theta_o': 'T_air_souffle', 'omega_o': 'omega_air_souffle'}
        found = self.faults_of(data, lambda d: trap(d, 'origin', *air))
        for key, output in air.items():
            for part in ('Th-D', 'Th-C'):
                self.assertIn(f'{part} air-entering-a-group@group.{key}: a rule of given.json keeps away supply-ducts-of-an-air-unit.{output}', found)
            self.assertIn(f'air-entering-a-group@group.{key}: a rule of given.json', self.faults_of(data, lambda d: trap(d, key)))
        self.assertNotIn('q_m_hall', found)         # one group has no hall, and join.py adds that flow itself

        def without_the_word(d):         # then no link holds either, and the source is lost all the same
            trap(d, 'origin', *air)
            kept = join.Building
            self.addCleanup(setattr, join, 'Building', kept)
            join.Building = lambda name, building: kept(name, {**building, 'things': {thing: {**one, 'words': [w for w in listed(one.get('words')) if w != 'systems-of-this-group']} for thing, one in building['things'].items()}})
        self.assertIn('keeps away supply-ducts-of-an-air-unit.q_m_spec_souffle', self.faults_of(data, without_the_word))

    def test_a_reason_is_asked_and_must_be_needed(self):
        name = 'reversible-heat-pump-with-a-tank'
        data, at = read(name), 'recovered-losses@group.phi_dec_vc_sto'
        trap = lambda d: d['data'].remove(next(r for r in d['data'] if 'phi_dec_vc_sto' in r['values']))
        row = lambda **more: {'input': at, 'not_from': 'tank-totals.phi_vc_sto', **more}
        fault = f'{at}: house-cep.json: not_there, house, recovered-losses keeps away tank-totals.phi_vc_sto'
        self.assertIn(fault, self.faults_of(data, trap))
        self.assertIn(fault, self.faults_of(data, lambda d: (trap(d), d['given'].append(row()))))
        self.assertNotIn(fault, self.faults_of(data, lambda d: (trap(d), d['given'].append(row(because='x')))))
        self.assertIn('nothing keeps it away', self.faults_of(data, lambda d: d['given'].append(row(because='x'))))

    def test_a_step_of_the_known_home_does_not_hide_a_source(self):
        """The home draws air out with a component of its own. A machine of the building that gives the same input must not be lost beside it."""
        home = Joined(read('reversible-heat-pump-with-a-tank'))
        item = {'from': ['tank-totals.phi_vc_sto', 'extract-ventilation-of-a-dwelling.q_m_spec_repris']}
        home.links = lambda *of: [('extract-ventilation-of-a-dwelling', '', 'q_m_spec_repris')]
        home.building.places.pop('extract-ventilation-of-a-dwelling', None)
        self.assertEqual(home.kept_away('zone-air-balance', '', 'q_m_spec_repris', item), ('a step of order.yaml', ['tank-totals.phi_vc_sto']))

    def test_a_buffer_space_that_reaches_nothing_is_noticed(self):
        """The file of the house says 1 for each factor b. Without a rule that number would stay, and the sunspace would change nothing."""
        name = 'house-with-a-sunspace-and-automatic-shutters'
        data = read(name)
        bbio, energy = ({**data, 'calculations': {part: data['calculations'][part]}} for part in ('Th-B', 'Th-C'))

        def faults(*inputs, data=bbio):         # without the rules for these
            return self.faults_of(data, lambda d: d.update(given=[row for row in d['given'] if not set(listed(row.get('input'))) & set(inputs)]))
        self.assertEqual(faults(), '')
        for one in ('opaque-walls@group.b_therm_k', 'opaque-walls@group.b_solaire_k', 'thermal-bridges@group.b_therm_l', 'window-heat-and-light@w0.b_therm_b', 'window-heat-and-light@w1.b_therm_b', 'shutter-closing@w0.b_ecl_b'):
            found = faults(one)
            self.assertIn(f'{one.replace("@w", "@group/w")}: {name}-house.json: ', found)
            self.assertIn('keeps away glazed-buffer-space.b_', found)
        # of a sum over all walls nothing says which lie at the space
        self.assertIn('buffer-space-heated-side@sunspace.H_Th_set_op: no value', faults('buffer-space-heated-side@sunspace.H_Th_set_op'))
        self.assertIn('hot-water-pipes-of-a-group@group.b_therm: a value in data, and also a link that holds', faults('hot-water-pipes-of-a-group@group.b_therm', data=energy))

    def test_a_building_like_another_one(self):
        first = {'a': [1], 'b': {'c': 1, 'd': 2}, 'e': 3}
        self.assertEqual(join.merged(first, {'a': [2], 'b': {'d': 4, 'f': [5]}, 'g': 6}), {'a': [1, 2], 'b': {'c': 1, 'd': 4, 'f': [5]}, 'e': 3, 'g': 6})
        self.assertEqual(first, {'a': [1], 'b': {'c': 1, 'd': 2}, 'e': 3})

    def test_a_value_of_the_other_building_is_changed(self):
        row = lambda **values: {'at': 'tank', 'component': 'tank-losses', 'values': values}
        found = join.changed({'data': [row(a=1, b=2), row(c=3)], 'changed': [row(a=4, c=None)]})
        self.assertEqual(found, {'data': [row(b=2), row(a=4)]})
        with self.assertRaises(SystemExit):
            join.changed({'data': [row(a=1)], 'changed': [row(z=1)]})

    def test_what_is_wrong_is_noticed(self):
        data = read('boiler-with-one-tank-for-both-services')

        def faults(change):
            return self.faults_of(data, change)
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
