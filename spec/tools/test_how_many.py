import contextlib
import copy
import io
import unittest

import how_many
import yaml
from how_many import check


def value(unit, source=None):
    return {'unit': unit, 'from': source} if source else {'unit': unit}


# Two equal heaters: each gets half of the demand, and what they use together goes to the total
HEATER = {
    'heater': {'inputs': {'R_dim': value('1'), 'Q_req': value('Wh', 'demand'), 'P': value('W'), 'one_hour': value('h')},
               'equations': {'Q_one': {'unit': 'Wh', 'is': 'min(P * one_hour, Q_req / R_dim)'}, 'Q_fou': {'unit': 'Wh', 'is': 'R_dim * Q_one'}},
               'outputs': ['Q_fou'], 'readings': {}},
    'demand': {'inputs': {}, 'equations': {'Q_req': {'unit': 'Wh', 'is': '1'}}, 'outputs': ['Q_req'], 'readings': {}},
    'total': {'inputs': {'Q': value('Wh', 'heater.Q_fou')}, 'equations': {'E': {'unit': 'Wh', 'is': 'Q'}}, 'outputs': ['E'], 'readings': {}},
}


def faults(formula=None, name='Q_fou', outputs=None, one=None):
    parts = copy.deepcopy({key: {'id': key, 'constants': {}, **part} for key, part in HEATER.items()})
    if formula:
        parts['heater']['equations'][name]['is'] = formula
    parts['heater']['outputs'] += outputs or []
    return check(parts, 'machine', {'count': ['R_dim'], 'one': one or {}})[0]


class HowMany(unittest.TestCase):
    def test_a_number_that_comes_in_once(self):
        self.assertEqual([], faults())

    def test_a_number_that_is_forgotten(self):
        self.assertTrue(any('total.Q' in fault for fault in faults('Q_one')))

    def test_a_number_that_comes_in_twice(self):
        self.assertTrue(any('heater.Q_fou' in fault for fault in faults('R_dim * R_dim * Q_one')))

    def test_a_sum_of_one_and_all(self):
        self.assertTrue(any('meets' in fault for fault in faults('R_dim * Q_one + Q_req / R_dim')))

    def test_a_result_for_one_must_be_named(self):
        self.assertTrue(any('does not say so' in fault for fault in faults(outputs=['Q_one'])))
        self.assertEqual([], faults(outputs=['Q_one'], one={'heater': ['Q_one']}))

    def test_a_reading_replaces_the_print(self):
        parts = copy.deepcopy({key: {'id': key, 'constants': {}, **part} for key, part in HEATER.items()})
        parts['heater']['equations']['Q_fou']['is'] = 'Q_one'
        parts['heater']['readings'] = {'several': {'chosen': 'all', 'options': {'all': {'sets': {'Q_fou': 'R_dim * Q_one'}}}}}
        self.assertEqual([], check(parts, 'machine', {'count': ['R_dim'], 'one': {}})[0])


class TheComponents(unittest.TestCase):
    def test_every_number_comes_in_once(self):
        with contextlib.redirect_stdout(io.StringIO()) as said:
            self.assertEqual(0, how_many.main([]), said.getvalue())

    def test_every_name_in_the_list_exists(self):
        for data in yaml.safe_load(how_many.DATA.read_text(encoding='utf8')).values():
            for name, chosen in data['one'].items():
                component = yaml.safe_load((how_many.SPEC / 'components' / f'{name}.yaml').read_text(encoding='utf8'))
                known = {**(component.get('inputs') or {}), **(component.get('state') or {}), **component['equations']}
                self.assertLessEqual(set() if chosen == 'all' else set(chosen), set(known), name)


if __name__ == '__main__':
    unittest.main()
