"""python3 -m unittest discover -s spec/tools"""
import copy
import unittest
from unittest.mock import patch

import checks
import order
import values
from order import Order, Sources


class TestOrder(unittest.TestCase):
    def setUp(self):
        self.order = Order()

    def test_a_word_that_is_missing_in_a_house_is_seen(self):
        for file, word, name in (('house-dh.json', 'emitters-without-pipes', 'demand-of-a-group-on-the-generators.Q_sys_gr'), ('house.json', 'systems-of-this-group', 'zone-air-balance.q_m_spec_repris')):
            def read(one, real=order.read):
                data = real(one)
                if one == file:
                    data['arrangements']['house'].remove(word)
                return data
            with self.subTest(word), patch('order.read', read), patch('values.read', read):
                faults = values.without_value(Order())
                self.assertTrue(any(fault.startswith(name) and 'a word of only_with is not true' in fault for fault in faults), faults)

    def test_a_component_without_runs_has_the_service_of_its_id_fonction(self):
        name = 'demand-of-a-group-on-the-generators'
        for year, tag, source in (('element', '', 'pipes-between-groups'), ('flats', 'g1', 'losses-of-the-shared-heating-pipes'), ('dh', '', 'heating-and-cooling-need')):
            with self.subTest(year):
                sources = Sources(self.order, year)
                self.assertEqual(sources.use(name, tag), 'heating')
                self.assertEqual([link[0] for link in sources.means(name, tag, 'Q_sys_dp', order.component(name)['inputs']['Q_sys_dp'])], [source])
        # two services in one list: neither holds for every element, and given.json brings the values
        self.assertIsNone(Sources(self.order, 'cooled').use(name, ''))
        with patch.object(values.Files, 'find', lambda *_: ('', ['heating', 'cooling'])):
            self.assertIsNone(Sources(self.order, 'element').use(name, ''))

    def test_an_input_that_serves_leaves_without_a_source_is_seen(self):
        """As it was on 24 December 2026: the demand for heat of twelve years had no source, and nothing said so."""
        with patch.object(Sources, 'use', lambda *_: None):
            faults = values.without_value(self.order)
        for key in ('Q_sys_gr', 'Q_sys_ds_req', 'Q_sys_dp'):
            self.assertTrue(any(fault.startswith(f'demand-of-a-group-on-the-generators.{key}: ') and '`serves` keeps it for another run' in fault for fault in faults), faults)

    def test_a_run_that_nothing_calculates_is_seen(self):
        """`run: same` of the radiators beside a stove: they have no run, only the word that they heat the rooms. On 24 December 2026 the check found no source for them and said nothing."""
        demand = order.component('joule-generator')['inputs']['Q_req']
        self.assertEqual(Sources(self.order, 'stove').means('joule-generator', 'radiators', 'Q_req', demand), [('generation-control', 'Q_req', ['radiators/heating'])])
        with patch.object(Sources, 'run_of', lambda self, name, tag, now: now):
            faults = values.without_value(self.order)
        self.assertTrue(any(fault.startswith('joule-generator.Q_req: ') and 'not in the run' in fault and 'stove' in fault for fault in faults), faults)

    def test_the_order_and_the_files_fit(self):
        self.assertEqual(order.check(self.order), [])
        self.assertEqual(order.with_year_py(self.order, 10), [])

    def faults_without(self, step):
        """What the check says of an order in which this step is gone."""
        one = Order()

        def cut(steps):
            kept = [{**s, 'do': cut(s['do'])} if isinstance(s, dict) else s for s in steps if s != step]
            return [s for s in kept if not isinstance(s, dict) or s['do']]
        one.data = {**one.data, 'hour': cut(one.data['hour'])}
        self.assertNotEqual(one.data['hour'], self.order.data['hour'])
        return order.check(one) + values.check(one)

    def test_a_step_that_is_missing_is_noticed(self):
        for step in ('zone-air-balance', 'tank-totals', 'running-season-of-a-group'):
            self.assertTrue(self.faults_without(step), step)

    def test_an_element_that_only_a_later_source_has_is_noticed(self):
        """In the house with a stove: the pipes of the stove from one source, those of the radiators from another."""
        self.assertEqual(order.passed_over(self.order), [])
        means = Sources.means

        def two_kinds(sources, name, tag, key, item, every=False):
            if (sources.year, name, key) != ('stove', 'demand-of-a-group-on-the-generators', 'Q_sys_dp'):
                return means(sources, name, tag, key, item, every)
            return [('losses-of-the-shared-heating-pipes', 'Q_sys_ch', ['stove']), ('pipes-between-groups', 'Q_sys_ch', ['radiators'])][:2 if every else 1]
        with patch.object(Sources, 'means', two_kinds):
            faults = order.passed_over(self.order)
        self.assertEqual(len(faults), 1)
        self.assertIn('leaves out pipes-between-groups.Q_sys_ch for radiators', faults[0])

    def test_an_hour_in_the_wrong_order_is_noticed(self):
        steps = self.order.of_hour('element', 2)
        at = [name for name, _ in steps]
        a, b = at.index('zone-air-balance'), at.index('window-airflow')
        self.assertLess(b, a)
        steps[a], steps[b] = steps[b], steps[a]
        with patch.object(Order, 'of_hour', lambda *_: steps):
            self.assertTrue(any('later' in fault for fault in order.check(self.order)))


class TestValues(unittest.TestCase):
    def setUp(self):
        self.order = Order()

    def place(self, year, name, tag, key):
        return values.Files(self.order, year).find(name, tag, key, order.component(name)['inputs'][key])

    def changed(self, file, change):
        """The faults of the files after a change in one of them."""
        read = values.read
        data = copy.deepcopy(read(file))
        change(data)
        with patch.object(values, 'read', lambda name: copy.deepcopy(data) if name == file else read(name)):
            return values.check(self.order)

    def test_the_windows_of_a_cooled_group(self):
        self.assertEqual([self.place(year, 'window-opening', 'w0', 'cooled')[1] for year in ('element', 'cooled', 'dh-cooled')], ['no', 'yes', 'no'])

    def test_the_data_of_a_building_count_in_its_summer_too(self):
        self.assertEqual([self.place(year, 'reference-area', '', 'Usage_number')[1] for year in ('dh', 'flats', 'dh-flats')], ['1', ['2', '2'], ['2', '2']])

    def test_what_is_nearer_wins(self):
        self.assertIn('not_there', self.place('element', 'heating-and-cooling-need', '', 'id_em_froid')[0])
        self.assertIn('house-cooled.json', self.place('cooled', 'heating-and-cooling-need', '', 'id_em_froid')[0])

    def test_a_value_without_a_rule_is_noticed(self):
        self.assertEqual(self.changed('house-cooled.json', lambda d: None), [])
        # as it stood before 24 December 2026
        self.assertTrue(self.changed('house-cooled.json', lambda d: d['replaced'].update(cooled=d['replaced'].pop('every_window')['cooled'])))
        self.assertTrue(self.changed('house-cooled.json', lambda d: d['replaced'].pop('in')))
        self.assertTrue(self.changed('house.json', lambda d: d['bbio'].update(A_z=100)))
        self.assertTrue(self.changed('house-buffer.json', lambda d: d['replaced'].update(no_such_name=1) if 'replaced' in d else d.update(replaced={'in': ['Th-C'], 'no_such_name': 1})))
        self.assertTrue(self.changed('house-cep.json', lambda d: d['not_there']['house'].setdefault('cooling-lump-sum', {}).update(DH=[0])))


class TestChecks(unittest.TestCase):
    def test_every_check_names_results_that_exist(self):
        data, one = checks.read(), Order()
        for check in data['checks']:
            self.assertIn(check['rule'], checks.RULES)
            for year, value in check['values'].items():
                lists = checks.lists_of(check, year)
                self.assertEqual(len(lists), len(value) if isinstance(value, list) else 1, check['name'])
                for address in (a for of in lists for name in of for a in name.split('|')):
                    calculation, _, output = address.rpartition('.')
                    name, _, tag = calculation.partition('@')
                    self.assertIn(output, order.component(name)['outputs'])
                    if ('generation' in name or 'tank' in name) and year in ('element', 'flats'):
                        self.assertIn(tag, Sources(one, year).all[name], address)

    def test_a_count_that_moved_is_noticed(self):
        data = checks.read()
        found = {check['name']: copy.deepcopy(check['values']['cooled']) for check in data['checks'] if 'cooled' in check['values']}
        self.assertEqual(checks.differences(data, 'cooled', found), [])
        found['restart'] += 1
        self.assertEqual(len(checks.differences(data, 'cooled', found)), 1)

    def test_the_rules(self):
        self.assertEqual(checks.RULES['starts']([0, 2, 2, 0, 1]), 2)
        self.assertEqual(checks.RULES['share of the first while the second is below the third, in %']([-1, -3], [5, 9], [6, 8]), 25)


if __name__ == '__main__':
    unittest.main()
