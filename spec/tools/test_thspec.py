"""python3 -m unittest discover -s spec/tools"""
import random
import subprocess
import sys
import tempfile
import unittest
from fractions import Fraction
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import mpmath
import yaml

import samples
import vectors
from chain import broken_links
from check import arranged, arrangement_faults, broken_properties, change, cut_texts, circles, conventional, flat, how_often, in_words, joins, notation, options, serving, settled_gaps, times
from compare import at_a_limit
from doubts import Effects, doubt_faults, measured_for, pages, question_faults
from option_effects import changed
from mutate import Replayed, comparisons, mutants, notices
from fast import root
from thspec import ROOT, Component, Scope, SpecError, SpecFault, divided, evaluate, extreme, find_root, parse_unit, read_yaml, real, same, serves, unit_of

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
FLOATS = {**GIVEN, 'U': [0.1, 0.3]}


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


class Conventional(unittest.TestCase):
    def test_an_input_with_a_conventional_value_must_say_so(self):
        def faults(meaning):
            return conventional(SimpleNamespace(id='solar-loop', data={'inputs': {name: {'meaning': meaning} for name in ('UA_hx', 'alpha_p', 'I_sr_min')}}))
        self.assertEqual(len(faults('share of the power of the pump')), 3)
        self.assertEqual(len(faults('share of the power of the pump, 0.5 by convention (Table 292)')), 2)


class SettledGaps(unittest.TestCase):
    def test_a_gap_that_calls_itself_settled_is_a_fault(self):
        def faults(kind, status):
            return settled_gaps(SimpleNamespace(id='toy', data={'readings': {'which-one': {'kind': kind, 'status': status}}}))
        for status in ('The text itself settles it. No official answer known.', 'Settled by p. 12.'):
            self.assertEqual(len(faults('gap', status)), 1)
            self.assertEqual(faults('wording', status), [])
        for status in ('No official answer known.', 'Settled in part by FAQ RE2020 006.', 'The text does not settle it.'):
            self.assertEqual(faults('gap', status), [])


class Cases(unittest.TestCase):
    def test_a_choice_that_looks_like_a_number_stays_a_word(self):
        self.assertEqual(vectors.plain('44', {'unit': 'choice'}), '44')
        self.assertEqual(vectors.plain(['1.50', '2'], {'unit': 'm'}), [1.5, 2])

    def test_a_refusal_must_be_announced_by_the_name_of_the_case(self):
        self.assertFalse(vectors.said('spring-day', True))
        self.assertTrue(vectors.said('refused-negative-wind', True))

    def test_a_case_is_run_in_ordinary_floats_too(self):
        good = {'H': [1, 6], 'total': 17.5, 'rise': 100 / 20.5}

        def faults(expect, **given):
            return vectors.in_floats(toy(), {'absolute': 1e-9, 'cases': [{'id': 'one', 'given': {**FLOATS, **given}, 'expect': expect}]})
        self.assertEqual(faults(good), [])
        self.assertEqual(faults('refused', P=-1), [])
        self.assertIn('one: total: expected 18, in floats 17.5', faults({**good, 'total': 18}))
        self.assertEqual(faults('refused'), ['one: expected refused, in floats a result'])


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


class Balances(unittest.TestCase):
    def balance(self, zero, solvable='P >= 0', direction='falls'):
        return toy(a=("zero: 'P - loss(total, rise)', between: [0 * P / g, P / g], because: one",
                      f"zero: '{zero}', between: [0 * P / g, P / g], direction: {direction}, solvable: {solvable}, because: one"))

    def in_floats(self, component, given=FLOATS):
        return vectors.in_floats(component, {'cases': [{'id': 'x', 'given': given, 'expect': {}}]})

    def test_the_condition_is_checked_before_the_search(self):
        component = self.balance('P - loss(total, rise)', solvable='P > 2 * P')
        self.assertEqual(component.check(), [])
        with self.assertRaisesRegex(SpecError, 'no solution'):
            component.run(GIVEN)

    def test_a_solution_can_lie_on_an_end(self):
        self.assertEqual(self.balance('P - loss(total, rise)').run({**GIVEN, 'P': 0})['rise'], 0)
        self.assertEqual(self.balance('P - g * rise').run(GIVEN)['rise'], Fraction(100, 3))

    def test_a_promise_that_does_not_hold_is_a_fault_and_no_refusal(self):
        for component in (self.balance('P + g * rise'), self.balance('P - loss(total, rise)', direction='rises')):
            with self.assertRaises(SpecFault):
                component.run(GIVEN)

    def test_ordinary_floats_take_the_end_too(self):
        self.assertEqual(root(lambda x: x - 1 + 1e-17, 1.0, 2.0, 1), 1.0)
        self.assertEqual(root(lambda x: x + 1e-16, 0.0, 2.0, 1), 0.0)
        self.assertEqual(root(lambda x: 2 - x + 1e-16, 0.0, 2.0, -1), 2.0)
        with self.assertRaises(ValueError):
            root(lambda x: x + 1, 0.0, 2.0)

    def test_wrong_words_and_units(self):
        self.assertTrue(any('rises or falls' in f for f in self.balance('P - loss(total, rise)', direction='up').check()))
        self.assertTrue(self.balance('P - loss(total, rise)', solvable='P > g').check())


class Refusals(unittest.TestCase):
    def test_an_operation_without_a_result_is_a_refusal(self):
        for formula in ('1 / (x - 1)', 'log(x - 1)', 'log(x - 2)', 'sqrt(x - 2)', 'asin(x + 1)', '(x - 1) ** (-1)'):
            with self.assertRaises(SpecError, msg=formula):
                evaluate(formula, {'x': Fraction(1)}, Scope())

    def test_only_what_is_evaluated_counts(self):
        self.assertEqual(evaluate('0 if x == 1 else 1 / (x - 1)', {'x': Fraction(1)}, Scope()), 0)
        self.assertTrue(evaluate('x == 1 or 1 / (x - 1) > 0', {'x': Fraction(1)}, Scope()))
        self.assertFalse(evaluate('x > 1 and 1 / (x - 1) > 0', {'x': Fraction(1)}, Scope()))

    def test_an_empty_cell_and_a_row_that_is_not_there(self):
        for old, new in (("heavy: '2.5'", "heavy: ''"), (", heavy: '2.5'", '')):
            with self.assertRaises(SpecError):
                toy(a=(old, new)).run(GIVEN)

    def test_a_property_without_a_value_is_a_fault(self):
        with self.assertRaises(SpecFault):
            broken_properties(toy(a=("zero: 'P - (total + g) * rise'", "zero: 'P / (total - total)'")), GIVEN)


class Distinct(unittest.TestCase):
    RULE = ('{ require: P >= 0,', '{ require: "distinct(A)", because: x }, { require: P >= 0,')

    def test_a_repeated_value_is_refused_exactly_and_in_floats(self):
        component = toy(a=self.RULE)
        self.assertEqual(component.check(), [])
        component.run(GIVEN)
        component.run({**GIVEN, 'U': [], 'A': []})
        with self.assertRaises(SpecError):
            component.run({**GIVEN, 'A': [10, 10]})
        case = {'id': 'refused-twice', 'given': {**FLOATS, 'A': [10, 10]}, 'expect': 'refused'}
        self.assertEqual(vectors.in_floats(component, {'cases': [case]}), [])

    def test_it_takes_the_name_of_one_whole_list(self):
        for rule in ('distinct(P)', 'distinct(A + A)', 'distinct(A, U)'):
            self.assertTrue(toy(a=(self.RULE[0], self.RULE[1].replace('distinct(A)', rule))).check(), rule)


class Notation(unittest.TestCase):
    """What a component does not say is missing, what it says wrongly is a fault."""
    def reading(self, option, chosen='{ says: x }'):
        return toy(a=('outputs: [H', f'readings: {{ r: {{ chosen: a, options: {{ a: {chosen}, b: {option} }} }} }}\noutputs: [H'))

    def test_an_option_without_a_formula_names_its_effect(self):
        written = '{ says: x, sets: { H: U * A } }'
        for option, chosen, faults, missing in (
                ('{ says: y }', '{ says: x }', 0, 1), ('{ says: y }', written, 0, 1), ('{ says: y, effect: none }', '{ says: x }', 0, 0),
                ('{ says: y, effect: as-printed }', written, 0, 0), ('{ says: y, effect: as-printed }', '{ says: x }', 1, 0),
                ('{ says: y, effect: odd }', '{ says: x }', 1, 0), ('{ says: y, effect: elsewhere }', '{ says: x }', 0, 1),
                ('{ says: y, effect: elsewhere, in: caller }', '{ says: x }', 0, 0), ('{ says: y, effect: elsewhere, in: nowhere }', '{ says: x }', 1, 0),
                ('{ says: y, effect: none, in: caller }', '{ says: x }', 1, 0), ('{ says: y, effect: none, sets: { H: U * A } }', '{ says: x }', 1, 0),
                ('{ says: y, sets: { H: U * A }, with: { nowhere: { r: a } } }', '{ says: x }', 1, 0),
                ('{ says: y, sets: { H: U * A }, with: { group-exchanges: { sign-of-the-cold-sky: signed } } }', '{ says: x }', 0, 0)):
            found = options(self.reading(option, chosen))
            self.assertEqual([len(part) for part in found], [faults, missing], (option, found))

    def test_states_say_when_and_how_they_start(self):
        for fields, faults, missing in (
                ('', 0, 1), ("initial: '0'", 0, 1), ("initial: { is: '0' }", 0, 0), ('initial: { is: first_power }, step: day', 0, 0),
                ('initial: { is: P }', 0, 0), ('initial: { is: U }', 1, 0), ('initial: { is: 3 W }', 1, 0), ("initial: { is: '0' }, step: week", 1, 0)):
            component = toy(a=('tables: { T:', f"state: {{ P_1: {{ unit: W, meaning: x{', ' if fields else ''}{fields} }} }}\ntables: {{ T:"),
                            b=('because: one }', 'direction: falls, solvable: P >= 0, because: one }'))
            self.assertEqual([len(part) for part in times(component)], [faults, missing], fields)

    def test_a_list_over_time_starts_empty_and_has_an_index(self):
        balance = ('because: one }', 'direction: falls, solvable: P >= 0, because: one }')
        for initial, fault in (('', ''), (', initial: { is: [], because: x }', ''), (', initial: The list is empty', 'starts empty'), (', initial: { is: 0 }', 'starts empty')):
            state = f"state: {{ past: {{ unit: W, per: ago, meaning: x{initial} }} }}\ntables: {{ T:"
            self.said(times(toy(a=('tables: { T:', state), b=balance, c=('indexes: {', 'indexes: { ago: { window: [-9, -1] },'))), fault)
        nowhere = ('  P: { unit: W, meaning: x }', '  P: { unit: W, per: nowhere, meaning: x }')
        self.said(times(toy(a=nowhere, b=balance)), 'is not in indexes')

    def test_a_balance_names_its_direction_and_condition(self):
        self.assertEqual([len(part) for part in times(toy())], [0, 2])

    def test_a_link_between_different_lists_says_how(self):
        link = 'from: air-entering-a-group.q_entering'
        for collect, faults, missing in (('', 0, 1), (', collect: { sum: flow }', 0, 0), (', collect: { own: flow }', 0, 0),
                                         (', collect: { own: wall }', 1, 1), (', collect: { mean: flow }', 1, 0)):
            component = toy(a=('P: { unit: W, meaning: x }', f'P: {{ unit: W, {link}{collect}, meaning: x }}'))
            self.assertEqual([len(part) for part in joins(component)], [faults, missing], collect)

    def said(self, found, fault='', missing=''):
        """At most one fault and one missing text, which contain these words."""
        for texts, words in zip(found, (fault, missing)):
            self.assertEqual(len(texts), bool(words), texts)
            self.assertIn(words, ''.join(texts))

    def test_several_sources_say_whether_one_or_all_count(self):
        two, one = 'from: [heat-of-several-heaters.Q_fou_tot, gas-radiator.Q_fou]', 'from: gas-radiator.Q_fou'
        for link, fault, missing in ((two, '', 'several sources and no take'), (f'{two}, take: one', '', ''), (f'{two}, take: some', 'take is one of one, all', ''),
                                     (f'{one}, take: one', 'for several sources', ''), (f'{two}, take: all', 'cannot take all sources without a sum', '')):
            self.said(joins(toy(a=('P: { unit: W, meaning: x }', f'P: {{ unit: W, {link}, meaning: x }}'))), fault, missing)

    def test_all_sources_fill_a_list_or_are_added(self):
        def taken(name, fields):
            old = {'P': 'P: { unit: W, meaning: x }', 'A': 'A: { unit: m**2, per: wall, meaning: x }'}[name]
            return joins(toy(a=(old, old.replace('meaning', f'{fields}, meaning'))))[0]
        two = 'from: [tank-draw.V_p, tank-draw-with-a-separate-backup.V_p], take: all'
        self.assertEqual(taken('P', f'{two}, collect: {{ sum: run }}'), [])
        self.assertFalse([text for text in taken('A', two) if 'take' in text])

    def test_only_what_has_runs_can_be_added_over_them(self):
        for source, fault in (('tank-draw.V_p', ''), ('gas-radiator.Q_fou', 'has no runs to add up')):
            self.said(joins(toy(a=('P: { unit: W, meaning: x }', f'P: {{ unit: W, from: {source}, collect: {{ sum: run }}, meaning: x }}'))), fault)

    def test_only_a_state_is_of_an_earlier_hour_but_an_input_can_be_of_an_earlier_run(self):
        balance = ('because: one }', 'direction: falls, solvable: P >= 0, because: one }')
        for step, fault in (('run', ''), ("run, initial: { is: '0' }", ''), ('hour', 'is a state'), ('day', 'is a state')):
            self.said(times(toy(a=('P: { unit: W, meaning: x }', f'P: {{ unit: W, step: {step}, meaning: x }}'), b=balance)), fault)
        self.said(times(toy(a=('P: { unit: W, meaning: x }', 'P: { unit: W, step: run, initial: {}, meaning: x }'), b=balance)), missing='no initial value')

    def test_sources_in_a_component_with_runs_say_which_run_they_serve(self):
        two = 'from: [combustion-boiler.Q_fou_ch, combustion-boiler.Q_fou_ecs], take: one'
        for fields, fault, missing in ((two, '', 'no serves'), (f'{two}, serves: {{}}', '', ''), ('from: gas-radiator.Q_fou', '', ''),
                                       (f'{two}, serves: {{ combustion-boiler.Q_fou_ch: heating, combustion-boiler.Q_fou_ecs: hot-water }}', '', ''),
                                       (f'{two}, serves: {{ combustion-boiler: heating }}', 'is not in `from`', ''), (f'{two}, serves: heating', 'for each source', ''),
                                       (f'{two}, serves: {{ combustion-boiler.Q_fou_ch: cooling }}', 'the runs are heating, hot-water', ''),
                                       (f'{two}, serves: {{ combustion-boiler.Q_fou_ch: [heating, hot-water] }}', 'leave it out', ''),
                                       ('from: tank-draw.V_p, run: same, serves: { tank-draw.V_p: heating }', 'has no run heating', ''),
                                       ('from: tank-draw.V_p, run: same, names: { heating: draw-1, hot-water: draw-2 }, serves: {}', '', ''),
                                       ('from: tank-draw.V_p, run: same, names: { heating: draw-9 }, serves: { tank-draw.V_p: heating }', 'has no run draw-9', ''),
                                       ('from: tank-draw.V_p, run: same, names: { rooms: draw-1, heating: draw-1 }, serves: { tank-draw.V_p: heating }', 'and not rooms', ''),
                                       ('from: tank-draw.V_p, run: same, names: { heating: draw-1, hot-water: draw-1 }, serves: { tank-draw.V_p: heating }', 'no source with run: same serves hot-water', ''),
                                       ('from: tank-draw.V_p, run: draw-1, names: { heating: draw-1 }', 'names belongs to run: same', '')):
            with self.subTest(fields):
                changed = {'a': ('P: { unit: W, meaning: x }', f'P: {{ unit: W, {fields}, meaning: x }}')}
                self.said(serving(toy(**changed, b=('outputs: [H', 'runs: { heating: { meaning: x }, hot-water: { meaning: x } }\noutputs: [H'))), fault, missing)
                if 'no serves' in missing:
                    self.said(serving(toy(**changed)))

    def test_energy_that_a_component_calculates_has_a_from(self):
        for fields, fault in (("meaning: 'heat. It is Q_fou of joule-generator'", 'names joule-generator as the source'),
                              ("meaning: 'heat, with that of joule-generator if it runs'", 'names joule-generator as the source'),
                              ("from: joule-generator.Q_fou, meaning: 'heat. It is Q_fou of joule-generator'", ''),
                              ("meaning: 'power that the project gives, the same number as P_pompes_captage of heat-pump-source-pumps'", ''), ('meaning: power that the project gives', '')):
            with self.subTest(fields):
                self.said(in_words(toy(a=('P: { unit: W, meaning: x }', f'P: {{ unit: W, {fields} }}'))), fault)

    def test_a_link_that_holds_in_some_arrangements_says_so_in_a_known_word(self):
        one, text = 'from: tank-totals.phi_vc_sto', 'meaning: x'
        for fields, meaning, fault, missing in (
                (one, text, '', ''), (f'{one}, only_with: main-heater', text, '', ''), (f'{one}, only_with: [main-heater, one-group]', text, '', ''),
                (f'{one}, only_with: {{ tank-totals.phi_vc_sto: main-heater }}', text, '', ''), (f'{one}, only_with: main-heating', text, 'main-heating is not in arrangements.yaml', ''),
                (f'{one}, only_with: {{ tank-totals: main-heater }}', text, 'tank-totals is not in `from`', ''), ('only_with: main-heater', text, 'has no `from`', ''),
                ('from: heat-pump-in-an-hour.Q_cons, run: { heat-pump-in-an-hour: { heating: rooms-only, hot-water: [makes-hot-water, main-heater] } }', text, '', ''),
                ('from: heat-pump-in-an-hour.Q_cons, run: { heat-pump-in-an-hour: { heating: rooms } }', text, 'run: rooms is not in arrangements.yaml', ''),
                (f'{one}, only_with: {{}}', text, 'leave it out', ''), (f'{one}, only_with: []', text, 'a word, or a list', ''),
                (one, "meaning: 'heat. The link holds for a tank in a home'", '', 'neither only_with nor serves'), (one, "meaning: 'heat. The link is that of a tank for hot water only'", '', 'neither only_with nor serves'),
                ('from: default-heating-of-a-home.P', "meaning: 'heat. The link holds for a home delivered without heating'", '', '')):
            with self.subTest(fields, meaning=meaning):
                self.said(arranged(toy(a=('P: { unit: W, meaning: x }', f'P: {{ unit: W, {fields}, {meaning} }}'))), fault, missing)
        self.assertEqual(arrangement_faults(), [])

    def test_nothing_waits_for_the_end_of_the_year_but_the_end_of_the_year(self):
        for often, source, fault in (('hour', 'cep-of-a-building.SREF', 'too late for a component that runs hour'), ('once', 'cep-of-a-building.SREF', 'too late'),
                                     ('year-end', 'cep-of-a-building.SREF', ''), ('hour', 'reference-area.SREF', '')):
            component = toy(a=('P: { unit: W, meaning: x }', f'P: {{ unit: W, from: {source}, meaning: x }}'), b=('outputs: [H', f'how_often: {{ is: {often}, because: Ours. x }}\noutputs: [H'))
            self.said(circles(component), fault)

    def test_a_source_serves_every_run_unless_it_is_named(self):
        item = {'serves': {'pipes': 'heating', 'tank.Q_1': ['draw-1', 'draw-2']}}
        for source, output, run, found in (('pipes', 'Q', 'heating', True), ('pipes', 'Q', 'hot-water', False), ('pipes', 'other', 'hot-water', True),
                                           ('tank', 'Q_1', 'draw-2', True), ('tank', 'Q_1', 'base', False), ('boiler', 'Q', 'base', True)):
            self.assertEqual(serves(item, 'Q', source, output, run), found, (source, output, run))
        self.assertTrue(serves({}, 'Q', 'pipes', 'Q', 'hot-water'))

    def test_a_component_says_how_often_it_runs(self):
        for item, fault, missing in (
                (None, '', 'toy: no how_often'), ('hour', '`is` is one of once, hour', ''), ('{ is: week }', '`is` is one of once, hour', ''), ('{ is: hour }', '', ''),
                ('{ is: day }', '', 'no page and no reason'), ('{ is: day, page: 1 }', '', ''), ('{ is: day, because: Ours. x }', '', ''),
                ('{ is: day, because: x }', 'starts with "Ours"', ''), ('{ is: day, page: 1, when: x }', 'only is, by, page and because', '')):
            self.said(how_often(toy(a=('outputs: [H', f'how_often: {item}\noutputs: [H')) if item else toy()), fault, missing)

    def test_a_component_that_another_one_runs_names_it(self):
        for item, fault, missing in (('is: called', '', 'not `by` which component'), ('is: called, by: zone-air-balance', '', ''), ('is: called, by: caller', '', ''), ('is: called, by: nowhere', 'no other component nowhere', ''),
                                     ('is: called, by: toy', 'no other component toy', ''), ('is: hour, by: zone-air-balance', '`by` belongs to called', '')):
            self.said(how_often(toy(a=('outputs: [H', f'how_often: {{ {item}, because: Ours. x }}\noutputs: [H'))), fault, missing)


def reading(chosen='a', **doubt):
    options = {'a': {'says': 'one'}, 'b': {'says': 'two', 'effect': 'as-printed'}, 'c': {'says': 'the same', 'effect': 'none'}}
    given = {'level': 'high', 'sign': 'conflict', 'would_choose': 'b', 'against': 'Page 1 says two.', **doubt}
    return {'question': 'One or two?', 'options': options, 'chosen': chosen, 'doubt': {k: v for k, v in given.items() if v is not None}}


class Doubts(unittest.TestCase):
    """Each rule about `doubt` and questions.yaml, with an error that it must see."""
    QUESTION = {'question': 'One or two?', 'answers': {'one': 'One.', 'two': 'Two.'}, 'follows': 'one',
                'members': {'x.r': {'one': 'a', 'two': 'b'}, 'y.r': {'one': 'a', 'two': 'b'}}}

    def one_fault(self, faults, words):
        self.assertEqual(len(faults), 1, faults)
        self.assertIn(words, faults[0])

    def test_a_doubt_names_a_level_a_sign_an_option_and_evidence(self):
        self.assertEqual(doubt_faults('x', {'r': reading()}), [])
        for change, words in (({'level': 'medium'}, 'has the level high'), ({'sign': 'feeling'}, 'the sign is one of'), ({'sign': 'outvoted'}, 'has the level medium'),
                              ({'would_choose': 'z'}, 'there is no option z'), ({'would_choose': 'a'}, 'chosen already'), ({'would_choose': 'c'}, 'the same results'),
                              ({'against': ' '}, 'names the evidence'), ({'against': None}, 'nothing else'), ({'percent': '60'}, 'nothing else')):
            self.one_fault(doubt_faults('x', {'r': reading(**change)}), words)
        self.one_fault(doubt_faults('x', {'r': {**reading(), 'doubt': 'high'}}), 'nothing else')

    def test_check_looks_at_the_doubts_of_a_component(self):
        component = toy()
        component.readings = {'r': reading(level='medium')}
        self.assertTrue(any('has the level high' in fault for fault in notation(component)[0]))

    def questions(self, members=None, readings=None, **changes):
        item = {**self.QUESTION, **changes, 'members': {**self.QUESTION['members'], **(members or {})}}
        return question_faults({'q': item}, readings or {'x': {'r': reading()}, 'y': {'r': reading()}})

    def test_a_question_refuses_a_member_that_does_not_exist(self):
        self.assertEqual(self.questions(), [])
        self.one_fault(self.questions({'z.r': {'one': 'a'}}), 'there is no reading z.r')
        self.one_fault(self.questions({'x.s': {'one': 'a'}}), 'there is no reading x.s')
        self.one_fault(self.questions({'y.r': {'one': 'a', 'two': 'z'}}), 'there is no option z')
        self.one_fault(self.questions({'y.r': {'one': 'a', 'three': 'b'}}), 'there is no answer three')

    def test_a_member_that_chooses_otherwise_needs_a_reason(self):
        changed = {'x': {'r': reading()}, 'y': {'r': reading(chosen='b')}}
        self.one_fault(self.questions(readings=changed), 'change them together')
        self.one_fault(self.questions({'y.r': {'one': 'a', 'two': 'b', 'otherwise': ' '}}, changed), 'change them together')
        self.assertEqual(self.questions({'y.r': {'one': 'a', 'two': 'b', 'otherwise': 'Page 2 is about y.'}}, changed), [])
        self.one_fault(self.questions({'y.r': {'one': 'a', 'otherwise': 'Page 2.'}}), 'leave out `otherwise`')

    def test_a_question_has_answers_and_members_and_shares_none(self):
        self.one_fault(self.questions(answers={'one': 'One.'}, members={'x.r': {'one': 'a'}, 'y.r': {'one': 'a'}}), 'needs two answers')
        self.assertTrue(any('and a member' in fault for fault in question_faults({'q': {**self.QUESTION, 'members': {}}}, {})))
        self.assertTrue(any('follows is one of its answers' in fault for fault in self.questions(follows='three')))
        self.one_fault(question_faults({'q': {'question': 'x'}}, {}), 'has question, answers, follows and members')
        two = {'q': self.QUESTION, 'p': self.QUESTION}
        self.assertEqual(sum('already' in fault for fault in question_faults(two, {'x': {'r': reading()}, 'y': {'r': reading()}})), 2)

    def test_the_page_tells_no_effect_from_not_measured_and_not_calculated(self):
        component = {'title': 'A thing', 'source': {'text': 'Annexe III to', 'section': '8.1'}, 'version': '0.0.2', 'readings': {'r': reading()}}
        component['readings']['r']['options']['d'] = {'says': 'four', 'effect': 'not-calculated'}
        data = {'about': 'a house', 'versions': {'x': '0.0.1'}, 'results': {'DH': {'base': 100}}, 'answers': {},
                'options': {'x.r=b': {'DH': {'base': 5}}}}
        words = lambda option, found: Effects({**data, 'options': found}, {'x': component}).of_option('x', 'r', option)
        self.assertEqual(words('b', {'x.r=b': {'DH': {'base': 5}}})[0], 0.05)
        self.assertIn('Measured with x 0.0.1, which has changed since', words('b', {'x.r=b': {'DH': {'base': 5}}})[1])
        self.assertEqual(words('b', {'x.r=b': {'DH': {'base': 'not-reached'}}})[0], 0)
        self.assertIn('never come', words('b', {'x.r=b': {'DH': {'base': 'not-reached'}}})[1])
        self.assertEqual(words('b', {'x.r=b': {'DH': {'base': 'no-result'}}})[0], None)
        self.assertIn('No change', words('b', {'x.r=b': {'DH': {'base': 0.0}}})[1])
        self.assertIn('never come', words('b', {'x.r=b': {'DH': {'base': 'not-used'}}})[1])
        self.assertIn('No change in DH. Another result of the year changes.', words('b', {'x.r=b': {'DH': {'base': 'other-result'}}})[1])
        self.assertIn('Not measured', words('b', {})[1])
        self.assertIn('Not calculated', words('d', {})[1])
        page = '\n'.join(pages({'x': component}, {}, data).values())
        self.assertIn('### 1. One or two?', page)
        self.assertIn('DH +5.00 on 100', page)

    def test_an_effect_is_that_of_the_result_that_the_option_changes(self):
        usual = ['Bbio_pts_annuel = 60.0', 'Bbio_pts = 60.0', 'B_Ch = 20.0']
        points = lambda *found: changed([*found], usual, 'Bbio_pts')
        self.assertEqual(points('Bbio_pts_annuel = 720.0', 'Bbio_pts = 60.0', 'B_Ch = 20.0'), 660)        # the points of the group alone (Eq. 2386)
        self.assertEqual(points('Bbio_pts_annuel = 60.0', 'Bbio_pts = 61.0', 'B_Ch = 20.0'), 1)
        self.assertEqual(points('Bbio_pts_annuel = 60.0', 'Bbio_pts = 60.0', 'B_Ch = 21.0'), 'other-result')
        self.assertEqual(points(*usual), 0)

    def test_the_first_table_has_the_largest_change_of_all_buildings_and_the_reasons_for_no_number(self):
        component = {'title': 'A thing', 'source': {'text': 'Annexe III to', 'section': '8.1'}, 'version': '0.0.1', 'readings': {k: reading() for k in 'rst'}}
        component['readings']['s']['options']['b'] = {'says': 'two', 'effect': 'elsewhere', 'in': 'caller'}
        one = {'about': 'a house', 'versions': {'x': '0.0.1'}, 'results': {'DH': {'base': 100}}, 'answers': {}, 'options': {'x.r=b': {'DH': {'base': 5}}}}
        two = {'about': 'an office', 'versions': {'x': '0.0.0'}, 'results': {'Cep-office': {'base': 50}}, 'answers': {}, 'options': {'x.r=b': {'Cep-office': {'base': -10}}}}
        page = '\n'.join(pages({'x': component}, {}, one, two).values())
        self.assertIn('| high | Cep of an office: −10 on 50 (−20 %) |', page)
        self.assertIn('1 of the 3 change a yearly result', page)
        self.assertIn('| 1 | No number: none of our buildings has this equipment', page)
        self.assertIn('| 1 | No number: it is about an input', page)
        self.assertIn('Measured with x 0.0.0, which has changed since', page)
        self.assertNotIn('changed since', '\n'.join(pages({'x': component}, {}, one).values()))
        self.assertEqual(measured_for({'x': component}, {}), ({f'x.{k}=b' for k in 'rst'}, set()))


class Replay(unittest.TestCase):
    """mutate.py calculates only what a planted error can reach. A whole calculation must give the same."""

    @staticmethod
    def result(component, given):
        try:
            return component.run(given)
        except (SpecError, SpecFault) as error:
            return type(error)

    def test_a_replayed_run_and_check_are_those_of_a_fresh_component(self):
        for name in ('tank-draw', 'solar-loop', 'group-windows', 'cooling-lump-sum'):
            original = Replayed(Component.load(name).data)
            given = [samples.of(name).draw(random.Random(seed)) for seed in range(4)]
            for _, label, changed in random.Random(name).sample(list(mutants(original)), 25):
                fresh = Component(changed.data)
                self.assertEqual(changed.check(), fresh.check(), label)
                for values in given if not fresh.check() else []:
                    self.assertEqual(self.result(changed, values), self.result(fresh, values), label)

    def test_what_an_error_does_not_reach_is_not_calculated_again(self):
        original = Replayed(Component.load('tank-draw').data)
        given = samples.of('tank-draw').draw(random.Random(1))
        original.run(given)
        same = Replayed(original.data, original)
        same.run(given)
        self.assertEqual((same.now.keys(), same.reached), ({'end'}, set()))


    def test_several_processes_find_what_one_finds(self):
        tool = str(Path(__file__).with_name('mutate.py'))
        one, three = (subprocess.run([sys.executable, tool, 'tank-draw', '--jobs', n], capture_output=True, text=True, check=True).stdout for n in '13')
        self.assertIn('total', one)
        self.assertEqual(one, three)


class Faster(unittest.TestCase):
    """What saves time must not change a digit."""

    def test_both_loaders_read_the_same(self):
        def kinds(value):
            return [(k, kinds(v)) for k, v in value.items()] if isinstance(value, dict) else [kinds(v) for v in value] if isinstance(value, list) else value
        for name in ('tank-draw', 'noise-class-of-a-window', 'solar-loop'):
            path = ROOT / 'components' / f'{name}.yaml'
            self.assertEqual(kinds(yaml.load(path.read_text(encoding='utf8'), Loader=yaml.BaseLoader)), kinds(read_yaml(path)))

    def test_a_component_beside_is_read_again_when_its_file_changes(self):
        with tempfile.TemporaryDirectory() as folder, patch('thspec.ROOT', Path(folder)):
            path = Path(folder) / 'components' / 'toy.yaml'
            path.parent.mkdir()
            path.write_text(TEXT)
            first = Component.beside('toy')
            self.assertIs(first, Component.beside('toy'))
            path.write_text(TEXT.replace('version: 0.0.0', 'version: 0.0.10'))
            self.assertEqual(Component.beside('toy').data['version'], '0.0.10')

    def test_a_moved_run_is_that_of_a_whole_calculation(self):
        for name in ('tank-draw', 'zone-air-balance', 'group-windows', 'heat-pump-at-full-load', 'window-opening'):
            component, rng, done = Component.load(name), random.Random(name), 0
            while done < 3:
                given = samples.of(name).draw(rng)
                try:
                    env = component.run(given)
                except SpecError:
                    continue
                done += 1
                for one in given:
                    if isinstance(flat(env[one] or [''])[0], str):
                        continue
                    other = {**{n: env[n] for n in given}, one: change(env[one], lambda v: v * Fraction(11, 10) + 1)}
                    try:
                        whole = component.run(other)
                    except (SpecError, SpecFault) as error:
                        with self.assertRaises(type(error)):
                            component.moved(other, None, env, [one])
                        continue
                    found = component.moved(other, None, env, [one])
                    self.assertEqual(whole.keys(), found.keys())
                    self.assertTrue(all(same(whole[n], found[n]) for n in whole), f'{name}: {one}')

    def test_the_decimal_of_a_fraction_and_the_largest_value(self):
        rng = random.Random(1)
        for _ in range(2000):
            a, b = rng.choice([1, -1]) * rng.getrandbits(rng.choice([3, 60, 210, 900])), 1 + rng.getrandbits(rng.choice([3, 60, 210, 900]))
            self.assertEqual(divided(a, b)._mpf_, (mpmath.mpf(a) / b)._mpf_)
            values = [rng.choice([Fraction(rng.randint(-9, 9), 7), Fraction(1, 3) + Fraction(rng.randint(-2, 2), 2 ** rng.choice([90, 198, 230])), mpmath.mpf(1) / 3]) for _ in range(4)]
            self.assertIs(extreme(values, True), max(values, key=real))
            self.assertIs(extreme(values, False), min(values, key=real))

    def test_several_processes_check_as_one_does(self):
        for tool in ('check.py', 'vectors.py'):
            command = [sys.executable, str(Path(__file__).with_name(tool)), 'tank-losses', 'lifts', 'reference-area', *(['--check'] if tool == 'vectors.py' else [])]
            one, three = (subprocess.run([*command, *more], capture_output=True, text=True, check=True).stdout for more in ([], ['--jobs', '3']))
            self.assertIn('lifts: ok', one)
            self.assertEqual(one, three)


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
        self.assertIsNone(self.fault({'from': 'toy', 'run': 'heating'}))
        self.assertIsNone(self.fault({'from': 'toy', 'collect': {'sum': 'run'}}, toy_text=runs))
        self.assertIn('adds them all up', self.fault({'from': 'toy', 'run': 'warm', 'collect': {'sum': 'run'}}, toy_text=runs))

    def test_the_same_run_is_that_of_the_service_in_a_component_without_runs(self):
        for runs, fault in (('heating: { meaning: x }, hot-water: { meaning: x }', None), ('cold: { meaning: x }, warm: { meaning: x }', 'no run with the name of one here')):
            found = self.fault({'from': 'toy', 'run': 'same'}, toy_text=TEXT + f'runs: {{ {runs} }}\n')
            self.assertIn(fault, found) if fault else self.assertIsNone(found)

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
