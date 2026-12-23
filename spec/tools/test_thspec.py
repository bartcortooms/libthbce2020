"""python3 -m unittest discover -s spec/tools"""
import random
import unittest
from types import SimpleNamespace
from fractions import Fraction

import yaml

import samples
import vectors
from chain import broken_links
from check import broken_properties, cut_texts
from compare import at_a_limit
from mutate import comparisons, notices
from thspec import Component, Scope, SpecError, unit_of, parse_unit, evaluate, find_root

TEXT = """
id: toy
version: 0.0.0
indexes: { wall: { meaning: a wall } }
constants: { g: { unit: W/K, value: '3', eq: '1', page: 1, meaning: a leak } }
inputs:
  kind: { unit: choice, one_of: [light, heavy], meaning: a class }
  U: { unit: W/(m**2*K), per: wall, meaning: x }
  A: { unit: m**2, per: wall, meaning: x }
  P: { unit: W, meaning: x }
tables: { T: { unit: '1', by: [kind], table: '1', page: 1, values: { light: '2', heavy: '2.5' } } }
functions: { loss: { of: { h: W/K, t: K }, unit: W, eq: '1', page: 1, is: (h + g) * t } }
equations:
  H: { unit: W/K, per: wall, eq: '1', page: 1, is: U * A }
  total: { unit: W/K, eq: '2', page: 1, is: 'T[kind] * sum_over(wall, H)' }
  rise: { unit: K, eq: '3', page: 1, zero: 'P - loss(total, rise)', between: [0 * P / g, P / g], because: one }
outputs: [H, total, rise]
domain: [{ require: U > 0, per: wall, because: x }, { require: P >= 0, because: x }]
properties: [{ name: balance, zero: 'P - (total + g) * rise' }, { name: size, true: 'total >= max_over(wall, H)', when: count(wall) > 0 }]
accuracy: { absolute: '1e-9', basis: x }
"""
GIVEN = {'kind': 'heavy', 'U': ['0.1', '0.3'], 'A': [10, 20], 'P': 100}


def toy(**changes):
    text = TEXT
    for old, new in changes.values():
        assert old in text
        text = text.replace(old, new)
    return Component(yaml.load(text, Loader=yaml.BaseLoader))


class Tool(unittest.TestCase):
    def test_calculates_lists_tables_functions_and_balances(self):
        self.assertEqual(toy().check(), [])
        found = toy().run(GIVEN)
        self.assertEqual(found['H'], [1, 6])
        self.assertEqual(found['total'], Fraction(35, 2))
        self.assertAlmostEqual(float(found['rise']), 100 / 20.5, places=14)
        self.assertEqual(broken_properties(toy(), GIVEN), [])

    def test_refuses_what_lies_outside_the_domain(self):
        for change in ({'U': ['0.1', '-1']}, {'kind': 'odd'}, {'P': -1}, {'A': [10]}):
            with self.assertRaises(SpecError):
                toy().run({**GIVEN, **change})

    def test_an_empty_list_adds_up_to_zero(self):
        self.assertEqual(toy().run({**GIVEN, 'U': [], 'A': []})['total'], 0)

    def test_finds_wrong_units_order_and_citations(self):
        self.assertTrue(any('another unit' in f for f in toy(a=('is: U * A', 'is: U / A')).check()))
        self.assertTrue(any('sum_over' in f for f in toy(a=('sum_over(wall, H)', 'H')).check()))
        self.assertTrue(any('before it is known' in f for f in toy(a=('is: U * A', 'is: U * A + 0 * total')).check()))
        self.assertTrue(any('cites neither' in f for f in toy(a=("eq: '2', page: 1, ", '')).check()))
        self.assertTrue(any('property size' in f for f in toy(a=('total >= max', 'nothing >= max')).check()))
        self.assertTrue(any('units differ' in f for f in toy(a=('loss(total, rise)', 'loss(rise, total)')).check()))

    def test_units_carry_their_scale(self):
        units = {'C': parse_unit('kJ/K'), 'dt': parse_unit('h'), 'H': parse_unit('W/K')}
        with self.assertRaises(SpecError):
            unit_of('C / dt + H', units)
        units['f'] = parse_unit('kJ/Wh')
        self.assertEqual(unit_of('C / (f * dt) + H', units), units['H'])

    def test_decimals_are_exact(self):
        self.assertEqual(evaluate('0.1 + 0.2', {}), Fraction(3, 10))


class Functions(unittest.TestCase):
    def test_a_negative_number_has_no_fractional_power(self):
        with self.assertRaises(SpecError):
            evaluate('x ** (2/3)', {'x': Fraction(-8)})
        self.assertEqual(evaluate('x ** 3', {'x': Fraction(-2)}), -8)

    def test_angles_are_in_radians(self):
        self.assertAlmostEqual(float(evaluate('sin(30 * pi() / 180)', {})), 0.5, places=15)
        self.assertAlmostEqual(float(evaluate('acos(0) * 2 - pi()', {})), 0, places=15)
        self.assertEqual(evaluate('floor(-0.5)', {}), -1)
        with self.assertRaises(SpecError):
            evaluate('acos(1.1)', {})
        with self.assertRaises(SpecError):
            unit_of('sin(x)', {'x': parse_unit('K')})


class CutTexts(unittest.TestCase):
    def test_a_text_cut_at_a_comma_is_a_fault(self):
        whole = yaml.load("a: { unit: m, meaning: 'width, inside' }", Loader=yaml.BaseLoader)
        cut = yaml.load('a: { unit: m, meaning: width, inside }', Loader=yaml.BaseLoader)
        self.assertEqual(cut_texts(SimpleNamespace(id='toy', data=whole)), [])
        self.assertIn('inside', cut_texts(SimpleNamespace(id='toy', data=cut))[0])


class Cases(unittest.TestCase):
    def test_a_choice_that_looks_like_a_number_stays_a_word(self):
        self.assertEqual(vectors.plain('44', {'unit': 'choice'}), '44')
        self.assertEqual(vectors.plain(['1.50', '2'], {'unit': 'm'}), [1.5, 2])

    def test_a_refusal_must_be_announced_by_the_name_of_the_case(self):
        self.assertFalse(vectors.said('spring-day', True))
        self.assertTrue(vectors.said('refused-negative-wind', True))


class Lists(unittest.TestCase):
    def test_a_formula_for_one_wall_cannot_add_up_all_walls(self):
        scope, units = Scope(per={'U': 'wall'}), {'U': parse_unit('W/K')}
        self.assertEqual(unit_of('sum_over(wall, U)', units, scope), parse_unit('W/K'))
        with self.assertRaises(SpecError):
            unit_of('U / sum_over(wall, U)', units, scope, 'wall')


class Roots(unittest.TestCase):
    def test_a_root_is_found_to_45_digits(self):
        root = find_root('2 - x * x', 'x', Fraction(0), Fraction(100), {}, Scope())
        self.assertLess(abs(root * root - 2), 1e-44)
        steep = find_root('(1 if a > x else -1) * abs(a - x)**(2/3)', 'x', Fraction(-9), Fraction(100), {'a': Fraction(1, 3)}, Scope())
        self.assertLess(abs(steep * 3 - 1), 1e-44)
        with self.assertRaises(SpecError):
            find_root('x * x + 1', 'x', Fraction(-1), Fraction(1), {}, Scope())


class Memory(unittest.TestCase):
    def test_results_that_are_remembered_are_those_that_are_calculated(self):
        for name in ('tank-draw', 'solar-loop', 'group-windows'):
            component = Component.load(name)
            draw = samples.of(name).draw
            for seed in range(5):
                given = draw(random.Random(seed))

                def result():
                    try:
                        return component.run(given)
                    except SpecError as error:
                        return str(error)
                fresh = result()
                component.memory = {}
                self.assertEqual(result(), fresh)
                filled = len(component.memory)
                self.assertEqual(result(), fresh)
                self.assertEqual(len(component.memory), filled)
                del component.memory

    def test_a_changed_table_is_noticed(self):
        component = Component.load('solar-loop')
        other = Component({**component.data, 'constants': {}})
        self.assertNotEqual(component.surroundings, other.surroundings)


class AtALimit(unittest.TestCase):
    LIMIT = Component(yaml.safe_load("""
id: limit
constants: { step: { unit: K, value: '4', eq: '1', page: 1, meaning: x } }
inputs: { set: { unit: K, meaning: x }, room: { unit: K, meaning: x } }
equations: { open: { unit: '1', eq: '1', page: 1, is: 1 if room >= set - step else 0 } }
outputs: [open]
"""))

    def excused(self, given, found):
        return at_a_limit(self.LIMIT, given, lambda near: near['open'] == found)

    def test_a_case_that_rounding_can_decide_is_excused(self):
        self.assertTrue(self.excused({'set': '19.9', 'room': '15.9'}, 0))

    def test_a_case_with_exact_numbers_is_not(self):
        self.assertFalse(self.excused({'set': '19.5', 'room': '15.5'}, 0))

    def test_nor_one_away_from_the_limit(self):
        self.assertFalse(self.excused({'set': '19.9', 'room': '17.3'}, 0))


class Comparisons(unittest.TestCase):
    TOY = Component(yaml.safe_load("""
id: toy
inputs: { x: { unit: '1', meaning: x } }
functions:
  inner: { of: { v: '1' }, unit: '1', eq: '1', page: 1, is: 1 if v < 5 else 0 }
  outer: { of: { v: '1' }, unit: '1', eq: '1', page: 1, is: 2 * inner(v) }
  unused: { of: { v: '1' }, unit: '1', eq: '1', page: 1, is: 1 if v < 7 else 0 }
equations: { y: { unit: '1', eq: '1', page: 1, is: 1 if x > 9 else 0 } }
outputs: [y]
readings:
  one: { kind: gap, question: x, chosen: ours, because: x, options: { ours: { says: x, sets: { y: 1 if 1 <= x < 3 else outer(x) } } } }
domain: [{ require: x >= 0, because: x }]
"""))

    def test_every_swap_in_what_the_chosen_formulas_use(self):
        self.assertEqual([label for label, _ in comparisons(self.TOY)], [
            'y: 1 <= x < 3 -> 1 < x < 3', 'y: 1 <= x < 3 -> 1 <= x <= 3', 'inner(): v < 5 -> v <= 5', 'domain: x >= 0 -> x > 0'])

    def test_only_a_case_at_the_limit_notices_a_swap(self):
        swaps = dict(comparisons(self.TOY))
        function, domain = swaps['inner(): v < 5 -> v <= 5'], swaps['domain: x >= 0 -> x > 0']
        self.assertTrue(notices({'given': {'x': '5'}, 'expect': {'y': 0}}, function))
        self.assertFalse(notices({'given': {'x': '5.5'}, 'expect': {'y': 0}}, function))
        self.assertTrue(notices({'given': {'x': '0'}, 'expect': {'y': 2}}, domain))
        self.assertFalse(notices({'given': {'x': '-1'}, 'expect': 'refused'}, domain))


class Links(unittest.TestCase):
    """The component taker takes one value from the component toy."""

    def fault(self, link, unit='W/K', toy_text=TEXT, section='inputs'):
        taker = Component({'id': 'taker', section: {'total': {'unit': unit, **link}}, 'outputs': []})
        source = Component(yaml.load(toy_text, Loader=yaml.BaseLoader))
        [(name, item, component, output)] = taker.links()
        self.assertEqual(component, 'toy')
        return taker.broken_link(name, item, output, source)

    def test_a_link_gives_the_output_of_the_same_name_or_the_one_it_names(self):
        self.assertIsNone(self.fault({'from': 'toy'}))
        self.assertIsNone(self.fault({'from': 'toy.rise'}, unit='K'))
        self.assertIsNone(self.fault({'from': 'toy.rise'}, unit='K', section='state'))

    def test_a_link_to_what_is_no_output_is_a_fault(self):
        self.assertIn('no output P', self.fault({'from': 'toy.P'}))

    def test_so_is_another_unit(self):
        self.assertIn('another unit', self.fault({'from': 'toy.rise'}))
        self.assertIn('another unit', self.fault({'from': 'toy'}, unit='kW/K'))

    def test_a_component_with_several_runs_needs_the_name_of_one(self):
        runs = TEXT + 'runs: { cold: { meaning: x }, warm: { meaning: x } }\n'
        self.assertIsNone(self.fault({'from': 'toy', 'run': 'warm'}, toy_text=runs))
        self.assertIn('cold, warm', self.fault({'from': 'toy'}, toy_text=runs))
        self.assertIn('cold, warm', self.fault({'from': 'toy', 'run': 'hot'}, toy_text=runs))
        self.assertIn('only one', self.fault({'from': 'toy', 'run': 'warm'}))

    def test_a_value_can_come_from_one_of_several_components(self):
        source = Component(yaml.load(TEXT, Loader=yaml.BaseLoader))
        taker = Component({'id': 'taker', 'inputs': {'rise': {'unit': 'K', 'from': ['toy', 'toy.P', 'later'], 'run': 'warm'}}, 'outputs': []})
        self.assertEqual([link[2:] for link in taker.links()], [('toy', 'rise'), ('toy', 'P'), ('later', 'rise')])
        self.assertEqual(broken_links({'taker': taker, 'toy': source}), (['taker: rise: toy has no output P'], ['taker.rise from later']))

    def test_a_component_that_does_not_exist_yet_is_listed_apart(self):
        taker = Component({'id': 'taker', 'inputs': {'x': {'unit': 'W', 'from': 'later.y'}}, 'outputs': []})
        self.assertEqual(broken_links({'taker': taker}), ([], ['taker.x from later']))


if __name__ == '__main__':
    unittest.main()
