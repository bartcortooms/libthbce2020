import copy
import unittest

import join
from join import FOLDER, Joined, NoValue, Rule, calculations, far, one_hour, read, results, sources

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
            out = total('hot water given', 'losses of the tank') + (total('heating given') if name.startswith('boiler') else 0)
            with self.subTest(name):
                self.assertLess(abs(into - out), 5)         # kWh. What the tank holds more at the end
                self.assertAlmostEqual(total('heating asked'), total('heating given'), places=3)
                self.assertEqual(count.get('gas of the boiler, kWh'), count.get('gas of the home, kWh'))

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
        self.assertIn('no source', faults(lambda d: d['data'][0].update(source='')))
        self.assertIn('no value', faults(lambda d: d['data'].remove(next(r for r in d['data'] if r['component'] == 'tank-losses'))))
        self.assertIn('none of its words', faults(lambda d: next(r for r in d['data'] if r['component'] == 'tank-losses')['values'].update(Statut_UA='good')))
        self.assertIn('comes later', faults(lambda d: d['order']['hour'].remove('tank-losses@tank')))


class Rules(unittest.TestCase):
    class Get:
        year = hours_of = of = None

        def __call__(self, label):
            return [1]

    def test_a_list_is_not_compared_with_a_number(self):
        self.assertEqual(Rule('[a@b.c][0] == 1')(self.Get()), True)
        for text in ('[a@b.c] == 1', '0 if [a@b.c] != 1 else 2'):
            with self.assertRaises(NoValue):
                Rule(text)(self.Get())


if __name__ == '__main__':
    unittest.main()
