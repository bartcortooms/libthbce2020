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
MADE = {name: SimpleNamespace(id=name, data={'how_often': {'is': 'hour'}, 'inputs': {}, **yaml.load(text, Loader=yaml.BaseLoader)}) for name, text in COMPONENTS.items()}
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

    def test_energy_from_nowhere_is_a_fault_until_the_file_says_why(self):
        label, planted = 'tank-totals@tank.Q_cons', TWO.replace('runs: { boiler: all }', 'runs: {}')
        self.assertEqual([fault for fault in self.building().energy_from_nowhere() if 'tank' in fault], [])
        self.assertIn(f'{label}: energy from nowhere', ''.join(self.building(text=planted).energy_from_nowhere()))
        row = '{ components: [boiler], page: 1, because: the tank has no heater }'
        with patch('pathlib.Path.exists', lambda path: True):
            for text in (f'has_none: [{row}]', f'left_out: [{row}]'):
                with self.subTest(text):
                    toy = self.building(text=TWO.replace('runs: { boiler: all }', 'runs: {}').replace('runs: { boiler: all, second: all }', 'runs: {}') + text)
                    self.assertEqual(toy.faults(), [])
                    self.assertNotIn(label, ''.join(toy.energy_from_nowhere()))
            self.assertIn('it runs here', ''.join(self.building(text=TWO + f'has_none: [{row}]').faults()))
            self.assertIn('components, page and because', ''.join(self.building(text=planted + 'left_out: [{ components: [data], page: 1 }]').faults()))

    def test_what_is_found_once_is_data_and_no_energy(self):
        missing = TWO.replace('data: [heating, cooling], rests', 'rests')
        self.assertIn('rests@machine/hot-water.W', ''.join(self.building(text=missing).energy_from_nowhere()))
        with patch.dict(MADE['data'].data, {'how_often': {'is': 'once'}}):
            toy = self.building(text=missing)
            self.assertNotIn('rests@machine', ''.join(toy.energy_from_nowhere()))
            self.assertIn('rests@machine/hot-water.W', toy.without_source())

    def test_energy_of_the_hour_before_needs_a_source_too(self):
        first = {'Q_1': {'unit': 'Wh', 'from': 'asks.Q_req', 'run': 'heating', 'meaning': 'x', 'initial': '0'}}
        gone = TWO.replace('runs: { asks: all }', 'runs: {}')
        with patch.dict(MADE['second'].data, {'state': first}):
            self.assertNotIn('Q_1', ''.join(self.building().energy_from_nowhere()))
            self.assertIn('second@direct.Q_1', ''.join(self.building(text=gone).energy_from_nowhere()))
        with patch.dict(MADE['second'].data, {'state': {'Q_1': {**first['Q_1'], 'unit': 'degC'}}}):
            self.assertNotIn('second@direct.Q_1', self.building(text=gone).without_source())

    def test_a_link_that_is_known_to_be_missing_is_reported_once_it_is_there(self):
        said = {'input': 'boiler@direct.Q_req_ecs', 'from': 'thermostat@tank.Q_req', 'no_link': 'true', 'because': 'no word says so'}
        single = {'input': 'total@building.single', 'from': 'without-effect'}
        gone = TWO.replace('hot-water: [heater-without-a-tank]', 'heating: [heater-without-a-tank]')
        self.assertEqual(self.building([said, single], gone).compare()[0], [])
        self.assertIn('no_link, and the link gives asks@asking/hot-water.Q_req', ''.join(self.building([said, single]).compare()[0]))
        self.assertIn('says why', ''.join(self.building([{**said, 'because': ''}]).faults()))

    def test_the_last_run_made_has_no_name_to_look_for(self):
        state = {'before': {'unit': 'Wh', 'from': 'data.W', 'run': 'cooling', 'step': 'run', 'meaning': 'x', 'initial': '0'}}
        only_heating = TWO.replace('data: [heating, cooling]', 'data: [heating]')
        with patch.dict(MADE['rests'].data, {'state': state}):
            self.assertNotIn('before', ''.join(self.building(text=only_heating).energy_from_nowhere()))
            self.assertIn('before', ''.join(self.building(text=only_heating.replace('data: [heating], ', '')).energy_from_nowhere()))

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
    def test_a_building_notices_each_word_for_what_belongs(self):
        # Two flows that change no result, and a list with an element for each network, which a building on paper cannot take apart. The program in rust does.
        # The building with a water loop has one group, so all heat pumps on it belong to that group
        # The electricity of a zone comes from the component on that zone itself, which it takes first also without the word
        # No building has slats or a screen against glare behind a buffer space. Their link has the word of the shutters there
        # No building on paper has a tank with zones of two sizes yet: the draws and the totals of a tank do not link to it
        unseen = {('tank-zones-of-two-sizes', 'Q_inj_1'), ('venetian-blinds', 'b_ecl_b'), ('glare-protection-of-a-window', 'b_ecl_b'), ('own-electricity-of-a-zone', 'W_elec_tous_usages_zn'), ('energy-of-a-generation-by-group', 'Q_cef_BE'), ('extract-fan', 'q_spec_repris_systems'), ('supply-fan', 'q_spec_souffle_systems'), ('demand-of-a-group-on-the-generators', 'Q_sys_gr')}
        everything, papers, missed, checked = (lambda building, thing: list(building.things)), buildings(), set(), 0
        for path in sorted((follow.ROOT / 'components').glob('*.yaml')):
            name, data = path.stem, follow.component_of(path.stem).data
            for key, item in {**data['inputs'], **(data.get('state') or {})}.items():
                given = item.get('only_with') or []
                words = {w for v in (given.values() if isinstance(given, dict) else [given]) for w in follow.listed(v)} & follow.OF_A_PAIR
                for word in sorted(words):
                    left = {s: [w for w in follow.listed(v) if w != word] for s, v in given.items()} if isinstance(given, dict) else [w for w in follow.listed(given) if w != word]
                    near = Building.near if word == 'emitter-on-this-network' else everything
                    checked += 1
                    with patch.dict(item, only_with=left), patch.object(Building, 'near', near):
                        if not any(fault.startswith(f'{name}@') and fault.split(':')[0].endswith(f'.{key}') for b in papers if name in b.places for fault in b.compare(name)[0]):
                            missed.add((name, key))
        self.assertGreater(checked, 50)
        self.assertEqual(missed, unseen)

    def test_every_link_takes_the_source_that_the_pages_give(self):
        for building in buildings():
            with self.subTest(building.name):
                self.assertEqual(building.faults() or building.compare()[0], [])

    def test_which_files_are_no_whole_building(self):
        self.assertEqual([b.name for b in buildings() if b.data.get('links_only')], ['home-with-a-water-heater-on-the-air-of-an-attic', 'house-with-a-sunspace-and-automatic-shutters', 'house-with-venetian-blinds', 'two-groups-with-several-networks-tanks-and-sources', 'two-zones-with-shared-equipment-beside-another-building'])

    def test_a_wrong_order_of_the_sources_is_caught(self):
        """The shared pipes with their losses come before those without, and any pipes before the rooms."""
        papers = {b.name: b for b in buildings()}
        for name, thing in (('offices-with-an-air-handling-unit', 'boiler-room'), ('wood-stove-beside-electric-radiators', 'stove-generation'), ('wood-stove-with-a-flue-exchanger', 'exchanger-generation')):
            item = follow.component_of('generation-control').data['inputs']['Q_sys']
            with self.subTest(name), patch.dict(item, {'from': item['from'][::-1]}):
                self.assertTrue(any(fault.startswith(f'generation-control@{thing}/heating.Q_sys: wrong source') for fault in papers[name].compare()[0]))

    def test_no_energy_comes_from_nowhere(self):
        for building in buildings():
            with self.subTest(building.name):
                self.assertEqual(building.energy_from_nowhere(), [])


LISTS = """
title: Rooms on a network of their own, and a second network of another kind
things:
  plant: { words: [], runs: { sums: all } }
  rooms: { part_of: plant, words: [], runs: { rooms: all } }
  first: { part_of: [plant, rooms], words: [], runs: { long: all, short: all } }
  second: { part_of: plant, words: [], runs: { air: all } }
"""
KINDS = {
    'sums': "{ inputs: { Q: { unit: Wh, per: dp, from: [long.Q, short.Q, rooms.Q, air.Q], take: one, meaning: x } }, outputs: [], equations: {} }",
    **{name: '{ outputs: [Q], equations: { Q: { unit: Wh } } }' for name in ('rooms', 'long', 'short', 'air')},
}
MADE_LISTS = {name: SimpleNamespace(id=name, data={'inputs': {}, **yaml.load(text, Loader=yaml.BaseLoader)}) for name, text in KINDS.items()}


@patch('follow.component_of', MADE_LISTS.get)
class Lists(unittest.TestCase):
    """With `per` and `take: one` each element takes the first source that holds for it."""

    def takes(self, text=LISTS):
        return next(found for label, _, found in Building('lists', yaml.load(text, Loader=yaml.BaseLoader)).links() if label == 'sums@plant.Q')

    def test_two_networks_of_different_kinds_take_different_sources(self):
        self.assertEqual(self.takes(), ['long@first.Q', 'air@second.Q'])

    def test_the_order_decides_for_each_element_and_not_for_the_list(self):
        with patch.dict(MADE_LISTS['sums'].data['inputs']['Q'], {'from': ['air.Q', 'short.Q', 'long.Q', 'rooms.Q']}):
            self.assertEqual(self.takes(), ['air@second.Q', 'short@first.Q'])

    def test_rooms_that_no_network_belongs_to_are_an_element_of_their_own(self):
        self.assertEqual(self.takes(LISTS.replace('[plant, rooms]', 'plant')), ['long@first.Q', 'rooms@rooms.Q', 'air@second.Q'])


ELEMENTS = """
title: Shared pipes, pipes of an air unit, rooms and emitters
things:
  building: { words: [], runs: {} }
  plant: { part_of: building, words: [], runs: { sums: all } }
  home: { part_of: building, with: [plant, pipes], words: [], runs: { rooms: all } }
"""
PIPES = '  pipes: { part_of: plant, with: home, words: [], runs: { shared-pipes: all } }\n'
COIL = '  coil: { part_of: [plant, home], words: [], runs: { pipes-to-an-air-handling-unit: all } }\n'
TWO_EMITTERS = """  left: { element: emitter, part_of: home, with: [pipes, plant], words: [], runs: { early: all } }
  right: { element: emitter, part_of: home, with: [pipes, plant], words: [], runs: {} }
"""
MADE_ELEMENTS = {name: SimpleNamespace(id=name, data={'inputs': {}, **yaml.load(text, Loader=yaml.BaseLoader)}) for name, text in {
    'sums': "{ inputs: { Q: { unit: Wh, per: dp, from: [early.Q, shared-pipes.Q, rooms.Q, pipes-to-an-air-handling-unit.Q], take: one, meaning: x } }, outputs: [], equations: {} }",
    **{name: '{ outputs: [Q], equations: { Q: { unit: Wh } } }' for name in ('early', 'shared-pipes', 'rooms', 'pipes-to-an-air-handling-unit')},
}.items()}


class WordsLeftOut(unittest.TestCase):
    def test_a_generation_without_a_word_that_its_heaters_ask_for(self):
        def left(change):
            home = next(one for one in buildings() if one.name == 'pellet-boiler-and-sun-with-one-tank')
            home.things = {name: {**item, 'words': list(item.get('words') or [])} for name, item in home.things.items()}
            change(home.things)
            return ' '.join(home.words_left_out())
        self.assertEqual(left(lambda things: None), '')
        self.assertIn('tank: burns-wood is missing', left(lambda things: things['tank']['words'].remove('burns-wood')))
        self.assertIn('generation: heats-rooms is missing', left(lambda things: things['generation']['words'].remove('heats-rooms')))
        self.assertIn('for heating it has one of', left(lambda things: things['generation'].update(words_for={'hot-water': ['not-in-a-cascade']})))
        for word in ('makes-hot-water', 'heats-rooms'):
            self.assertIn(f'loop: {word} is missing', left(lambda things: things['loop']['words'].remove(word)))
        self.assertIn('generation: not-for-solar-air is missing', left(lambda things: things['building']['words'].remove('not-for-solar-air')))


@patch('follow.component_of', MADE_ELEMENTS.get)
class SameElement(unittest.TestCase):
    """Two sources of a list: when a later one adds an element, when it repeats one, and when nobody can say."""

    def takes(self, *things, order=None):
        building = Building('elements', yaml.load(ELEMENTS + ''.join(things), Loader=yaml.BaseLoader))
        item = MADE_ELEMENTS['sums'].data['inputs']['Q']
        with patch.dict(item, {'from': order or item['from']}):
            return next(found for label, _, found in building.links() if label == 'sums@plant.Q'), building.unclear

    def test_the_need_of_rooms_on_shared_pipes_counts_once(self):
        self.assertEqual(self.takes(PIPES), (['shared-pipes@pipes.Q'], []))
        self.assertEqual(self.takes(PIPES, order=['rooms.Q', 'shared-pipes.Q']), (['rooms@home.Q'], []))

    def test_pipes_of_an_air_unit_are_an_element_beside_the_rooms_that_they_are_part_of(self):
        self.assertEqual(self.takes(COIL), (['rooms@home.Q', 'pipes-to-an-air-handling-unit@coil.Q'], []))

    def test_pipes_of_an_air_unit_are_an_element_beside_the_generation(self):
        plant = COIL.replace('[plant, home]', 'plant')
        with patch.dict(MADE_ELEMENTS, {'rooms': MADE_ELEMENTS['rooms']}):
            text = yaml.load(ELEMENTS + plant, Loader=yaml.BaseLoader)
            text['things']['plant']['runs']['early'] = 'all'
            del text['things']['home']['runs']['rooms']
            building = Building('elements', text)
            self.assertEqual(next(found for label, _, found in building.links() if label == 'sums@plant.Q'), ['early@plant.Q', 'pipes-to-an-air-handling-unit@coil.Q'])

    def test_a_network_of_which_only_one_emitter_has_a_result_is_refused(self):
        found, unclear = self.takes(PIPES, TWO_EMITTERS, order=['early.Q', 'shared-pipes.Q'])
        self.assertEqual(found, ['early@left.Q'])
        self.assertEqual(len(unclear), 1)
        for name in ('early@left.Q', 'shared-pipes@pipes.Q', 'right'):
            self.assertIn(name, unclear[0])

    def test_a_network_of_which_every_emitter_has_a_result_counts_once(self):
        both = TWO_EMITTERS.replace('runs: {} }', 'runs: { early: all } }')
        self.assertEqual(self.takes(PIPES, both, order=['early.Q', 'shared-pipes.Q']), (['early@left.Q', 'early@right.Q'], []))

    def test_shared_pipes_of_which_only_one_home_has_a_result_are_refused(self):
        other = '  other: { part_of: building, with: [plant, pipes], words: [], runs: {} }\n'
        found, unclear = self.takes(PIPES.replace('with: home', 'with: [home, other]'), other, order=['rooms.Q', 'shared-pipes.Q'])
        self.assertEqual((found, len(unclear)), (['rooms@home.Q'], 1))

    def test_results_of_one_source_all_count(self):
        both = TWO_EMITTERS.replace('runs: {} }', 'runs: { early: all } }')
        self.assertEqual(len(self.takes(PIPES, both, order=['early.Q'])[0]), 2)


class Words(unittest.TestCase):
    """A word that a building does not say is not true, so a link that asks for it falls away without a sound. For a new pair of opposite words that hides a source."""

    def test_every_machine_that_cools_says_whether_it_is_for_a_water_loop(self):
        folder, pair = follow.ROOT, {'for-a-water-loop', 'not-for-a-water-loop'}
        read = lambda path: yaml.load(path.read_text(encoding='utf8'), Loader=getattr(yaml, 'CSafeLoader', yaml.SafeLoader))
        asked = set()
        for path in (folder / 'components').glob('*.yaml'):
            text = path.read_text(encoding='utf8')
            if 'not-for-a-water-loop' in text:
                data = read(path)
                for item in [*(data.get('inputs') or {}).values(), *(data.get('state') or {}).values()]:
                    if isinstance(only := item.get('only_with'), dict):
                        asked |= {link.split('.')[0] for link, words in only.items() if 'not-for-a-water-loop' in words}
        self.assertIn('heat-pump-in-an-hour', asked)
        silent = []
        for path in (folder / 'buildings').glob('*.yaml'):
            for name, thing in (read(path).get('things') or {}).items():
                if asked & set(thing.get('runs') or {}) and 'cools-rooms' in thing['words'] and not pair & set(thing['words']):
                    silent.append(f'{path.stem}: {name}')
        for path in (folder / 'year').glob('house*.json'):       # the machine of a known house stands in the list of its generation
            for name, words in (read(path).get('arrangements') or {}).items():
                if name != 'about' and 'cools-rooms' in words and not pair & set(words):
                    silent.append(f'{path.stem}: {name}')
        self.assertEqual(silent, [])


if __name__ == '__main__':
    unittest.main()
