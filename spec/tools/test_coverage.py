import unittest

import yaml

import coverage

COMPONENTS = yaml.safe_load("""
tank:
  source: { text: Annexe III of the order, section: 9.1.2, sheet: 9.1 Tank }
  equations: { Q: { eq: '10, 12 to 14', page: 50, is: a }, V: { basis: ours, is: b } }
pipe:
  source: { text: Annexe III of the order, section: 9.2.1, sheet: 9.2 Pipe }
  equations: { Q: { eq: '10', page: 61, is: a } }
other:
  source: { text: Another text, section: 9.1 }
  equations: { Q: { eq: '11', page: 50, is: a } }
""")
LINES = {'9.1': {11: {'page': 50, 'kind': 'missing'}, 15: {'page': 50, 'kind': 'repeats', 'of': 13, 'compare': 'identical'}, 16: {'page': 50, 'kind': 'says'}}}
SHEETS = {'9.1': {'pages': [50, 59], 'numbers': '10 to 17'}, '9.2': {'pages': [60, 69], 'numbers': '10'}}
STATUS = ''.join(f'| [{name}](components/{name}.yaml), homes | old | 3 cases |\n' for name in COMPONENTS)
TABLE = """<!-- summary: written by tools/coverage.py -->
<!-- end -->
| 9.1 | Tank | 1 | old | - | - | - | - | By hand |
| 9.2 | Pipe | 1 | old | - | - | - | - | – |
"""


class Coverage(unittest.TestCase):
    def test_the_column_has_numbers_words_and_repeats(self):
        rows = coverage.status(STATUS, COMPONENTS, LINES, {'tank': 'Table 3'}).splitlines()
        self.assertEqual('| [tank](components/tank.yaml), homes | 10, 12–14, Table 3; repeats 15 | 3 cases |', rows[0])
        self.assertEqual('| [pipe](components/pipe.yaml), homes | 10 | 3 cases |', rows[1])
        self.assertEqual('| [other](components/other.yaml), homes | None with a number | 3 cases |', rows[2])

    def test_the_table_sorts_every_number_and_keeps_what_is_written_by_hand(self):
        text = coverage.coverage(TABLE, COMPONENTS, LINES, SHEETS)
        self.assertIn('| 9.1 | Tank | 50–59 | 4 of 8 | [tank](components/tank.yaml) | 2 | 11 | 17 | By hand |', text)
        self.assertIn('**4 of 8 equation numbers', text)

    def test_the_counts_of_the_checks(self):
        row = '| [{}](components/{}.yaml) | 1 | {} | {} | {} | {} | {} |\n'
        text = (row.format('tank', 'tank', 'One reader, 3 cases', 'Yes, then corrected', '0 of 12', 'Python, agrees', 'Has none')
                + row.format('pipe', 'pipe', 'None. By hand', 'Yes', '2 of 9', 'No', 'Agrees'))
        said = coverage.checked(text, {'draft'})
        self.assertIn('**Read blind:** 1 of 2 components, all but pipe.', said)
        self.assertIn('**Reviewed:** all 2 components.', said)
        self.assertIn('every one in 1 components', said)
        self.assertIn('**Implemented blind:** 1 of 2 components, all but pipe.', said)
        self.assertIn('in `src/`:** 1 components', said)
        self.assertIn('**Not finished:** draft.', said)
        self.assertNotIn('Not finished', coverage.checked(text, set()))

    def test_the_page_decides_between_two_sheets(self):
        self.assertEqual({'pipe'}, coverage.placed(COMPONENTS, SHEETS)[0]['9.2', 10])
        self.assertEqual({'tank'}, coverage.placed(COMPONENTS, SHEETS)[0]['9.1', 10])

    def test_a_cited_number_leaves_the_list_of_repeats(self):
        self.assertEqual("'9.1':\n  15: { a }\n", coverage.without_cited("'9.1':\n  12: { a }\n  15: { a }\n", COMPONENTS))


if __name__ == '__main__':
    unittest.main()
