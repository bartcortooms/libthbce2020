import copy
import json
import unittest

import join
from join import FOLDER, Joined, NoValue, Rule, far, one_hour, read, sources

NAMES = sorted(p.stem for p in FOLDER.glob('*.yaml'))


class Buildings(unittest.TestCase):
    def test_every_input_has_a_value_and_every_value_an_input(self):
        for name in NAMES:
            with self.subTest(name):
                self.assertEqual(sources(name)[1], [])

    def test_the_three_hours(self):
        for name in NAMES:
            home, right = Joined(read(name)), json.loads((FOLDER / f'{name}.json').read_text(encoding='utf8'))
            for kind, hour in right['hours'].items():
                with self.subTest(name, hour=kind):
                    self.assertEqual(list(far(one_hour(home, hour['h'], hour['start'], hour['standing']), hour['expected'], kind)), [])

    def test_the_heat_of_the_year_balances(self):
        for name in NAMES:
            count = json.loads((FOLDER / f'{name}.json').read_text(encoding='utf8'))['checks']
            total = lambda *words: sum(v for k, v in count.items() if any(k.startswith(w) for w in words))
            into = total('heat of the', 'heat from the sun')
            out = total('hot water given', 'losses of the tank') + (total('heating given') if name.startswith('boiler') else 0)
            with self.subTest(name):
                self.assertLess(abs(into - out), 5)         # kWh. What the tank holds more at the end
                self.assertAlmostEqual(total('heating asked'), total('heating given'), places=3)
                self.assertEqual(count.get('gas of the boiler, kWh'), count.get('gas of the home, kWh'))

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
        self.assertIn('comes later', faults(lambda d: d['order']['hour'].remove('tank-losses@tank')))


class Rules(unittest.TestCase):
    class Get:
        year = hours_of = None

        def __call__(self, label):
            return [1]

    def test_a_list_is_not_compared_with_a_number(self):
        self.assertEqual(Rule('[a@b.c][0] == 1')(self.Get()), True)
        for text in ('[a@b.c] == 1', '0 if [a@b.c] != 1 else 2'):
            with self.assertRaises(NoValue):
                Rule(text)(self.Get())


if __name__ == '__main__':
    unittest.main()
