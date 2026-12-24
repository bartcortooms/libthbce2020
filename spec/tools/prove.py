"""Ask Z3 whether what the tests show for samples holds for ALL allowed inputs: python3 spec/tools/prove.py [component ...]

    PYTHONPATH=<folder with z3> python3 spec/tools/prove.py season-of-the-day --list
    ... --all --jobs 2 --limit 180 --out FILE      every component, at most 180 s each, the answers as lines of JSON in FILE

It needs the package z3-solver, which no other tool here needs, and stops with a sentence if that is missing.

Three groups of questions about each component:
  input       an allowed input exists
  operation   every division, root, logarithm, arc function, power and row of a table that a run can meet has a result
  balance     a value found by a balance has one: the balance goes through zero between its ends
  branch      an allowed input reaches each branch: an example, or a condition on the value itself refuses it, or it is never reached
  limit       no case is left that holds only where two sides are equal: the trace of a gap between < and <=
  rule        each condition of `domain` refuses something that the others allow
  option      each option of a reading allows some input
  when        the condition of each property is true for some allowed input
  property    each property of the component

What "proved" means, and what it does not:
  - EXACT REAL NUMBERS. A program calculates with floating-point numbers: rounding is outside every proof here.
  - Lists have a length of 1 to 3, or up to the length that the component needs if that is at most 12, as a table with five rows does.
    For `branch`, `option` and `when` also 0. Longer lists are not covered. `input` says that an allowed input with such lists exists:
    without one everything would be true, of nothing, so then no other question is asked.
  - The formulas as thspec.py reads them, not the printed text: a proof says nothing about whether a reading is right.
  - All options of the readings, in every combination, or else only the chosen ones: each answer says which.
  - exp, log, sin, powers with a fraction and floor are unknown functions with some true facts (sign, limits, monotony). So a proof holds
    for the real ones. A counterexample can be false, so each one is calculated again with thspec.py and counts only if it fails there.
  - Whatever is not translated or not decided in time is "not proved". It is never taken for proved.
"""
import argparse
import ast
import contextlib
import itertools
import json
import multiprocessing
import random
import sys
import time
from collections import Counter
from fractions import Fraction
from pathlib import Path

import mpmath

import samples
import thspec
from check import broken_properties
from thspec import REDUCE, ROOT, Component, SpecError, SpecFault, evaluate, formulas, names_in, parsed, rows_for

try:
    import z3
except ImportError:
    z3 = None

LONGEST, CAP = 3, 12         # elements in a list; a component that needs more rows than 3 gets as many as it needs, up to 12
MISSING = 'prove.py needs Z3, and it is not installed here. Nothing else in this specification needs it. See "Proofs" in PROCESS.md.'
QUICK, SLOW, TINY = 400, 4000, 250       # milliseconds for one question: with few definitions, with all of them, and for a helping fact


class NotTranslated(Exception):
    """A formula with something that has no translation. Everything that needs it is then not proved."""


# --- Values: a Fraction or a Z3 number; a bool or a Z3 condition; {word: condition} for a choice -------------------------------------
def num(x):
    if isinstance(x, Fraction):
        return z3.RealVal(f'{x.numerator}/{x.denominator}')
    if isinstance(x, (bool, dict)) or z3.is_bool(x):
        raise NotTranslated('a number expected')
    return x


def cond(x):
    if isinstance(x, bool):
        return z3.BoolVal(x)
    if isinstance(x, (Fraction, dict)) or not z3.is_bool(x):
        raise NotTranslated('a condition expected')
    return x


def every(items):
    found = []
    for x in items:
        if x is False:
            return False
        if x is not True:
            found.append(cond(x))
    return True if not found else found[0] if len(found) == 1 else z3.And(found)


def some(items):
    found = []
    for x in items:
        if x is True:
            return True
        if x is not False:
            found.append(cond(x))
    return False if not found else found[0] if len(found) == 1 else z3.Or(found)


def no(x):
    return not x if isinstance(x, bool) else z3.Not(cond(x))


def implies(a, b):
    return some([no(a), b])


def equal(a, b):
    if isinstance(a, dict) or isinstance(b, dict):
        if not (isinstance(a, dict) and isinstance(b, dict)):
            raise NotTranslated('a word beside a number')
        return some(every([a[w], b[w]]) for w in a if w in b)
    if isinstance(a, bool) or isinstance(b, bool) or not isinstance(a, Fraction) and z3.is_bool(a):
        return cond(a) == cond(b)
    return a == b if isinstance(a, Fraction) and isinstance(b, Fraction) else num(a) == num(b)


def either(test, a, b):
    """a if test else b."""
    if isinstance(test, bool):
        return a if test else b
    if isinstance(a, dict) and isinstance(b, dict):
        return {w: some([every([test, a.get(w, False)]), every([no(test), b.get(w, False)])]) for w in [*a, *(w for w in b if w not in a)]}
    if isinstance(a, bool) or not isinstance(a, (Fraction, dict)) and z3.is_bool(a):
        return z3.If(cond(test), cond(a), cond(b))
    if isinstance(a, Fraction) and isinstance(b, Fraction) and a == b:
        return a
    return z3.If(cond(test), num(a), num(b))


def compared(op, a, b):
    if isinstance(op, (ast.Eq, ast.NotEq)):
        same = equal(a, b)
        return same if isinstance(op, ast.Eq) else no(same)
    if not (isinstance(a, Fraction) and isinstance(b, Fraction)):
        a, b = num(a), num(b)
    return thspec.COMPARE[type(op)](a, b)


def product(a, b):
    if Fraction(0) in [x for x in (a, b) if isinstance(x, Fraction)]:
        return Fraction(0)
    if isinstance(a, Fraction) and isinstance(b, Fraction):
        return a * b
    if isinstance(a, Fraction) and a == 1:
        return b
    if isinstance(b, Fraction) and b == 1:
        return a
    return num(a) * num(b)


def plus(a, b, sign=1):
    if isinstance(a, Fraction) and isinstance(b, Fraction):
        return a + sign * b
    if isinstance(b, Fraction) and b == 0:
        return a
    if isinstance(a, Fraction) and a == 0 and sign == 1:
        return b
    return num(a) + num(b) if sign == 1 else num(a) - num(b)


# --- The functions that Z3 does not know: a new number for each argument, and only true facts about it -----------------------------
RISING = {'exp', 'log', 'atan', 'asin', 'sqrt', 'floor'}


class Unknowns:
    """One number for each function and argument, so that equal arguments give equal results."""

    def __init__(self):
        self.made, self.of = {}, {}

    def apply(self, kind, x, power=None):
        """The result of a function, for an argument in its range. `power` is the exponent of 'pow', a constant."""
        key = kind, power, num(x).get_id()
        if key not in self.made:
            y = z3.Real(f'{kind}{"" if power is None else power}!{len(self.made)}')
            self.made[key] = y, num(x)
            self.of[y.get_id()] = (kind, power, num(x), y, self.facts(kind, power, num(x), y))
        return self.made[key][0]

    @staticmethod
    def facts(kind, p, x, y):
        """Facts about one result, all true for the real function, each only where that function has a value."""
        If = z3.Implies
        if kind == 'exp':
            return [y > 0, y >= 1 + x, If(x <= 0, y <= 1), If(x < 0, y < 1), If(x == 0, y == 1), If(x < 1, y * (1 - x) <= 1), If(x > 0, y > 1 + x)]
        if kind == 'log':
            return [If(x > 0, y <= x - 1), If(x > 0, x * y >= x - 1), If(x > 1, y > 0), If(z3.And(x > 0, x < 1), y < 0), If(x == 1, y == 0)]
        if kind == 'sqrt':
            return [If(x >= 0, z3.And(y >= 0, y * y == x)), If(x > 0, y > 0)]
        if kind == 'pow':
            found = [If(x > 0, y > 0), If(x == 1, y == 1)]
            if p > 0:
                found += [If(x == 0, y == 0), If(x >= 1, y >= 1), If(z3.And(x >= 0, x <= 1), y <= 1)]
                found += [If(x >= 1, y >= x if p > 1 else y <= x), If(z3.And(x >= 0, x <= 1), y <= x if p > 1 else y >= x)]
                if p.denominator <= 3 and p.numerator <= 3:
                    found.append(If(x >= 0, times(y, p.denominator) == times(x, p.numerator)))
            else:
                found += [If(x >= 1, y <= 1), If(z3.And(x > 0, x <= 1), y >= 1)]
            return found
        if kind == 'floor':
            whole = [z3.Or(y >= c, y <= c - 1) for c in (-1, 0, 1, 2)]
            return [y <= x, x < y + 1, *whole]
        if kind in ('sin', 'cos'):
            found = [y <= 1, y >= -1]
            if kind == 'sin':
                found += [If(x >= 0, y <= x), If(x <= 0, y >= x), If(z3.And(x > 0, x < THREE), y > 0), If(z3.And(x < 0, x > -THREE), y < 0), If(x == 0, y == 0)]
            else:
                found += [2 * y >= 2 - x * x, If(z3.And(x > -THREE / 2, x < THREE / 2), y > 0), If(x == 0, y == 1)]
            return found
        if kind == 'tan':
            return [If(x == 0, y == 0), If(z3.And(x > 0, x < THREE / 2), y > x), If(z3.And(x < 0, x > -THREE / 2), y < x)]
        if kind == 'atan':
            return [y < FOUR / 2, y > -FOUR / 2, If(x > 0, z3.And(y > 0, y < x)), If(x < 0, z3.And(y < 0, y > x)), If(x == 0, y == 0)]
        if kind == 'asin':
            return [y <= FOUR / 2, y >= -FOUR / 2, If(z3.And(x >= 0, x <= 1), y >= x), If(z3.And(x <= 0, x >= -1), y <= x), If(x == 0, y == 0)]
        if kind == 'acos':
            return [y <= FOUR, y >= 0, If(z3.And(x > -1, x < 1), y > 0), If(x == 1, y == 0)]
        raise NotTranslated(kind)

    def between(self, found):
        """Facts about two results of one function: it rises or falls, and equal arguments give equal results."""
        facts = []
        for (kind, p, x, y, _), (kind2, p2, x2, y2, _) in itertools.combinations(found, 2):
            if kind == kind2 and p == p2:
                facts.append(z3.Implies(x == x2, y == y2))
                inside = {'log': z3.And(x > 0, x2 > 0), 'pow': z3.And(x > 0, x2 > 0), 'sqrt': z3.And(x >= 0, x2 >= 0),
                          'asin': z3.And(x >= -1, x <= 1, x2 >= -1, x2 <= 1)}.get(kind, z3.BoolVal(True))
                if kind == 'floor':
                    facts += [z3.Implies(x <= x2, y <= y2), z3.Implies(x2 <= x, y2 <= y), z3.Or(y == y2, y >= y2 + 1, y2 >= y + 1)]
                elif kind in RISING or kind == 'pow' and p > 0:
                    facts += [z3.Implies(z3.And(inside, x < x2), y < y2), z3.Implies(z3.And(inside, x2 < x), y2 < y)]
                elif kind == 'pow':
                    facts += [z3.Implies(z3.And(inside, x < x2), y > y2), z3.Implies(z3.And(inside, x2 < x), y2 > y)]
                if kind == 'exp':
                    facts.append(z3.Implies(x + x2 == 0, y * y2 == 1))
                elif kind == 'log':
                    facts.append(z3.Implies(z3.And(inside, x * x2 == 1), y + y2 == 0))
            elif {kind, kind2} == {'sin', 'cos'} and x.eq(x2):
                facts.append(y * y + y2 * y2 == 1)
            elif {kind, kind2} == {'exp', 'log'}:       # each undoes the other
                (power, risen), (of, back) = ((x, y), (x2, y2)) if kind == 'exp' else ((x2, y2), (x, y))
                facts += [z3.Implies(of == risen, back == power), z3.Implies(z3.And(of > 0, of < risen), back < power), z3.Implies(of > risen, back > power)]
        return facts

    def at_a_point(self, found, model):
        """What the functions really give at the arguments of a false counterexample, with a margin for the rounding."""
        facts = []
        for kind, p, x, y, _ in found:
            at = value_in(model, x)
            try:
                if kind == 'floor':
                    facts += [y == z3.ToReal(z3.Int(f'whole {y}')), z3.Implies(x == num(at), y == num(Fraction(at.numerator // at.denominator)))]
                    continue
                real = mpmath.mpf(at.numerator) / at.denominator
                got = mpmath.power(real, mpmath.mpf(p.numerator) / p.denominator) if kind == 'pow' else getattr(mpmath, kind)(real)
                if isinstance(got, mpmath.mpc) or not mpmath.isfinite(got) or abs(got) > mpmath.mpf(10) ** 30:
                    continue
            except (ValueError, ZeroDivisionError, OverflowError):
                continue
            margin = (abs(got) + mpmath.mpf(10) ** -30) * mpmath.mpf(10) ** -25
            low, high = (num(Fraction(mpmath.nstr(v, 40))) for v in (got - margin, got + margin))
            v = num(at)
            facts.append(z3.Implies(x == v, z3.And(y >= low, y <= high)))
            if kind == 'exp' or kind == 'atan':
                facts += [z3.Implies(x <= v, y <= high), z3.Implies(x >= v, y >= low)]
            elif kind in ('log', 'sqrt') or kind == 'pow' and p > 0:
                if at > 0:
                    facts += [z3.Implies(z3.And(x > 0, x <= v), y <= high), z3.Implies(x >= v, y >= low)]
            elif kind == 'pow' and at > 0:
                facts += [z3.Implies(z3.And(x > 0, x <= v), y >= low), z3.Implies(x >= v, y <= high)]
        return facts


THREE, FOUR = Fraction(314159265, 100000000), Fraction(314159266, 100000000)       # just below pi, and just above
if z3:
    THREE, FOUR = num(THREE), num(FOUR)


def constants_only(x):
    """Whether a value is a choice between constants, such as a row of a table."""
    return z3.is_app_of(x, z3.Z3_OP_ITE) and all(z3.is_rational_value(y) or constants_only(y) for y in x.children()[1:])


def times(x, n):
    result = x
    for _ in range(n - 1):
        result = result * x
    return result


def value_in(model, x):
    found = model.eval(x, model_completion=True)
    if z3.is_algebraic_value(found):
        found = found.approx(30)
    if not z3.is_rational_value(found):
        found = z3.simplify(found)
    if not z3.is_rational_value(found):
        raise NotTranslated('the model has no number here')
    return Fraction(found.numerator_as_long(), found.denominator_as_long())


# --- One formula ---------------------------------------------------------------------------------------------------------------------
class Part:
    """What the translation of a formula gives beside its value."""

    def __init__(self):
        self.facts, self.needs, self.branches, self.used, self.unknown = [], [], [], set(), {}
        # needs: (path, condition, text). branches: (place, path, tests of the path)

    def add(self, other):
        self.facts += other.facts
        self.needs += other.needs
        self.branches += other.branches
        self.used |= other.used
        self.unknown.update(other.unknown)


class Model:
    """A component as Z3 formulas, with the options as unknowns, or with the given ones."""

    def __init__(self, component, options=None, shortest=1, lengths=None):
        self.c, self.options, self.shortest, self.lengths = component, options, shortest, lengths or {}
        self.unknowns, self.quotients, self.pi = Unknowns(), {}, z3.Real('pi')
        self.pi_facts = [self.pi > num(Fraction('3.14159265358979323846')), self.pi < num(Fraction('3.14159265358979323847'))]
        data = component.data
        self.per = component.scope.per
        self.indexes = sorted({*self.per.values(), *(r['per'] for r in data.get('domain') or [] if r.get('per'))})
        self.there = {ix: [True] * shortest + [z3.Bool(f'{ix}#{i}') for i in range(shortest, self.longest(ix))] for ix in self.indexes}
        self.base = [implies(b, a) for row in self.there.values() for a, b in zip(row, row[1:])]
        self.pick = {}
        for key, reading in component.readings.items():
            if options is None and len(reading['options']) > 1:
                self.pick[key] = {o: z3.Bool(f'option {key}={o}') for o in reading['options']}
                self.base += self.one_of(self.pick[key])
            else:
                chosen = (options or {}).get(key, reading['chosen']) if options is not None else next(iter(reading['options']))
                self.pick[key] = {o: o == chosen for o in reading['options']}
        self.values = dict(component.constants)
        self.given = [n for s in ('inputs', 'state') for n in data.get(s) or {}]
        self.items = {n: i for s in ('inputs', 'state', 'equations') for n, i in (data.get(s) or {}).items()}
        for name, item in self.items.items():
            self.values[name] = self.new(name, item)
        self.words = [f for n in self.given for f in self.exactly(self.values[n])]
        self.defined, self.failed = {}, {}
        self.steps = [(name, item) if name else (None, item) for name, item in component.steps()]
        self.rules, position = [], 0
        for name, item in self.steps:
            if name:
                position += 1
            else:
                self.rules.append((position, item))
        self.place = {name: i for i, name in enumerate(n for n, _ in self.steps if n)}
        self.made, self.helped, self.reach = {}, {}, {}

    def longest(self, index):
        return self.lengths.get(index, LONGEST)

    @staticmethod
    def one_of(words):
        found = [w for w in words.values()]
        return [some(found), *(no(every([a, b])) for a, b in itertools.combinations(found, 2))]

    def exactly(self, value):
        return [f for v in (value if isinstance(value, list) else [value]) if isinstance(v, dict) for f in self.one_of(v)]

    def new(self, name, item, mark=''):
        def one(label):
            if item['unit'] == 'choice':
                return {w: z3.Bool(f'{label}={w}') for w in self.can_be(name, item)}
            return z3.Real(label)
        return [one(f'{name}{mark}[{i}]') for i in range(self.longest(item['per']))] if item.get('per') else one(name + mark)

    def can_be(self, name, item):
        """The words of `one_of`, and for an equation every other word that its formulas could give: thspec.py does not refuse one."""
        words = list(item['one_of'])
        if name in self.c.data['equations']:
            for text in [item['is'], *(o['sets'][name] for r in self.c.readings.values() for o in r['options'].values() if name in (o.get('sets') or {}))]:
                words += [n.value for n in ast.walk(parsed(text)) if isinstance(n, ast.Constant) and isinstance(n.value, str)]
                words += [w for n in names_in(text) if n in self.items and self.items[n]['unit'] == 'choice' for w in self.items[n]['one_of']]
        return list(dict.fromkeys(words))

    # The translation follows prepared() of thspec.py, case by case.
    def formula(self, text, values=None, row=None, start=(), label=''):
        """The value of a formula, and its Part. `row` says which element of an index is meant."""
        source, part, values = ' '.join(str(text).split()), Part(), values or self.values
        return self.walk(parsed(source).body, source, values, row or {}, list(start), [], part, label or source), part

    def walk(self, n, source, values, row, path, tests, part, label):
        def go(x, extra=(), more=()):
            return self.walk(x, source, values, row, [*path, *extra], [*tests, *more], part, label)

        def need(condition, what):
            if condition is not True and every(path) is not False:
                part.needs.append((every(path), condition, what))

        if isinstance(n, ast.Constant):
            if isinstance(n.value, bool):
                return n.value
            return {n.value: True} if isinstance(n.value, str) else thspec.literal(n, source)
        if isinstance(n, ast.Name):
            return self.name(n.id, values, row, part)
        if isinstance(n, ast.UnaryOp):
            inner = go(n.operand)
            return no(inner) if isinstance(n.op, ast.Not) else product(Fraction(-1), inner)
        if isinstance(n, ast.BinOp):
            a, b = go(n.left), go(n.right)
            if isinstance(n.op, ast.Mult):
                return product(a, b)
            if isinstance(n.op, (ast.Add, ast.Sub)):
                return plus(a, b, 1 if isinstance(n.op, ast.Add) else -1)
            if isinstance(n.op, ast.Div):
                need(no(equal(b, Fraction(0))), f'{ast.unparse(n)}: division by zero')
                return self.divided(a, b, part)
            if isinstance(n.right, ast.Name) and n.right.id in self.place and values[n.right.id] is self.values[n.right.id] and not self.per.get(n.right.id):
                b = self.one_of_a_few(n.right.id, b)
            return self.raised(a, b, need, part, ast.unparse(n))
        if isinstance(n, ast.IfExp):
            test = go(n.test)
            places = [(f'{label} :: {n.test.lineno}.{n.test.col_offset}', yes) for yes in (True, False)]
            for (place, yes), branch in zip(places, (n.body, n.orelse)):
                part.branches.append(((place, yes, ast.unparse(n.test), ast.unparse(branch)), every([*path, test if yes else no(test)]), [*tests, (n.test, dict(row), values, source)]))
            if isinstance(test, bool):
                return go(n.body if test else n.orelse)
            return either(test, go(n.body, [test], [(n.test, dict(row), values, source)]), go(n.orelse, [no(test)], [(n.test, dict(row), values, source)]))
        if isinstance(n, ast.BoolOp):
            found, conjunction = [], isinstance(n.op, ast.And)
            for item in n.values:
                found.append(go(item, [x if conjunction else no(x) for x in found]))
            return (every if conjunction else some)(found)
        if isinstance(n, ast.Compare):
            found, left = [], go(n.left)
            for op, item in zip(n.ops, n.comparators):
                right = go(item, found)
                found.append(compared(op, left, right))
                left = right
            return every(found)
        if isinstance(n, ast.Subscript):
            return self.entry(n, go, need)
        if isinstance(n, ast.Call):
            return self.call(n, go, need, source, values, row, path, tests, part, label)
        raise NotTranslated(ast.unparse(n))

    def name(self, name, values, row, part):
        if name not in values:
            raise NotTranslated(f'{name} is not known here')
        value = values[name]
        if name in self.items:
            part.used.add(name)
        if isinstance(value, list):
            if self.per.get(name) not in row:
                raise NotTranslated(f'{name} is a list')
            return value[row[self.per[name]]]
        return value

    def divided(self, a, b, part):
        if isinstance(b, Fraction):
            return Fraction(0) if b == 0 else product(a, 1 / b)
        if isinstance(a, Fraction) and a == 0:
            return a            # 0 / b is 0 wherever it has a result
        a = num(a)
        key = a.get_id(), b.get_id()
        if key not in self.quotients:
            q = z3.Real(f'quotient!{len(self.quotients)}')
            If, zero = z3.Implies, z3.RealVal(0)
            facts = [If(b != zero, q * b == a), If(z3.And(a >= 0, b > 0), q >= 0), If(z3.And(a > 0, b > 0), q > 0), If(z3.And(a <= 0, b > 0), q <= 0),
                     If(z3.And(b > 0, a <= b), q <= 1), If(z3.And(b > 0, a >= b), q >= 1), If(z3.And(b != 0, a == 0), q == 0), If(z3.And(a < 0, b > 0), q < 0),
                     If(z3.And(a >= 0, b < 0), q <= 0), If(z3.And(a <= 0, b < 0), q >= 0)]
            self.quotients[key] = q, facts, a, b
        q, facts, _, _ = self.quotients[key]
        part.facts += facts
        return q

    def unknown(self, kind, x, part, power=None):
        y = self.unknowns.apply(kind, x, power)
        part.unknown[y.get_id()] = found = self.unknowns.of[y.get_id()]
        part.facts += found[4]
        return y

    def one_of_a_few(self, name, value):
        """The formula of an exponent, if it only chooses between constants. Otherwise the exponent as it is."""
        found = None
        for test, text in self.written(name):
            one, part = self.formula(text)
            if part.needs or part.facts:
                return value
            found = one if found is None else either(test, one, found)
        return found if isinstance(found, Fraction) or constants_only(found) else value

    def raised(self, a, b, need, part, what):
        if not isinstance(b, Fraction) and constants_only(b):
            test, yes, no_ = b.children()
            yes, no_ = (Fraction(x.numerator_as_long(), x.denominator_as_long()) if z3.is_rational_value(x) else x for x in (yes, no_))
            return either(test, self.raised(a, yes, lambda c, w: need(implies(test, c), w), part, what), self.raised(a, no_, lambda c, w: need(implies(z3.Not(test), c), w), part, what))
        if isinstance(b, Fraction):
            if b.denominator == 1:
                p = int(b)
                if p < 0:
                    need(no(equal(a, Fraction(0))), f'{what}: division by zero')
                if isinstance(a, Fraction):
                    return a ** p if a or p >= 0 else Fraction(0)
                if p == 0:
                    return Fraction(1)
                return times(a, p) if p > 0 else self.divided(Fraction(1), times(a, -p), part)
            need(compared(ast.GtE() if b > 0 else ast.Gt(), a, Fraction(0)), f'{what}: a power without a real value')
            return self.unknown('pow', a, part, b)
        # an exponent that is not a constant: a negative base has a result only with a whole exponent, which is not looked at
        x, e = num(a), num(b)
        need(z3.Or(x > 0, z3.And(x == 0, e >= 0)), f'{what}: a power without a real value')
        key = 'power', x.get_id(), e.get_id()
        if key not in self.quotients:
            y, If = z3.Real(f'power!{len(self.quotients)}'), z3.Implies
            self.quotients[key] = y, [If(x > 0, y > 0), If(x == 1, y == 1), If(z3.And(x >= 0, e == 0), y == 1), If(z3.And(x >= 0, e == 1), y == x), If(z3.And(x == 0, e > 0), y == 0),
                                      If(z3.And(x >= 1, e >= 0), y >= 1), If(z3.And(x > 0, x <= 1, e >= 0), y <= 1), If(z3.And(x >= 1, e <= 0), y <= 1), If(z3.And(x > 0, x <= 1, e <= 0), y >= 1)], x, e
        part.facts += self.quotients[key][1]
        return self.quotients[key][0]

    def entry(self, n, go, need):
        name = n.value.id
        table = self.c.scope.tables[name]['values']
        keys = [go(k) for k in (n.slice.elts if isinstance(n.slice, ast.Tuple) else [n.slice])]

        def cells(table, keys):
            """[(condition, value)] of every cell that has a number."""
            if not keys:
                return [(True, Fraction(table))] if table and not isinstance(table, (dict, list)) else []
            key, found = keys[0], []
            for word, inner in table.items():
                if isinstance(key, dict):
                    test = key.get(word, False)
                else:
                    try:
                        number = Fraction(word)
                    except ValueError:
                        continue
                    test = equal(key, number) if str(number) == word else False
                if test is not False:
                    found += [(every([test, more]), value) for more, value in cells(inner, keys[1:])]
            return found
        found = [(test, value) for test, value in cells(table, keys) if test is not False]
        need(some(test for test, _ in found), f'{ast.unparse(n)}: a row or cell that is not there')
        if not found:
            return Fraction(0)
        result = found[-1][1]
        for test, value in reversed(found[:-1]):
            result = either(test, value, result)
        return result

    def call(self, n, go, need, source, values, row, path, tests, part, label):
        name = n.func.id
        if name == 'distinct':
            listed, there = values[n.args[0].id], self.there[self.per[n.args[0].id]]
            part.used.add(n.args[0].id)
            return every(implies(there[j], no(equal(listed[i], listed[j]))) for i, j in itertools.combinations(range(len(there)), 2))
        if name in REDUCE:
            there = self.there[n.args[0].id]
            if name == 'count':
                total = Fraction(0)
                for one in there:
                    total = plus(total, either(one, Fraction(1), Fraction(0)))
                return total
            found = [self.walk(n.args[1], source, values, {**row, n.args[0].id: i}, [*path, there[i]], tests, part, label) for i in range(len(there))]
            if name == 'sum_over':
                total = Fraction(0)
                for one, value in zip(there, found):
                    total = plus(total, either(one, value, Fraction(0)))
                return total
            need(there[0], f'{ast.unparse(n)}: no element')
            best = found[0]
            for one, value in zip(there[1:], found[1:]):
                best = either(every([one, compared(ast.Gt() if name == 'max_over' else ast.Lt(), value, best)]), value, best)
            return best
        args = [go(a) for a in n.args]
        if name in self.c.scope.functions:
            function = self.c.scope.functions[name]
            inner = {k: self.values[k] for k in function['constants']}
            inner.update(zip(function['of'], args))
            text = ' '.join(str(function['is']).split())
            return self.walk(parsed(text).body, text, inner, {}, path, tests, part, f'function {name}')
        if name in ('min', 'max'):
            best = args[0]
            for value in args[1:]:
                best = either(compared(ast.Gt() if name == 'max' else ast.Lt(), value, best), value, best)
            return best
        if name == 'abs':
            return either(compared(ast.Lt(), args[0], Fraction(0)), product(Fraction(-1), args[0]), args[0])
        if name == 'pi':
            part.facts += self.pi_facts
            return self.pi
        x = args[0]
        if name == 'floor' and isinstance(x, Fraction):
            return Fraction(x.numerator // x.denominator)
        if name == 'sqrt':
            need(compared(ast.GtE(), x, Fraction(0)), f'{ast.unparse(n)}: root of a negative number')
        elif name == 'log':
            need(compared(ast.Gt(), x, Fraction(0)), f'{ast.unparse(n)}: logarithm of zero or less')
        elif name in ('asin', 'acos'):
            need(every([compared(ast.GtE(), x, Fraction(-1)), compared(ast.LtE(), x, Fraction(1))]), f'{ast.unparse(n)}: outside -1 to 1')
        elif name == 'tan':
            need(no(equal(self.unknown('cos', x, part), Fraction(0))), f'{ast.unparse(n)}: no tangent')
        return self.unknown(name, x, part)

    # --- The equations and rules
    def written(self, name):
        """[(path, formula)] of an equation: as it stands, and as each option writes it. The reading that stands later counts."""
        item = self.c.data['equations'][name]
        found, later = [], []
        for key, reading in reversed(list(self.c.readings.items())):
            mine = [(self.pick[key][o], option['sets'][name]) for o, option in reading['options'].items() if name in (option.get('sets') or {})]
            found += [(every([test, *(no(x) for x in later)]), text) for test, text in mine]
            later += [test for test, _ in mine]
        found.append((every(no(x) for x in later), item.get('zero') or item['is']))
        found = [(test, text) for test, text in found if test is False or self.can(test)]
        return [(test, text) for test, text in found if test is not False]

    def can(self, test):
        """Whether some options of the readings make this true."""
        solver = z3.Solver()
        solver.add(*(cond(x) for x in self.base if x is not True), cond(test))
        return solver.check() != z3.unsat

    def replaced(self):
        """[(reading, option, name)] of every formula of an option that a later reading replaces, whatever is chosen."""
        found, readings = [], list(self.c.readings.items())
        for i, (key, reading) in enumerate(readings):
            for option, item in reading['options'].items():
                for name in item.get('sets') or {}:
                    later = [self.pick[k][o] for k, r in readings[i + 1:] for o, one in r['options'].items() if name in (one.get('sets') or {})]
                    if later and not self.can(every([self.pick[key][option], *(no(x) for x in later)])):
                        found.append((key, option, name))
        return found

    def equation(self, name, values=None, target=None):
        """The Part of an equation, and what it says of its value `target`. Kept, unless `values` differ."""
        if values is None and name in self.made:
            if isinstance(self.made[name], Exception):
                raise self.made[name]
            return self.made[name]
        kept, target = values is None, self.values[name] if target is None else target
        try:
            result = self.translated(name, values or self.values, target)
        except NotTranslated as error:
            if kept:
                self.made[name] = error
            raise
        if kept:
            self.made[name] = result
        return result

    def translated(self, name, values, target):
        item, part, says = self.c.data['equations'][name], Part(), []
        if 'zero' in item:
            return self.balance(name, item, values, target)
        rows = range(self.longest(item['per'])) if item.get('per') else [None]
        for i in rows:
            there = True if i is None else self.there[item['per']][i]
            result = None
            for test, text in self.written(name):
                value, found = self.formula(text, values, {} if i is None else {item['per']: i}, [there, test], f'{name}: {" ".join(str(text).split())}')
                part.add(found)
                result = value if result is None else either(test, value, result)
            says.append(self.matches(target if i is None else target[i], result))
        return part, [s for s in says if s is not True]

    @staticmethod
    def matches(target, value):
        if isinstance(target, dict):
            if not isinstance(value, dict):
                raise NotTranslated('a word expected')
            if set(value) - set(target):
                raise NotTranslated('a word that one_of does not have')
            return every(cond(b) == cond(value.get(w, False)) for w, b in target.items())
        return num(target) == num(value)

    def balance(self, name, item, values, target):
        part, says = Part(), []
        (low, one), (high, two) = (self.formula(end, values) for end in item['between'])
        part.add(one)
        part.add(two)
        solvable = True
        if 'solvable' in item:
            solvable, more = self.formula(item['solvable'], values)
            part.add(more)
        sign = {'rises': 1, 'falls': -1}.get(item.get('direction'))
        lowest, highest = either(compared(ast.Lt(), low, high), low, high), either(compared(ast.Lt(), low, high), high, low)
        for test, text in self.written(name):
            anywhere = z3.Real(f'{name}?')
            inside = every([solvable, test, compared(ast.GtE(), anywhere, lowest), compared(ast.LtE(), anywhere, highest)])
            _, found = self.formula(text, {**values, name: anywhere}, start=[inside])
            part.add(found)
            ends = []
            for end in (low, high):
                value, found = self.formula(text, {**values, name: end}, start=[solvable, test])
                part.facts += found.facts
                part.unknown.update(found.unknown)
                ends.append(value)
            if sign:
                a, b = (product(Fraction(sign), e) for e in ends)
                part.needs.append((every([solvable, test]), every([compared(ast.LtE(), a, Fraction(0)), compared(ast.GtE(), b, Fraction(0))]), f'{name}: balance'))
            here, found = self.formula(text, {**values, name: target}, start=[solvable, test])
            part.facts += found.facts
            part.unknown.update(found.unknown)
            says.append(implies(test, equal(here, Fraction(0))))
        part.used.discard(name)
        return part, [*says, solvable, compared(ast.GtE(), target, lowest), compared(ast.LtE(), target, highest)]

    def rule(self, item, values=None):
        """A condition of the domain: whether it holds, for every element that there is."""
        key = 'rule', item['require'], item.get('per')
        if values is None and key in self.made:
            return self.made[key]
        part, says = Part(), []
        for i in range(self.longest(item['per'])) if item.get('per') else [None]:
            there = True if i is None else self.there[item['per']][i]
            value, found = self.formula(item['require'], values, {} if i is None else {item['per']: i}, [there], 'rule')
            part.add(found)
            says.append(implies(there, value))
        if values is None:
            self.made[key] = part, every(says)
        return part, every(says)

    def behind(self, name):
        """All names on which an equation or input rests, itself too."""
        if name not in self.reach:
            found, todo = {name}, [name]
            for one in todo:
                if one in self.place:
                    item = self.c.data['equations'][one]
                    texts = [*formulas(item), *(o['sets'][one] for r in self.c.readings.values() for o in r['options'].values() if one in (o.get('sets') or {}))]
                    new = set().union(*map(names_in, texts)) & set(self.items) - found
                    found |= new
                    todo += new
            self.reach[name] = found
        return self.reach[name]

    def rests_on(self, item):
        return set().union(*(self.behind(n) for n in names_in(item['require']) if n in self.items), set())


# --- Questions -----------------------------------------------------------------------------------------------------------------------
class Prover:
    def __init__(self, component, options=None, shortest=1, lengths=None):
        self.m = Model(component, options, shortest, lengths)
        self.c, self.help = component, {}
        self.asked = Counter()

    def told(self, part, names, rules, depth, extra=(), without=(), whole=False):
        """What may be used for a question about these names: the definitions behind them to a depth, or all for None.

        `whole` asks for an example of a whole calculation: then every step must have a result.
        """
        m, parts, says = self.m, [part], list(extra)
        if whole and depth is None:
            names = {*names, *m.place}
        have, front = set(names) | part.used, set(names) | part.used
        used_rules = set()

        def take(name):
            found, equations = m.equation(name)
            parts.append(found)
            says.extend(equations)
            says.extend(implies(path, condition) for path, condition, _ in found.needs)
            return found.used

        level = 0
        while (front or not level) and (depth is None or level < depth):
            new = set()
            for name in sorted(front):
                if name in m.place and name not in without:
                    try:
                        new |= take(name)
                    except NotTranslated:
                        if depth is None:
                            raise
            front, have, level = new - have, have | new, level + 1
            if depth is None and not front:
                for i, item in enumerate(rules):
                    if i not in used_rules:
                        used_rules.add(i)
                        front |= {n for n in names_in(item['require']) if n in m.items} - have
                have |= front
        for item in rules:
            if names_in(item['require']) & set(m.items) <= have:
                try:
                    found, holds = m.rule(item)
                except NotTranslated:
                    if depth is None:
                        raise
                    continue
                parts.append(found)
                says += [holds, *(implies(path, condition) for path, condition, _ in found.needs)]
        for name in have:
            says += self.help.get(name, [])
            says += m.exactly(m.values[name])
        if depth is None:
            says += m.words
        facts, unknown = [], {}
        for one in parts:
            facts += one.facts
            unknown.update(one.unknown)
        unknown = list(unknown.values())
        if len(unknown) <= 24:
            facts += m.unknowns.between(unknown)
        return [*m.base, *says, *facts], unknown

    def ask(self, claims, limit, again=False):
        """'no' if these cannot all be true, a model, or None if that is not decided."""
        claims = [c for c in claims if c is not True]
        if any(c is False for c in claims):
            return 'no'
        for make in ([z3.Solver] if not again else [z3.Solver, lambda: z3.Then('simplify', 'propagate-values', 'solve-eqs', 'purify-arith', 'qfnra-nlsat').solver()]):
            solver = make()
            solver.set('timeout', limit)
            solver.add(*{c.get_id(): c for c in map(cond, claims)}.values())
            self.asked['questions'] += 1
            try:
                found = solver.check()
            except z3.Z3Exception:
                continue
            if found == z3.unsat:
                return 'no'
            if found == z3.sat:
                return solver.model()
        return None

    def shown(self, goal, part, names, rules, extra=(), without=(), check=None, quick=(0, 1, 2, 4), whole=False):
        """Whether `goal` follows: ('proved', None), ('counterexample', given and options) or ('not proved', why).

        First with few definitions: what follows from them follows from all. Only a model of all of them can be a counterexample.
        """
        against = no(goal)
        if against is False:
            return 'proved', None
        size = None
        for depth in quick:
            claims, _ = self.told(part, names, rules, depth, extra, without)
            if len(claims) == size:
                continue
            size = len(claims)
            if self.ask([*claims, against], QUICK) == 'no':
                return 'proved', None
        try:
            claims, unknown = self.told(part, names, rules, None, extra, without, whole)
        except NotTranslated as error:
            return 'not proved', f'not translated: {error}'
        more, why = [], 'not decided in the time'
        for _ in range(4):
            found = self.ask([*claims, against, *more], SLOW, again=True)
            if isinstance(found, str):
                return 'proved', None
            if found is None:
                break
            if check is None:
                return 'not proved', 'a model, not checked'
            try:
                given, options = self.inputs(found)
                if check(given, options):
                    return 'counterexample', {'given': given, 'options': options}
                why = 'the counterexample of Z3 does not fail in thspec.py'
                new = self.m.unknowns.at_a_point(unknown, found)
            except NotTranslated:
                break
            if not new:
                break
            more += new
        return 'not proved', why

    def inputs(self, model):
        m = self.m

        def one(value):
            if isinstance(value, dict):
                words = [w for w, b in value.items() if b is True or b is not False and z3.is_true(model.eval(b, model_completion=True))]
                return words[0] if words else next(iter(value))
            return str(value_in(model, value))
        there = {ix: sum(b is True or z3.is_true(model.eval(b, model_completion=True)) for b in row) for ix, row in m.there.items()}
        given = {n: [one(v) for v in m.values[n][:there[m.per[n]]]] if isinstance(m.values[n], list) else one(m.values[n]) for n in m.given}
        return given, {key: one(words) for key, words in m.pick.items()}

    def add_help(self, stop):
        """Signs and limits of the values between, each proved from the values just before it and the rules known by then."""
        m = self.m
        for name in m.place:
            if m.items[name]['unit'] == 'choice' or time.time() > stop:
                continue
            known = [item for position, item in m.rules if position <= m.place[name]]
            values = m.values[name] if isinstance(m.values[name], list) else [m.values[name]]
            per = m.items[name].get('per')
            there = m.there[per] if per else [True]
            try:
                claims, _ = self.told(Part(), {name}, known, 1)
            except NotTranslated:
                continue
            for tests in ((lambda v: v > 0, lambda v: v >= 0, lambda v: v <= 0), (lambda v: v <= 1,)):
                for test in tests:
                    goal = every(implies(t, test(v)) for t, v in zip(there, values))
                    if self.ask([*claims, no(goal)], TINY) == 'no':
                        self.help.setdefault(name, []).append(goal)
                        break


# --- What thspec.py says about a counterexample --------------------------------------------------------------------------------------
def replayed(component, given, options, skip=None):
    """({name or rule: what is wrong}, values). Goes on after a step without a result, with all that does not rest on it."""
    wrong, env = {}, component.start(given)
    lost = set()

    def value(text, index):
        return [evaluate(text, r, component.scope) for r in rows_for(text, env, component.scope, index)] if index else evaluate(text, env, component.scope)
    for name, item in component.steps(options):
        if set().union(*map(names_in, formulas(item))) - {name} & lost:
            lost |= {name} - {None}
            continue
        label = name or ('rule', item['require'], item.get('per'))
        try:
            if not name:
                found = value(item['require'], item.get('per'))
                if not (all(found) if item.get('per') else found):
                    wrong[label] = 'refused'
            elif 'zero' in item:
                if 'solvable' in item and not value(item['solvable'], None):
                    wrong[label] = 'refused'
                    lost.add(name)
                    continue
                low, high = (value(e, None) for e in item['between'])
                env[name] = thspec.find_root(item['zero'], name, low, high, env, component.scope, item.get('direction'))
            else:
                env[name] = value(item['is'], item.get('per'))
        except (SpecError, SpecFault) as error:
            wrong[label] = f'no result: {error}'
            lost |= {name} - {None}
    return wrong, env


def fails_there(component, label):
    """A test of a counterexample: this step has no result, and no condition refuses the input."""
    def check(given, options):
        wrong, _ = replayed(component, given, options)
        return str(wrong.get(label, '')).startswith('no result') and 'refused' not in wrong.values()
    return check


# --- Which branches some examples reach ----------------------------------------------------------------------------------------------
class Marks(dict):
    """A table that remembers which rows were read."""

    def __init__(self):
        super().__init__()
        self.seen = set()

    def __contains__(self, key):
        self.seen.add(key)
        return True

    def __getitem__(self, key):
        return '1'


def marked(component):
    """The same component, in which every test also reads a row of a table: its place, and yes or no."""
    marks, places = Marks(), []

    def rewrite(text, label):
        source = ' '.join(str(text).split())
        tree = ast.parse(source, mode='eval')
        for n in [n for n in ast.walk(tree) if isinstance(n, ast.IfExp)]:
            place = f'{label or source} :: {n.test.lineno}.{n.test.col_offset}'
            places.append(place)
            k = len(places) - 1
            yes, not_ = (ast.parse(f"MARKS['{k}{w}'] == {v}", mode='eval').body for w, v in (('y', 1), ('n', 2)))
            n.test = ast.BoolOp(ast.Or(), [ast.BoolOp(ast.And(), [n.test, yes]), not_])
        return ast.unparse(ast.fix_missing_locations(tree))
    data = json.loads(json.dumps(component.data))
    for name, item in data['equations'].items():
        if 'is' in item:
            item['is'] = rewrite(item['is'], f'{name}: {" ".join(item["is"].split())}')
    for reading in (data.get('readings') or {}).values():
        for option in reading['options'].values():
            for name, text in (option.get('sets') or {}).items():
                if 'is' in data['equations'][name]:
                    option['sets'][name] = rewrite(text, f'{name}: {" ".join(str(text).split())}')
    for name, item in (data.get('functions') or {}).items():
        item['is'] = rewrite(item['is'], f'function {name}')
    data['tables'] = {**(data.get('tables') or {}), 'MARKS': {'by': ['k'], 'unit': '1', 'values': marks}}
    return Component(data), lambda: {(places[int(k[:-1])], k[-1] == 'y') for k in marks.seen}


# --- The questions about one component -----------------------------------------------------------------------------------------------
class Examination:
    def __init__(self, component, tell, stop, draw=None, tries=60):
        self.c, self.tell, self.stop, self.draw, self.tries = component, tell, stop, draw, tries

    def say(self, kind, what, result, note='', **more):
        self.tell({'component': self.c.id, 'kind': kind, 'what': what, 'result': result, 'note': note, **more})

    def late(self):
        return time.time() > self.stop

    def run(self):
        chosen = {key: r['chosen'] for key, r in self.c.readings.items()}
        self.lengths, seen = self.needed_lengths()
        free = Prover(self.c, chosen, 1, self.lengths)
        what = 'an allowed input' + ''.join(f', {ix} up to {free.m.longest(ix)}' for ix in free.m.indexes)
        if seen:
            self.say('input', what, 'proved', 'an example')
        else:
            self.possible(free, 'input', what, True, Part(), [r for _, r in free.m.rules], lambda given, options: not replayed(self.c, given, options)[0], 'with lists this short nothing is allowed')
            if not self.found:
                return          # whatever would be proved here would be true of nothing
        self.all = Prover(self.c, None, 1, self.lengths)
        several = any(len(r['options']) > 1 for r in self.c.readings.values())
        self.own = Prover(self.c, chosen, 1, self.lengths) if several else self.all
        now = time.time()
        for prover in {id(p): p for p in (self.all, self.own)}.values():
            prover.add_help(min(self.stop, time.time() + (self.stop - now) / 6))
        self.operations()
        self.cases()
        self.properties()

    def needed_lengths(self):
        """How many elements a list needs, and whether one example fits.

        A list gets more than LONGEST where all examples have more, or all examples with one of the words of a choice."""
        found, words, rng = [], {}, random.Random(2)
        for _ in range(40 if self.draw else 0):
            if time.time() > self.stop - 20:
                break
            with contextlib.suppress(SpecError, SpecFault):
                env = self.c.run(self.draw(rng))
                found.append({k.removeprefix('size of '): v for k, v in env.items() if k.startswith('size of ')})
                if not found[0]:
                    break
                for name, item in self.c.data['inputs'].items():
                    if isinstance(env.get(name), str):
                        words.setdefault((name, env[name]), []).append(found[-1])
        shortest = {ix: min(one[ix] for one in found) for ix in (found[0] if found else ())}
        longest = {ix: max([one[ix] for one in found if one[ix] <= CAP], default=0) for ix in shortest}
        lengths = {}
        for some_found in [found, *words.values()]:
            for ix in shortest:
                if LONGEST < min(one[ix] for one in some_found) <= CAP:
                    lengths[ix] = longest[ix]
        return lengths, any(all(1 <= n <= lengths.get(ix, LONGEST) for ix, n in one.items()) for one in found)

    def both(self, question):
        """The answer for all options, or else for the chosen ones: (result, for which options, note)."""
        result, found = question(self.all) if not self.late() else ('not proved', 'no time left')
        if result == 'proved' or self.own is self.all:
            return result, 'all options', found
        mine, note = question(self.own) if not self.late() else ('not proved', 'no time left')
        if mine == 'counterexample':
            return mine, 'the chosen options', note
        if result == 'counterexample':
            return ('proved' if mine == 'proved' else 'not proved'), 'the chosen options', {'other options': found, 'why': note}
        return mine, 'the chosen options', note

    def operations(self):
        m = self.all.m
        for name, item in m.steps:
            label = name or ('rule', item['require'], item.get('per'))
            shown = name or f'rule {item["require"]}'
            answers = {}

            def of(prover):
                """The needs of a step, joined for all elements and options: {text: [(path, condition)]}, in their order."""
                part = prover.m.equation(name)[0] if name else prover.m.rule(item)[0]
                return part, part.needs
            try:
                texts = list(dict.fromkeys(t for _, _, t in of(self.all)[1]))
            except NotTranslated as error:
                self.say('operation', shown, 'not proved', f'not translated: {error}')
                continue
            for text in texts:
                def question(prover, text=text):
                    part, needs = of(prover)
                    if not any(t == text for _, _, t in needs):
                        return 'proved', None
                    first = next(i for i, (_, _, t) in enumerate(needs) if t == text)
                    goal = every(implies(p, c) for p, c, t in needs if t == text)
                    before = [implies(p, c) for p, c, _ in needs[:first]]
                    if name:
                        rules = [r for _, r in prover.m.rules if name not in prover.m.rests_on(r)]
                    else:
                        rules = [r for _, r in prover.m.rules if r is not item and (r['require'], r.get('per')) != (item['require'], item.get('per'))]
                    return prover.shown(goal, part, part.used, rules, before, {name}, fails_there(self.c, label))
                answers[text] = self.both(question)
                result, options, note = answers[text]
                self.say('balance' if text.endswith(': balance') else 'operation', f'{shown}: {text}', result, note, options=options)

    # --- The properties
    def properties(self):
        for prop in self.c.data.get('properties') or []:
            def question(prover, prop=prop):
                try:
                    return self.holds(prover, prop) if 'zero' in prop or 'true' in prop else self.moves(prover, prop)
                except NotTranslated as error:
                    return 'not proved', f'not translated: {error}'
            result, options, note = self.both(question)
            if result == 'proved' and prop.get('when') and prop['name'] not in self.true_whens:
                result, note = 'not proved', 'with lists this short its `when` is never true, or no example is known'
            self.say('property', prop['name'], result, note, options=options)

    def breaks(self, prop):
        def check(given, options):
            wrong, _ = replayed(self.c, given, options)
            if wrong:
                return False
            try:
                return prop['name'] in broken_properties(self.c, given, options)
            except SpecFault:
                return True
            except SpecError:
                return False
        return check

    def holds(self, prover, prop):
        m, part, goals = prover.m, Part(), []
        for i in range(m.longest(prop['per'])) if prop.get('per') else [None]:
            there, row = (True, {}) if i is None else (m.there[prop['per']][i], {prop['per']: i})
            when = True
            if prop.get('when'):
                when, found = m.formula(prop['when'], None, row, [there])
                part.add(found)
            value, found = m.formula(prop.get('zero', prop.get('true')), None, row, [there, when])
            part.add(found)
            goals.append(implies(every([there, when]), equal(value, Fraction(0)) if 'zero' in prop else value))
        goal = every([*goals, *(implies(p, c) for p, c, _ in part.needs)])
        return prover.shown(goal, part, part.used, [r for _, r in m.rules], check=self.breaks(prop))

    def moves(self, prover, prop):
        """Two calculations, one with moved inputs. Step by step: what is the same in both, or moved in the same way, needs no second look."""
        m, kind = prover.m, next(k for k in ('scale', 'shift', 'rises') if k in prop)
        move, outputs = prop[kind], self.c.data['outputs']
        by = Fraction(move['by'])
        grown = Fraction(move.get('grows_by', by)) if kind == 'scale' else None
        act = (lambda v, f=by: product(f, v)) if kind == 'scale' else (lambda v, f=by: plus(v, f))
        over = lambda v, action: [action(x) for x in v] if isinstance(v, list) else action(v)
        values, moved, part, extra = dict(m.values), set(move['of']), Part(), []
        if prop.get('when'):
            tests = []
            for i in range(m.longest(prop['per'])) if prop.get('per') else [None]:
                there, row = (True, {}) if i is None else (m.there[prop['per']][i], {prop['per']: i})
                test, found = m.formula(prop['when'], None, row, [there])
                part.add(found)
                tests.append(every([there, test]))
            extra.append(some(tests))
        for name in move['of']:
            values[name] = over(m.values[name], act)
        wanted = move.get('outputs', outputs)
        rules = [r for _, r in m.rules]
        needed = set().union(*(m.behind(n) for n in outputs), *(m.rests_on(r) for r in rules))
        if kind == 'scale':
            factors = list(dict.fromkeys([Fraction(1), by, grown, 1 / by, by * by]))
            relations = [(lambda v, f=f: product(f, v), None) for f in factors]
        elif kind == 'shift':
            relations = [(lambda v, f=f: plus(v, f), None) for f in (Fraction(0), by, -by)]
        else:
            relations = [(lambda v: v, None), (None, lambda new, old: compared(ast.GtE(), new, old)), (None, lambda new, old: compared(ast.LtE(), new, old))]
        for name in m.place:
            texts = {n for n in names_in_step(m, name)}
            if name not in needed or not texts & moved:
                continue
            item = m.items[name]
            other = m.new(name, item, "'")
            found, says = m.equation(name, values, other)
            mine, first = m.equation(name)
            per = item.get('per')
            rows = range(m.longest(per)) if per else [None]
            both = Part()
            both.add(found)
            both.add(mine)
            assumed = [*says, *first, *m.exactly(other), *(implies(p, c) for p, c, _ in both.needs), *extra]
            claims, _ = prover.told(both, texts, rules, 0, assumed)
            pairs = [(True, other, m.values[name])] if not per else [(m.there[per][i], other[i], m.values[name][i]) for i in rows]
            same = None
            for relation, test in relations if item['unit'] != 'choice' else relations[:1]:
                goal = every(implies(t, equal(new, relation(old)) if relation else test(new, old)) for t, new, old in pairs) if item['unit'] != 'choice' else \
                    every(implies(t, equal(new, old)) for t, new, old in pairs)
                if not self.late() and prover.ask([*claims, no(goal)], TINY * 2) == 'no':
                    same = relation or (lambda v: v), test, goal
                    break
            if same and not same[1]:
                values[name] = over(m.values[name], same[0]) if item['unit'] != 'choice' else m.values[name]
                if equal_values(values[name], m.values[name]):
                    continue
            else:
                values[name] = other
                extra += [*says, *m.exactly(other), *(implies(p, c) for p, c, _ in found.needs)]
                part.add(found)
                if same:
                    extra.append(same[2])
            moved.add(name)
        for rule in rules:
            if names_in(rule['require']) & moved:
                found, says = m.rule(rule, values)
                part.add(found)
                extra += [says, *(implies(p, c) for p, c, _ in found.needs)]
        goals = []
        for name in outputs:
            new, old = values[name], m.values[name]
            per = self.c.scope.per.get(name)
            for i, (a, b) in enumerate(zip(new, old) if isinstance(new, list) else [(new, old)]):
                there = m.there[per][i] if per else True
                if isinstance(a, dict):
                    goal = equal(a, b)
                elif kind == 'rises':
                    goal = compared(ast.GtE(), a, b) if name in wanted and a is not b else True
                elif kind == 'shift':
                    goal = equal(a, plus(b, by) if name in wanted else b)
                else:
                    goal = equal(a, product(grown, b) if name in (move.get('grows') or []) else b)
                goals.append(implies(there, goal))
        part.needs = []
        goal = every(goals)
        goal = z3.simplify(goal) if not isinstance(goal, bool) else goal
        goal = True if not isinstance(goal, bool) and z3.is_true(goal) else goal
        return prover.shown(goal, part, part.used | {n for n in outputs}, rules, extra, check=self.breaks(prop), quick=(0, 1, 3))

    # --- The cases
    def cases(self):
        seen, whens, allowed, reached = self.examples()
        free = Prover(self.c, None, 0, self.lengths)
        rules = [r for _, r in free.m.rules]
        branches, broken = {}, None
        short = ''.join(f', with up to {free.m.longest(ix)} of {ix}' for ix in free.m.indexes)
        try:
            for name in free.m.place:
                for place, path, tests in free.m.equation(name)[0].branches:
                    branches.setdefault(place, []).append((name, path, tests))
        except NotTranslated as error:
            broken = str(error)
        for (place, yes, test, _), found in branches.items():
            what = f'{place.split(" :: ")[0][:300]} :: {"" if yes else "not "}({test})'
            if broken:
                self.say('branch', what, 'not proved', f'not translated: {broken}')
                continue
            if self.gap(free, found):
                self.say('limit', what, 'finding', 'this case holds only where two sides are equal')
            if (place, yes) in reached:
                self.say('branch', what, 'proved', 'an example' if (place, yes) in self.reached else 'an example with longer lists')
                continue
            part = Part()
            for name in {n for n, _, _ in found}:
                part.add(free.m.equation(name)[0])
            self.possible(free, 'branch', what, some(p for _, p, _ in found), part, rules, lambda given, options, key=(place, yes): key in self.marks(given, options), 'no allowed input reaches it' + short, {n for n, _, _ in found})
        self.each_rule(free, rules)
        for key, option, name in free.m.replaced():
            self.say('option', f'{key}: {option}: {name}', 'finding', 'a later reading always replaces this formula')
        for key, reading in self.c.readings.items():
            for option in reading['options']:
                what = f'{key}: {option}'
                if (key, option) in allowed:
                    self.say('option', what, 'proved', 'an example')
                else:
                    self.possible(free, 'option', what, free.m.pick[key][option], Part(), rules, lambda given, options: not replayed(self.c, given, options)[0], 'no input is allowed')
        for prop in self.c.data.get('properties') or []:
            if not prop.get('when'):
                continue
            if prop['name'] in self.true_whens:
                self.say('when', prop['name'], 'proved', 'an example')
                continue
            try:
                part, tests = Part(), []
                for i in range(free.m.longest(prop['per'])) if prop.get('per') else [None]:
                    there, row = (True, {}) if i is None else (free.m.there[prop['per']][i], {prop['per']: i})
                    value, found = free.m.formula(prop['when'], None, row, [there])
                    part.add(found)
                    tests.append(every([there, value]))
            except NotTranslated as error:
                self.say('when', prop['name'], 'not proved', f'not translated: {error}')
                continue
            self.possible(free, 'when', prop['name'], some(tests), part, rules, lambda given, options, p=prop: self.true_there(p, given, options), 'its `when` is never true' + short,
                          known='an example with longer lists' if prop['name'] in whens else None)
            if self.found:
                self.true_whens.add(prop['name'])

    def possible(self, prover, kind, what, condition, part, rules, check, never, without=frozenset(), known=None):
        """Whether an allowed input exists for which a condition holds."""
        self.found, part.needs = False, []
        if self.late():
            return self.say(kind, what, 'proved' if known else 'not proved', known or 'no time left')
        result, found = prover.shown(no(condition), part, part.used, rules, check=check, quick=(0, 1, 3), whole=True)
        if result != 'counterexample' and known:
            self.say(kind, what, 'proved', known)
        elif result == 'proved':
            looser = [r for r in rules if not without & prover.m.rests_on(r)]
            if len(looser) < len(rules) and prover.shown(no(condition), part, part.used, looser, check=None, quick=(0, 1, 3))[0] != 'proved':
                self.say(kind, what, 'proved', 'a condition on this very value refuses it')
            else:
                self.say(kind, what, 'finding', never)
        elif result == 'counterexample':
            self.found = True
            self.say(kind, what, 'proved', 'an example of Z3')
        else:
            self.say(kind, what, 'not proved', f'no example found: {found}')
        return None

    def each_rule(self, prover, rules):
        for item in rules:
            what, label = item['require'], ('rule', item['require'], item.get('per'))
            others = [r for r in rules if (r['require'], r.get('per')) != label[1:]]
            if self.late():
                self.say('rule', what, 'not proved', 'no time left')
                continue
            try:
                part, holds = prover.m.rule(item)
            except NotTranslated as error:
                self.say('rule', what, 'not proved', f'not translated: {error}')
                continue

            def only_this(given, options, label=label):
                return {k for k, v in replayed(self.c, given, options)[0].items() if v == 'refused'} == {label}
            result, found = prover.shown(holds, part, part.used, others, [implies(p, c) for p, c, _ in part.needs], check=only_this)
            if result == 'proved':
                self.say('rule', what, 'finding', 'the other conditions and formulas imply it')
            elif result == 'counterexample':
                self.say('rule', what, 'proved', 'an example')
            else:
                self.say('rule', what, 'not proved', f'no example found: {found}')

    def gap(self, prover, found):
        """Whether a case can hold only with an equal sign that no test of it writes. Judged from the tests alone."""
        for _, path, tests in found:
            if isinstance(path, bool):
                return False
            apart, bounds = [], 0
            for test, row, values, source in tests:
                for n in ast.walk(test):
                    if isinstance(n, ast.Call) and n.func.id in {*REDUCE, 'distinct'}:
                        return False
                    if not isinstance(n, ast.Compare):
                        continue
                    if any(isinstance(op, (ast.Eq, ast.NotEq)) for op in n.ops):
                        sides = [prover.m.walk(x, source, values, row, [], [], Part(), '') for x in (n.left, *n.comparators)]
                        if not isinstance(sides[0], dict):
                            return False
                        continue
                    sides = [prover.m.walk(x, source, values, row, [], [], Part(), '') for x in (n.left, *n.comparators)]
                    apart += [no(equal(a, b)) for a, b in zip(sides, sides[1:])]
                    bounds += 1
            if bounds < 2 or prover.ask([path, *apart], TINY) != 'no':
                return False
            if prover.ask([path], TINY) == 'no':
                return False        # it can never hold at all: `branch` says so
        return True

    def marks(self, given, options):
        component, seen = marked(self.c)
        with contextlib.suppress(SpecError, SpecFault):
            component.run(given, options)
            return seen()
        return set()

    def true_there(self, prop, given, options):
        with contextlib.suppress(SpecError, SpecFault):
            env = self.c.run(given, options)
            rows = rows_for(prop['when'], env, self.c.scope, prop['per']) if prop.get('per') else [env]
            return any(evaluate(prop['when'], row, self.c.scope) for row in rows)
        return False

    def examples(self):
        """Random inputs of the sampler: which branches, options and conditions of properties they reach."""
        rng, whens, allowed, reached = random.Random(1), set(), set(), set()
        self.reached, self.true_whens = set(), set()        # the same, only by inputs with lists as short as those of the proofs
        component, seen = marked(self.c)
        if not self.draw:
            return 0, whens, allowed, reached
        done, readings = 0, self.c.readings
        for turn in range(self.tries):
            if time.time() > self.stop - 5:
                break
            given = self.draw(rng)
            options = {key: rng.choice(list(r['options'])) if turn % 2 and rng.random() < 0.5 else r['chosen'] for key, r in readings.items()}
            before = seen()
            component.scope.tables['MARKS']['values'].seen = set()
            try:
                env = component.run(given, options)
            except (SpecError, SpecFault):
                reached = before
                component.scope.tables['MARKS']['values'].seen = set()
                continue
            fits = all(1 <= n <= self.lengths.get(k.removeprefix('size of '), LONGEST) for k, n in env.items() if k.startswith('size of '))
            reached |= seen()
            if fits:
                self.reached |= seen()
            component.scope.tables['MARKS']['values'].seen = set()
            done += 1
            allowed |= set(options.items())
            for prop in self.c.data.get('properties') or []:
                if prop.get('when') and prop['name'] not in (self.true_whens if fits else whens):
                    rows = rows_for(prop['when'], env, self.c.scope, prop['per']) if prop.get('per') else [env]
                    with contextlib.suppress(SpecError):
                        if any(evaluate(prop['when'], row, self.c.scope) for row in rows):
                            whens.add(prop['name'])
                            if fits:
                                self.true_whens.add(prop['name'])
        return done, whens, allowed, reached


def names_in_step(m, name):
    item = m.c.data['equations'][name]
    texts = [*formulas(item), *(o['sets'][name] for r in m.c.readings.values() for o in r['options'].values() if name in (o.get('sets') or {}))]
    return set().union(*map(names_in, texts)) & set(m.items) - {name}


def equal_values(a, b):
    a, b = (v if isinstance(v, list) else [v] for v in (a, b))
    return all(x is y or not isinstance(x, (dict, Fraction)) and not isinstance(y, (dict, Fraction)) and x.eq(y) for x, y in zip(a, b))


def agrees(component, given, options=None):
    """Whether the translation accepts one calculation of thspec.py: None if it cannot be asked (too long a list, or no exact number)."""
    env = component.run(given, options)
    sizes = {k.removeprefix('size of '): v for k, v in env.items() if k.startswith('size of ')}
    if any(v > CAP for v in sizes.values()):
        return None
    m = Model(component, {**component.chosen(), **(options or {})}, 0, {k: max(LONGEST, v) for k, v in sizes.items()})
    says, facts = [], []
    for index, there in m.there.items():
        size = env.get('size of ' + index, 0)
        says += [b if i < size else no(b) for i, b in enumerate(there)]
    for name, value in m.values.items():
        if name not in m.items:
            continue
        listed = env[name] if isinstance(env[name], list) else [env[name]]
        for x, v in zip(value if isinstance(value, list) else [value], listed):
            if isinstance(x, dict):
                says += [b if w == v else no(b) for w, b in x.items()]
            elif type(v) is not Fraction:
                near = Fraction(mpmath.nstr(v, 50))
                says += [x >= num(near - abs(near) / 10 ** 30 - Fraction(1, 10 ** 40)), x <= num(near + abs(near) / 10 ** 30 + Fraction(1, 10 ** 40))]
            else:
                says.append(x == num(v))
    for name in m.place:
        part, equations = m.equation(name)
        facts += [*equations, *part.facts, *(implies(p, c) for p, c, _ in part.needs)]
    for _, item in m.rules:
        part, holds = m.rule(item)
        facts += [holds, *part.facts]
    solver = z3.Solver()
    solver.set('timeout', 5000)
    solver.add(*(cond(c) for c in [*m.base, *says, *facts] if c is not True))
    if any(c is False for c in [*says, *facts]):
        return False
    found = solver.check()
    return True if found == z3.sat else False if found == z3.unsat else None


# --- All components ------------------------------------------------------------------------------------------------------------------
def examine(name, limit, pipe):
    """In a process of its own, because Z3 does not always keep to its time."""
    z3.set_param('memory_max_size', 420)
    component = Component.load(name)
    try:
        Examination(component, pipe.send, time.time() + limit, samples.of(component.id).draw).run()
        pipe.send(None)
    except Exception as error:      # noqa: BLE001  the other components go on, and this one says what happened
        pipe.send({'component': component.id, 'kind': 'tool', 'what': 'prove.py', 'result': 'not proved', 'note': f'{type(error).__name__}: {error}'[:300]})
        pipe.send(None)


def side_by_side(names, limit, jobs, tell):
    todo, running, fork = list(names), [], multiprocessing.get_context('fork')
    while todo or running:
        while todo and len(running) < jobs:
            mine, theirs = fork.Pipe(False)
            process = fork.Process(target=examine, args=(name := todo.pop(0), limit, theirs))
            process.start()
            theirs.close()
            running.append((name, process, mine, time.time() + limit * 1.25 + 20))
        for entry in list(running):
            name, process, pipe, end = entry
            over = False
            try:
                while pipe.poll(0.02):
                    answer = pipe.recv()
                    if answer is None:
                        over = True
                        break
                    tell(answer)
            except EOFError:
                over = True
                tell({'component': name, 'kind': 'tool', 'what': 'prove.py', 'result': 'not proved', 'note': 'the process ended: too little memory. The questions after this are not asked'})
            if not over and time.time() > end:
                over = True
                process.kill()
                tell({'component': name, 'kind': 'tool', 'what': 'prove.py', 'result': 'not proved', 'note': 'stopped after the time. The questions after this are not asked'})
            if over:
                process.join()
                running.remove(entry)


def table(answers):
    rows = {}
    for a in answers:
        rows.setdefault(a['component'], Counter())[a['result']] += 1
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--all', action='store_true')
    parser.add_argument('--list', action='store_true', help='every answer that is not "proved"')
    parser.add_argument('--jobs', type=int, default=1)
    parser.add_argument('--limit', type=int, default=120, help='seconds for one component')
    parser.add_argument('--out')
    args = parser.parse_args()
    if not z3:
        sys.exit(MISSING)
    names, answers = args.names or (sorted(p.stem for p in (ROOT / 'components').glob('*.yaml')) if args.all else []), []
    if not names:
        parser.error('name a component, or --all')
    out = open(args.out, 'a', encoding='utf8') if args.out else None

    def tell(answer):
        answers.append(answer)
        if out:
            print(json.dumps(answer, ensure_ascii=False), file=out, flush=True)
    side_by_side(names, args.limit, args.jobs, tell)
    print('Exact real numbers, not floating point. Lists of 1 to 3 elements, or up to 12 where a component needs them. "proved" is about the formulas, not about the official text.')
    print(f'{"component":55} proved  finding  counterexample  not proved')
    for name, row in table(answers).items():
        print(f'{name:55} {row["proved"]:6}  {row["finding"]:7}  {row["counterexample"]:14}  {row["not proved"]:10}')
    if args.list:
        for a in answers:
            if a['result'] != 'proved':
                print(f"{a['component']}: {a['kind']}: {a['what']}: {a['result']}: {a['note']}")


if __name__ == '__main__':
    main()
