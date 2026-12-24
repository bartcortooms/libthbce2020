import contextlib
import copy
import io
import unittest
from pathlib import Path

import yaml

import prose_links
from prose_links import explained, feeds_its_own, findings, listed, not_inside

SPEC = Path(__file__).resolve().parent.parent
FAN = yaml.safe_load("""
fan:
  how_to_use: Run it every hour. W_fan goes to total.
  inputs: { q: { unit: kg/s, meaning: flow } }
  equations: { P: { is: 2 * q }, W_fan: { is: P * h, meaning: from P } }
  outputs: [P, W_fan]
total:
  how_to_use: Run it last. It is unlike fan-of-another-kind.
  inputs: { W_fan: { unit: Wh, from: fan }, W_pump: { unit: Wh, meaning: electricity of the pump } }
  equations: { W: { is: W_fan + W_pump } }
  outputs: [W]
""")


def keys(components):
    return {(kind, key) for kind, key, _ in findings(components)}


class ProseLinks(unittest.TestCase):
    def test_a_link_that_the_words_promise(self):
        self.assertEqual({('untaken', 'fan.P'), ('untaken', 'total.W')}, keys(FAN))

    def test_a_link_that_is_missing_is_found_from_both_sides(self):
        parts = copy.deepcopy(FAN)
        parts['total']['inputs']['W_fan'] = {'unit': 'Wh', 'meaning': 'electricity, W_fan of fan'}
        self.assertLessEqual({('goes-to', 'fan > total'), ('comes-from', 'total.W_fan'), ('untaken', 'fan.W_fan')}, keys(parts))

    def test_a_result_with_another_name_at_its_taker_counts_as_taken(self):
        parts = copy.deepcopy(FAN)
        parts['total']['inputs']['W_pump']['from'] = ['fan.P']
        self.assertNotIn(('untaken', 'fan.P'), keys(parts))

    def test_a_state_can_take_a_result(self):
        parts = copy.deepcopy(FAN)
        parts['total']['state'] = {'P_before': {'from': 'fan.P'}}
        self.assertNotIn(('untaken', 'fan.P'), keys(parts))

    def test_inside_is_checked_and_not_believed(self):
        self.assertTrue(feeds_its_own(FAN['fan'], 'P'))
        self.assertFalse(feeds_its_own(FAN['total'], 'W'))
        self.assertEqual(['total.W'], not_inside({'untaken': [{'reason': 'r', 'inside': 'yes', 'results': {'fan': ['P'], 'total': ['W']}}]}, FAN))

    def test_all_stands_for_every_result(self):
        self.assertEqual({('untaken', 'fan.P'), ('untaken', 'fan.W_fan')}, explained({'untaken': [{'reason': 'r', 'results': {'fan': 'all'}}]}, FAN))


class TheComponents(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parts = prose_links.load(SPEC / 'components')
        cls.exceptions = yaml.safe_load(prose_links.EXCEPTIONS.read_text(encoding='utf8'))

    def test_everything_is_linked_or_explained(self):
        with contextlib.redirect_stdout(io.StringIO()) as said:
            self.assertEqual(0, prose_links.main([]), said.getvalue())

    def test_every_exception_has_a_reason(self):
        for kind in ('goes-to', 'comes-from'):
            self.assertTrue(all(isinstance(reason, str) and len(reason) > 10 for reason in self.exceptions[kind].values()))
        self.assertTrue(all(len(group['reason']) > 10 for group in self.exceptions['untaken']))

    def test_it_finds_the_ducts_that_once_got_no_air(self):
        """Until December 2026 nothing took the air and the electricity of natural and hybrid ducts and of the fan of low pressure."""
        ducts, parts = ('natural-and-hybrid-ventilation', 'low-pressure-extract-fan'), copy.deepcopy(self.parts)
        for component in parts.values():
            for _, field in prose_links.fields(component):
                if field.get('from'):
                    field['from'] = [source for source in listed(field['from']) if source.partition('.')[0] not in ducts]
        new = keys(parts) - explained(self.exceptions, parts)
        self.assertLessEqual({('goes-to', 'natural-and-hybrid-ventilation > zone-air-balance'), ('untaken', 'low-pressure-extract-fan.Cvent'),
                              ('untaken', 'natural-and-hybrid-ventilation.Cvent')}, new)


if __name__ == '__main__':
    unittest.main()
