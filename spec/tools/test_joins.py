"""The small cases of spec/year/joins.json: the right source gives what is expected, and each wrong guess gives something else.

    python3 -m unittest discover -s spec/tools -p test_joins.py
"""
import itertools
import json
import re
import unittest

import fast
from thspec import ROOT, Component

CASES = json.loads((ROOT / 'year' / 'joins.json').read_text(encoding='utf8'))


def calculate(case, instead=None):
    """{step.name: result}, with the sources of the case, or with others for some inputs."""
    found = {f'{id}.{name}': value for id, row in case['before'].items() for name, value in row['results'].items()}

    def taken(source):
        return [found[one] for one in source] if isinstance(source, list) else found[source]
    for row in case['steps']:
        sources = {name: (instead or {}).get(f'{row["id"]}.{name}', source) for name, source in row['takes'].items()}
        given = {**row['given'], **{name: taken(source) for name, source in sources.items()}}
        found |= {f'{row["id"]}.{name}': value for name, value in fast.load(row['step'].partition('@')[0])(given).items()}
    return found


def far(wanted, found):
    return {name: found[name] for name, value in wanted.items() if abs(found[name] - value) > CASES['absolute']}


def expected(case):
    return {f'{row["id"]}.{name}': value for row in case['steps'] for name, value in row['expect'].items()}


class Joins(unittest.TestCase):
    def test_the_right_source_gives_what_is_expected(self):
        for case in CASES['cases']:
            with self.subTest(case['name']):
                self.assertEqual(far(expected(case), calculate(case)), {})

    def test_each_wrong_guess_gives_something_else(self):
        for case in CASES['cases']:
            self.assertTrue(case['wrong'])
            for guess in case['wrong']:
                with self.subTest(case['name'], guess=guess['says']):
                    found, right = calculate(case, guess['takes']), expected(case)
                    self.assertEqual(far(guess['gives'], found), {})
                    self.assertLessEqual({k for k in guess['gives'] if k in right}, far(right, found).keys())

    def test_every_source_is_one_that_the_component_links_to(self):
        for case in CASES['cases']:
            steps = {**case['before'], **{row['id']: row for row in case['steps']}}
            for row in case['steps']:
                component = Component.load(row['step'].partition('@')[0]).data
                fields = {**component['inputs'], **(component.get('state') or {})}
                self.assertEqual(fields.keys(), row['given'].keys() | row['takes'].keys())
                for name, source in row['takes'].items():
                    links = fields[name]['from']
                    links = {one if '.' in one else f'{one}.{name}' for one in ([links] if isinstance(links, str) else links)}
                    for one in source if isinstance(source, list) else [source]:
                        step, _, output = one.partition('.')
                        self.assertIn(f'{steps[step]["step"].partition("@")[0]}.{output}', links, f'{row["id"]}.{name}')

    def test_the_hand_calculation_of_the_draws(self):
        """The heat that leaves the tank is the heat that was asked, and it needs none of the formulas."""
        found = calculate(CASES['cases'][0])
        before, after = ([found[f'{step}.theta_b{z}'] for z in range(1, 5)] for step in ('end-of-the-last-hour', 'zones-2'))
        self.assertAlmostEqual(25 * 1.163 * (sum(before) - sum(after)), 1918.95, places=9)

    def test_with_one_group_yesterday_and_today_give_the_same_season(self):
        """Why the case has two groups. Every way in which the permission of one group can follow its season."""
        season = fast.load('season-of-the-day')
        fixed = {'calculation': 'Th-C', 'i_clim': 0, 'is_confort_adaptatif': 0, 'Nb_h_occ_ref': 100, 'Nb_h_occ_somme_ch': 400,
                 'Nb_h_occ_somme_fr': 0, 'MG_dh_fr': 0, 'MG_bfr': 0, 'Aut_fr_pro_1': 0}
        compared = 0
        # The season of the last three days, three_ago first. The equipment follows it a day later: its value of yesterday is the season of two days ago
        for j, three_ago, two_ago, yesterday, restarts, days, cold, need in itertools.product((57, 131, 182, 183, 252, 253, 365), (0, 1), (0, 1), (0, 1), (0, 1), (0, 6, 7), (0, 39, 40, 99), (0, 2, 3)):
            spring = j <= 182
            if spring and two_ago > three_ago and restarts == 0:
                continue        # in spring heating only comes back by a restart, and that is counted
            if yesterday or spring and three_ago:
                cold = 0        # compte_dh_ch of season-running-sums
            given = {**fixed, 'j': j, 'jours_ch': days, 'MG_dh_ch': cold, 'MG_bch': need, 'Aut_ch_pro_1': yesterday, 'Nb_redemarrage_1': restarts}
            self.assertEqual(season({**given, 'Aut_ch_eff_1': two_ago}), season({**given, 'Aut_ch_eff_1': yesterday}), given)
            compared += 1
        self.assertGreater(compared, 1000)


if __name__ == '__main__':
    unittest.main()
