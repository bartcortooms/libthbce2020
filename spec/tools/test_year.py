"""python3 -m unittest discover -s spec/tools"""
import copy
import json
import unittest

import fast
import year
import year_checks
from thspec import ROOT, Component

# Cases that ordinary floating-point numbers cannot decide: 365 powers of two, and a value exactly on a calculated limit
TOO_FINE = {'refused-a-day-twice', 'reader-attic-at-0_0003-down'}


class FastTest(unittest.TestCase):
    def cases(self, path):
        """Every test case of one component, as (id, expected, found)."""
        data, made = json.loads(path.read_text(encoding='utf8')), {}
        for case in data['cases']:
            readings = json.dumps(case.get('readings') or {})
            if readings not in made:
                made[readings] = fast.load(path.stem, json.loads(readings))
            try:
                yield case['id'], case['expect'], made[readings](case['given']), data
            except fast.Refused:
                yield case['id'], case['expect'], 'refused', data

    def test_agrees_with_every_test_case(self):
        for path in sorted((ROOT / 'vectors').glob('*.json')):
            for name, expect, found, data in self.cases(path):
                if name in TOO_FINE:
                    continue
                with self.subTest(component=path.stem, case=name):
                    if 'refused' in (expect, found):
                        self.assertEqual(expect, found)
                        continue
                    for key, value in expect.items():
                        wanted, got = (x if isinstance(x, list) else [x] for x in (value, found[key]))
                        self.assertEqual(len(wanted), len(got))
                        for a, b in zip(wanted, got):
                            if isinstance(a, str):
                                self.assertEqual(a, b)
                                continue
                            size = max(1, abs(a)) if data.get('relative') else 1
                            self.assertLessEqual(abs(a - b), float(data['absolute']) * size)

    def test_refuses_what_is_missing_or_not_a_number(self):
        run = fast.load('season-dates')
        for given in ({}, {'h': float('nan')}):
            with self.assertRaises(fast.Refused):
                run(given)


    def test_a_result_can_be_a_word(self):
        number = {'unit': '1'}
        component = Component({
            'id': 'toy', 'inputs': {'x': number, 'z': {**number, 'per': 'part'}}, 'outputs': ['size', 'sizes', 'twice'],
            'accuracy': {'absolute': '1e-9'},
            'equations': {'size': {'unit': 'choice', 'is': "'small' if x < 2 else 'large'"},
                          'sizes': {'unit': 'choice', 'per': 'part', 'is': "'small' if z < 2 else size"},
                          'twice': {**number, 'is': "2 * x if size == 'large' else x"}}})
        checked = year_checks.Exact()
        checked.on = True
        for run in (fast.compiled(component), checked.make(component)):
            self.assertEqual(run({'x': 3, 'z': [1, 5]}), {'size': 'large', 'sizes': ['small', 'large'], 'twice': 6})
        self.assertEqual((checked.compared, checked.wrong), (1, []))


class YearTest(unittest.TestCase):
    def test_a_year_agrees_with_the_expected_results(self):
        found, wanted = year.expected(*year.whole_year()), year.read('expected')
        self.assertEqual(year.differences(found, wanted), [])
        found['months']['B_Ch_mois'][3] += 1e-4
        self.assertEqual(len(year.differences(found, wanted)), 1)
        found = copy.deepcopy(wanted)
        found['changes_of_season']['rows'][1][0] += 1            # the first stop of heating, which season-dates forgets
        self.assertEqual(len(year.differences(found, wanted)), 1)

    def test_each_day_agrees_from_its_given_state(self):
        wanted = year.read('expected')
        for day in wanted['days']:
            self.assertEqual(year.day_differences(day, wanted), [], day)

    def test_the_values_without_effect_have_none(self):
        house, wanted, components = year.read('house'), year.read('expected'), year.Components()
        for path, value in year_checks.places(house['without_effect']):
            for option in year_checks.others(path[-1], value):
                try:
                    year.Year(components, house=year_checks.changed(house, ('without_effect', *path), option)).hour(1)
                except fast.Refused:
                    continue
                house = year_checks.changed(house, ('without_effect', *path), option)
                break
        self.assertNotEqual(house, year.read('house'))
        given = wanted['days']['199']
        self.assertEqual(year.one_day(199, given, components, house=house), year.one_day(199, given, components))

    def test_a_day_notices_another_state(self):
        wanted = copy.deepcopy(year.read('expected'))
        wanted['days']['36']['state']['theta_mq_previous'] += 0.001
        self.assertNotEqual(year.day_differences('36', wanted), [])

    def test_every_value_comes_from_where_its_link_says(self):
        components = year_checks.Links()
        one = year.Year(components)
        for h in range(1, 73):
            one.hour(h)
        self.assertEqual(components.wrong, {})
        self.assertGreater(len(components.followed), 200)

    def test_a_value_of_the_hour_before_breaks_a_link(self):
        components = year_checks.Links()
        one = year.Year(components)
        for h in range(1, 6):
            one.hour(h)
        one.state['theta_op_2'], one.state['theta_op_1'] = one.state['theta_op_1'], one.state['theta_op_2']
        one.hour(6)
        self.assertIn('window-opening.theta_op_1', components.wrong)

    def test_a_link_with_several_sources(self):
        components = year_checks.Links()
        components.hour = 5
        number = {'unit': '1'}
        components.make(Component({'id': 'user', 'outputs': ['y'], 'equations': {'y': {**number, 'is': 'x'}},
                                   'inputs': {'x': {**number, 'from': ['not-written-yet', 'group-heat-balance.theta_i_mean'], 'run': 'real-power'}}}))
        runs = list(Component.load('group-heat-balance').data['runs'])
        balance, stove, boiler = ('group-heat-balance', 't', runs), ('stove', 'Q', []), ('boiler', 'Q_1', [])
        one, many = {'run': 'real-power'}, {'run': 'real-power', 'per': 'heater'}

        def follow(item, sources, value):
            return components.follow('user.x', item, sources, False, value)
        self.assertIsNone(follow(one, [stove, boiler], 3))                            # neither has run
        components.past['stove'].append((5, [{'Q': 3}]))
        self.assertTrue(follow(one, [boiler, stove], 3))                              # one has, and it has no runs
        self.assertFalse(follow(one, [boiler, stove], 4))
        components.past['boiler'].append((5, [{'Q_1': 7}]))
        self.assertTrue(follow(many, [stove, boiler], [7, 3]))                        # one source for each heater
        self.assertFalse(follow(many, [stove, boiler], [7, 4]))
        components.past['group-heat-balance'].append((5, [{'t': n} for n in range(len(runs))]))
        self.assertTrue(follow(one, [stove, balance], runs.index('real-power')))      # the run counts for the source that has runs
        self.assertFalse(follow(one, [stove, balance], runs.index('without-power')))

    def test_an_option_without_a_formula_is_refused(self):
        with self.assertRaises(SystemExit):
            year.options_of(['zone-schedules.last-day-of-the-year=last-week-of-december'])
        self.assertEqual(year.options_of(['comfort-gaps.factor-of-the-warm-gap=as-printed']), {'comfort-gaps': {'factor-of-the-warm-gap': 'as-printed'}})


if __name__ == '__main__':
    unittest.main()
