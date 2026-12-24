import copy
import unittest

import yaml

import repeats

COMPONENTS = yaml.safe_load("""
tank:
  source: { text: 'Annexe III of the order' }
  equations: { Q: { eq: '10, 12 to 14', is: a }, V: { is: b } }
  readings: { sign: { kind: contradiction } }
""")
LINES = {'9.1': {20: {'page': 5, 'kind': 'repeats', 'of': 13, 'compare': 'identical'}, 21: {'page': 5, 'kind': 'used', 'in': 'tank.V'}}}


class Repeats(unittest.TestCase):
    def faults(self, **change):
        lines = copy.deepcopy(LINES)
        lines['9.1'][20] = {key: value for key, value in (lines['9.1'][20] | change).items() if value is not None}
        return repeats.check(lines, COMPONENTS)

    def test_right_lines_have_no_faults(self):
        self.assertEqual([], self.faults())
        self.assertEqual([], self.faults(compare='differs', reading='tank.sign'))

    def test_each_fault_is_found(self):
        for change in ({'of': 99}, {'of': None}, {'compare': None}, {'compare': 'same'}, {'kind': 'other'}, {'page': None}, {'in': 'tank.Z'},
                       {'compare': 'differs'}, {'compare': 'differs', 'reading': 'tank.other'}, {'kind': 'missing', 'of': None, 'compare': None}, {'colour': 1}):
            with self.subTest(change):
                self.assertTrue(self.faults(**change))

    def test_a_number_that_a_component_cites_needs_no_line(self):
        self.assertIn('cites it now', repeats.check({'9.1': {12: {'page': 5, 'kind': 'says'}}}, COMPONENTS)[0])

    def test_a_repeat_of_a_repeat_leads_on(self):
        lines = copy.deepcopy(LINES)
        lines['9.2'] = {30: {'page': 6, 'kind': 'repeats', 'of': 20, 'compare': 'identical'}}
        self.assertEqual([], repeats.check(lines, COMPONENTS))
        lines['9.1'][20]['of'] = 30
        self.assertEqual(2, len(repeats.check(lines, COMPONENTS)))

    def test_the_file(self):
        self.assertEqual([], repeats.check(repeats.read(repeats.SPEC / 'repeats.yaml'), *repeats.files()))


if __name__ == '__main__':
    unittest.main()
