"""python3 -m unittest discover -s spec/tools"""
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import yaml

import follow
from follow import Building, buildings, plain, service_of, spread

RUNS = 'runs: { heating: {}, hot-water: {} }'
COMPONENTS = {
    'asks': f'{{ {RUNS}, outputs: [Q_req], equations: {{ Q_req: {{ unit: Wh }} }} }}',
    'boiler': '''
        inputs:
          Q_req_ecs: { unit: Wh, from: [asks.Q_req, thermostat.Q_req], take: one, run: { asks: hot-water }, only_with: { asks.Q_req: [makes-hot-water, heater-without-a-tank], thermostat.Q_req: main-heater }, meaning: heat asked }
        outputs: [Q_gas, Q_rest]
        equations: { Q_gas: { unit: Wh }, Q_rest: { unit: Wh } }''',
    'data': '{ outputs: [W], equations: { W: { unit: W } } }',
    'rests': '{ inputs: { W: { unit: W, from: data, run: heating, meaning: x } }, outputs: [], equations: {} }',
    'thermostat': '{ outputs: [Q_req], equations: { Q_req: { unit: Wh } } }',
    'tank-totals': '''
        inputs: { Q_cons: { unit: Wh, from: boiler.Q_gas, only_with: main-heater, meaning: x } }
        outputs: [Q_gas]
        equations: { Q_gas: { unit: Wh } }''',
    'second': '{ inputs: { Q_before: { unit: Wh, from: boiler.Q_rest, only_with: heater-before-this-one, meaning: x } }, outputs: [], equations: {} }',
    'total': '''
        inputs:
          Q: { unit: Wh, per: gnr, from: [tank-totals.Q_gas, boiler.Q_gas], take: one, meaning: x }
          all: { unit: Wh, per: gnr, from: [tank-totals.Q_gas, boiler.Q_gas], take: all, meaning: x }
          single: { unit: Wh, from: boiler.Q_gas, meaning: x }
        outputs: []
        equations: {}''',
}
MADE = {name: SimpleNamespace(id=name, data={'inputs': {}, **yaml.load(text, Loader=yaml.BaseLoader)}) for name, text in COMPONENTS.items()}
WORDS = 'words: [makes-hot-water, main-heater]'
TWO = f'''
title: A tank with its boiler, and a boiler that makes hot water at once
things:
  building: {{ words: [], runs: {{ total: all }} }}
  asking: {{ part_of: building, words: [], runs: {{ asks: all }} }}
  machine: {{ part_of: building, words: [], runs: {{ data: [heating, cooling], rests: [hot-water] }} }}
  tank: {{ part_of: asking, words: [makes-hot-water], runs: {{ tank-totals: all, thermostat: all }} }}
  first: {{ part_of: tank, {WORDS}, runs: {{ boiler: all }} }}
  direct: {{ part_of: asking, after: first, words: [makes-hot-water, heater-before-this-one], words_for: {{ hot-water: [heater-without-a-tank] }}, runs: {{ boiler: all, second: all }} }}
'''


@patch('follow.component_of', MADE.get)
class Paper(unittest.TestCase):
    def building(self, expected=(), text=TWO):
        return Building('toy', {**yaml.load(text, Loader=yaml.BaseLoader), 'expected': [{'page': '1', **e} for e in expected]})

    def takes(self, label):
        return {label: found for label, _, found in self.building().links()}[label]

    def test_the_words_of_this_heater_choose_the_source(self):
        self.assertEqual(self.takes('boiler@direct.Q_req_ecs'), ['asks@asking/hot-water.Q_req'])
        self.assertEqual(self.takes('boiler@first.Q_req_ecs'), ['thermostat@tank.Q_req'])

    def test_a_link_can_name_the_calculation_for_another_service(self):
        self.assertEqual(self.takes('rests@machine/hot-water.W'), ['data@machine/heating.W'])

    def test_a_tank_asks_its_heater_whether_it_is_the_main_one(self):
        self.assertEqual(self.takes('tank-totals@tank.Q_cons'), ['boiler@first.Q_gas'])

    def test_a_link_to_the_heater_before_is_never_to_the_heater_itself(self):
        self.assertEqual(self.takes('second@direct.Q_before'), ['boiler@first.Q_rest'])

    def test_in_a_list_a_heater_in_a_tank_counts_once(self):
        self.assertEqual(self.takes('total@building.Q'), ['tank-totals@tank.Q_gas', 'boiler@direct.Q_gas'])
        self.assertEqual(len(self.takes('total@building.all')), 3)

    def test_it_finds_a_missing_a_wrong_and_a_double_source(self):
        gas, tank = 'boiler@first.Q_gas', 'thermostat@tank.Q_req'
        for label, right, words in (('boiler@first.Q_req_ecs', tank, ''), ('boiler@first.Q_req_ecs', 'asks@asking/hot-water.Q_req', 'wrong source'), ('boiler@first.Q_req_ecs', 'nothing', 'wrong source'),
                                    ('total@building.all', [gas, 'tank-totals@tank.Q_gas'], 'double source'), ('total@building.Q', [gas, 'tank-totals@tank.Q_gas', 'boiler@direct.Q_gas'], 'missing source')):
            with self.subTest(label, right=right):
                building = self.building([{'input': label, 'from': right}, {'input': 'total@building.single', 'from': [gas, 'boiler@direct.Q_gas']}])
                self.assertEqual(building.faults(), [])
                faults, checked, _ = building.compare()
                self.assertEqual((len(faults), checked), (bool(words), 2), faults)
                self.assertIn(words, ''.join(faults))

    def test_two_things_for_one_value_are_a_double_source_also_if_nobody_wrote_the_right_one(self):
        faults, _, without = self.building().compare()
        self.assertEqual(faults, ['total@building.single: double source: boiler@first.Q_gas and boiler@direct.Q_gas'])
        self.assertIn('boiler@direct.Q_req_ecs', without)

    def test_a_source_that_gives_zero_or_changes_nothing_may_be_taken_or_not(self):
        single = {'input': 'total@building.single', 'from': 'boiler@direct.Q_gas'}
        for more, faults in (({}, 1), ({'zero': 'boiler@first.Q_gas'}, 0), ({'from': 'without-effect'}, 0)):
            with self.subTest(more):
                self.assertEqual(len(self.building([{**single, **more}]).compare()[0]), faults)

    def test_an_input_that_takes_nothing_is_reported_until_the_file_says_why(self):
        self.assertNotIn('tank-totals@tank.Q_cons', self.building().without_source())
        planted = TWO.replace('runs: { boiler: all }', 'runs: {}')
        found = self.building(text=planted).without_source()
        self.assertEqual({label: here for label, (_, here) in found.items() if 'tank' in label}, {'tank-totals@tank.Q_cons': ['boiler.Q_gas']})
        said = {'input': 'tank-totals@tank.Q_cons', 'from': 'nothing', 'because': 'the tank has no heater'}
        self.assertNotIn('tank-totals@tank.Q_cons', self.building([said], planted).without_source())

    def test_runs_that_take_nothing_are_one_address_and_name_what_is_missing(self):
        found = self.building(text=TWO.replace('data: [heating, cooling], rests: [hot-water]', 'rests: [heating, hot-water]')).without_source()
        self.assertEqual({label: here for label, (_, here) in found.items() if 'rests' in label}, {'rests@machine/heating|hot-water.W': []})

    def test_a_word_can_choose_the_run(self):
        boiler = MADE['boiler'].data['inputs']
        way = {**boiler['Q_req_ecs'], 'run': {'asks': {'heating': 'rooms-only', 'hot-water': 'makes-hot-water'}}}
        with patch.dict(boiler, {'Q_req_ecs': way}):
            self.assertEqual(self.takes('boiler@direct.Q_req_ecs'), ['asks@asking/hot-water.Q_req'])
        with patch.dict(boiler, {'Q_req_ecs': {**way, 'run': {'asks': {'hot-water': 'rooms-only'}}}}):
            self.assertEqual(self.takes('boiler@direct.Q_req_ecs'), [])

    def test_what_stands_beside_a_tank_knows_its_words(self):
        text = TWO + '  loop: {part_of: asking, with: [tank], words: [], runs: {}}\n  other: {part_of: building, with: [tank], words: [], runs: {}}\n'
        building = self.building(text=text.replace('asking, words: [makes-hot-water], runs: { tank-totals', 'asking, words: [makes-hot-water, hot-water-only], runs: { tank-totals'))
        self.assertEqual((building.says('loop', None), building.only_service('loop')), ({'hot-water-only'}, 'hot-water'))
        self.assertEqual((building.says('other', None), building.only_service('other')), (set(), None))

    def test_a_word_for_one_service_needs_a_link_that_says_its_service(self):
        with patch.dict(MADE['boiler'].data['inputs'], {'Q_any': {'unit': 'Wh', 'from': 'boiler.Q_rest', 'only_with': 'heater-without-a-tank', 'meaning': 'x'}}):
            faults, _, _ = self.building().compare()
        self.assertIn('nothing says for which service', faults[0])

    def test_it_refuses_a_file_that_does_not_fit(self):
        for old, new, words in (('part_of: tank', 'part_of: barrel', 'barrel is no thing'), ('main-heater', 'main-heating', 'main-heating is not in arrangements.yaml'),
                                ('asks: all', 'asks: [cooling]', 'the runs are heating, hot-water'), ('hot-water: [heater', 'water: [heater', 'water is no service')):
            with self.subTest(new):
                self.assertIn(words, ''.join(self.building(text=TWO.replace(old, new)).faults()))
        for expected, words in (({'input': 'boiler@tank.Q_req_ecs', 'from': 'nothing'}, 'no calculation of this building'), ({'input': 'boiler@first.Q', 'from': 'nothing'}, 'has no input Q'),
                                ({'input': 'boiler@first.Q_req_ecs', 'from': 'thermostat@tank.Q'}, 'has no output Q'), ({'input': 'boiler@first.Q_req_ecs'}, 'nothing or without-effect'),
                                ({'input': 'boiler@first.Q_req_ecs', 'from': 'nothing', 'page': ''}, 'no page')):
            with self.subTest(expected):
                self.assertIn(words, ''.join(self.building([expected]).faults()))

    def test_the_questions_do_not_give_the_links_away(self):
        text = self.building().questions()
        self.assertIn('- `boiler@direct.Q_req_ecs`: heat asked', text)
        self.assertNotIn('only_with', text)


HOME = """
title: A stove and radiators, with a network each
things:
  building: { words: [], runs: {} }
  group: { part_of: building, with: [first, second], words: [], runs: { need: all } }
  first: { part_of: building, runs: { network: all } }
  second: { part_of: building, runs: { network: all } }
  stove: { element: emitter, part_of: group, with: [first], words: [emitter-in-the-first-part] }
  radiator: { element: emitter, part_of: group, with: [second], words: [emitter-in-the-bathrooms] }
"""
PARTS = {
    'need': """
        inputs: { Rat: { unit: '1', per: emitter, from: [network.A, network.B], take: one, only_with: { network.A: emitter-in-the-first-part, network.B: emitter-in-the-bathrooms }, meaning: x } }
        indexes: { emitter: a kind of appliance }
        outputs: [Q_em]
        equations: { Q_em: { unit: Wh, per: emitter } }""",
    'network': """
        inputs: { Q: { unit: Wh, per: ds, from: need.Q_em, collect: { sum: emitter }, only_with: emitter-on-this-network, meaning: x } }
        outputs: [A, B]
        equations: { A: { unit: '1' }, B: { unit: '1' } }""",
}
MADE_HOME = {name: SimpleNamespace(id=name, data=yaml.load(text, Loader=yaml.BaseLoader)) for name, text in PARTS.items()}


@patch('follow.component_of', MADE_HOME.get)
class Emitters(unittest.TestCase):
    def takes(self, text=HOME):
        return {label: found for label, _, found in Building('home', yaml.load(text, Loader=yaml.BaseLoader)).links()}

    def test_a_network_adds_up_its_own_emitters(self):
        found = self.takes()
        self.assertEqual((found['network@first.Q'], found['network@second.Q']), (['need@stove.Q_em'], ['need@radiator.Q_em']))

    def test_without_the_word_it_adds_up_all(self):
        with patch.dict(MADE_HOME['network'].data['inputs'], {'Q': {'unit': 'Wh', 'per': 'ds', 'from': 'need.Q_em', 'collect': {'sum': 'emitter'}, 'meaning': 'x'}}):
            self.assertEqual(self.takes()['network@first.Q'], ['need@stove.Q_em', 'need@radiator.Q_em'])

    def test_each_emitter_takes_what_its_own_words_choose(self):
        found = self.takes()
        self.assertEqual({a.partition('.')[2] for a in found['need@stove.Rat']}, {'A'})
        self.assertEqual({a.partition('.')[2] for a in found['need@radiator.Rat']}, {'B'})

    def test_a_word_for_a_pair_is_not_listed(self):
        self.assertIn('holds for a pair', ''.join(Building('home', yaml.load(HOME.replace('emitter-in-the-bathrooms', 'emitter-on-this-network'), Loader=yaml.BaseLoader)).faults()))


class Names(unittest.TestCase):
    def test_a_name_says_its_service(self):
        for name, service in (('hot-water', 'hot-water'), ('draw-2', 'hot-water'), ('Q_fou_ECS', 'hot-water'), ('Q_cef_3_50', 'hot-water'), ('Q_sys_ch', 'heating'), ('Q_cef_1_engen', 'heating'),
                              ('rooms-1', 'heating'), ('Q_sys_fr', 'cooling'), ('Q_cons', None), ('theta_charge', None)):
            self.assertEqual(service_of(name), service, name)
        self.assertEqual(service_of(None, 'Q_cons', 'Q_req_ch'), 'heating')

    def test_an_address_can_hold_several_runs(self):
        self.assertEqual(spread('a@b/c|d.e'), ['a@b/c.e', 'a@b/d.e'])
        self.assertEqual(spread('a@b.e'), ['a@b.e'])

    def test_the_first_sentence_of_a_meaning_without_a_component(self):
        self.assertEqual(plain('heat asked (Eq. 5, p. 667). The link is that of tank-totals'), 'heat asked (Eq. 5, p. 667)')


class Buildings(unittest.TestCase):
    def test_every_link_takes_the_source_that_the_pages_give(self):
        for building in buildings():
            with self.subTest(building.name):
                self.assertEqual(building.faults() or building.compare()[0], [])


if __name__ == '__main__':
    unittest.main()
