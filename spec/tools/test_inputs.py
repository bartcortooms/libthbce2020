import copy
import unittest

import inputs


class TestInputs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.components = {p.stem: inputs.load(f'components/{p.name}') for p in (inputs.SPEC / 'components').glob('*.yaml')}
        cls.sections = inputs.load('inputs.yaml')['sections']

    def test_the_page_is_up_to_date(self):
        page = (inputs.SPEC / 'INPUTS.md').read_text(encoding='utf8')
        self.assertEqual(page, inputs.render(page))

    def test_a_component_that_is_left_out_is_named(self):
        sections = copy.deepcopy(self.sections)
        for section in sections:
            section['components'].pop('zone-schedules', None)
        self.assertEqual(len(inputs.faults(self.components, sections)), 1)

    def test_a_name_that_nobody_gives_is_refused(self):
        sections = copy.deepcopy(self.sections)
        sections[0]['components']['outdoor-climate']['except']['project'].append('no-such-input')
        self.assertEqual(inputs.faults(self.components, sections), ['outdoor-climate.no-such-input: in inputs.yaml, but nobody has to give it'])


if __name__ == '__main__':
    unittest.main()
