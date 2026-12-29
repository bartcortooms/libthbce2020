import re
import tempfile
import unittest
from collections import Counter
from pathlib import Path

import doubts
import issues
from pages import SPEC, division, file_of, inside, left_over, write, wrong
from thspec import read_yaml


class Files(unittest.TestCase):
    """--check compares the files on the disk with what the tools would write."""

    def test_a_file_that_is_missing_old_or_left_over_is_found(self):
        pages = {'LIST.md': 'one', 'list/a.md': 'two', 'list/b.md': 'three'}
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            write(pages, 'list', root)
            self.assertEqual(wrong(pages, 'list', root), [])
            (root / 'list' / 'a.md').unlink()
            (root / 'LIST.md').write_text('else')
            (root / 'list' / 'c.md').write_text('of an earlier division')
            self.assertEqual(wrong(pages, 'list', root), ['spec/LIST.md is out of date', 'spec/list/a.md is missing', 'spec/list/c.md is left over'])
            write(pages, 'list', root)
            self.assertEqual(wrong(pages, 'list', root), [])
            self.assertEqual(left_over({}, 'list', root), ['list/a.md', 'list/b.md'])

    def test_links_go_up_one_step_except_those_to_a_site_or_a_heading(self):
        self.assertEqual(inside('[a](components/a.yaml) [b](#b) [c](https://example.org)'), '[a](../components/a.yaml) [b](#b) [c](https://example.org)')


class Division(unittest.TestCase):
    """chapters.yaml"""

    def test_a_component_goes_to_the_last_file_that_begins_before_it(self):
        files = [{'from': '8.2', 'file': 'a'}, {'from': '8.17', 'file': 'b'}, {'components': ['named'], 'file': 'c'}, {'document': 'Other', 'from': '1', 'file': 'd'}]
        at = lambda section, name='x', text='Annexe III to': file_of(name, {'source': {'text': text, 'section': section}}, files)['file']
        self.assertEqual([at('8.2.3'), at('8.10'), at('8.17, Eq. 3'), at('8.20', 'named'), at('9.1', text='Other text')], ['a', 'a', 'b', 'c', 'd'])
        with self.assertRaises(SystemExit):
            at('7.1')

    def test_the_file_is_well_formed(self):
        for kind in ('issues', 'doubts'):
            files = division(kind)
            self.assertEqual(len({file['file'] for file in files}), len(files))
            for file in files:
                self.assertLessEqual(set(file), {'from', 'components', 'document', 'file', 'sheets', 'title'}, file)
                self.assertTrue(file['title'] and file['sheets'] and ('from' in file) != ('components' in file), file)
                for name in file.get('components', ()):
                    self.assertTrue((SPEC / 'components' / f'{name}.yaml').exists(), name)


class Entries(unittest.TestCase):
    """Every reading stands in the lists once."""

    def test_every_reading_is_in_one_file_of_issues(self):
        pages = issues.render()
        found = Counter(match for path, text in pages.items() if path != 'ISSUES.md'
                        for match in re.findall(r'^\[[^\n]*\]\(\.\./components/([\w-]+)\.yaml\), `([^`]+)` · ', text, re.M))
        wanted = Counter((name, key) for name in issues.finished() for key in read_yaml(SPEC / 'components' / f'{name}.yaml')['readings'])
        self.assertEqual(found, wanted)

    def test_every_doubt_is_in_one_file_of_doubts_and_the_table_leads_to_its_entry(self):
        components, questions = doubts.load_components(), doubts.load_questions()
        pages = doubts.pages(components, questions)
        first = pages.pop('DOUBTS.md')
        entries = re.findall(r'^<a id="([^"]+)"></a>\n\n### \d+\. ', pages[doubts.CLEAR_PAGE], re.M)
        linked = re.findall(r'^\| \[\d+\]\(doubts/clear-effect\.md#([^)]+)\)', first, re.M)
        self.assertTrue(linked)
        self.assertLessEqual(set(linked), set(entries))
        rows = [row for path, text in pages.items() if path not in (doubts.CLEAR_PAGE, doubts.NO_EVIDENCE_PAGE) for row in text.splitlines() if row.count('<br>') == 1]
        grouped = {member for question in questions.values() for member in question['members']}
        doubted = {f'{name}.{key}' for name, data in components.items() for key, reading in (data.get('readings') or {}).items() if reading.get('doubt')}
        asked = sum(any(member in doubted for member in question['members']) for question in questions.values())
        self.assertEqual(len(entries) + len(rows), len(doubted - grouped) + asked)
        self.assertEqual(len(set(rows)), len(rows))


if __name__ == '__main__':
    unittest.main()
