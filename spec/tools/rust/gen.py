"""Turns the components of the specification into Rust: gen.py SPEC OUT

OUT/parts/NN has the modules of one library, OUT/all.rs the list of all components. run.sh compiles them.
Written from FORMAT.md alone: it knows no component by name. Every reading can be chosen when the program runs (struct Options).
Below each run() stands the same component for a caller that knows only names, with every field that says where an input comes from.
"""
import ast
import json
import re
import sys
import zlib
from fractions import Fraction
from pathlib import Path

import yaml

KEYWORDS = set('''as break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref
return self Self static struct super trait true type unsafe use where while async await abstract become box do final gen macro
override priv try typeof unsized virtual yield union f64 bool Vec Some None Ok Err Result Option String str usize'''.split())
REDUCE = {'sum_over', 'max_over', 'min_over', 'count'}
ONE = {'sin': 'sin', 'cos': 'cos', 'tan': 'tan', 'atan': 'atan', 'floor': 'floor', 'abs': 'abs'}   # total on finite numbers
PART = {'sqrt', 'log', 'exp', 'asin', 'acos'}                                                    # can fail: helper with ?
OPS = {ast.Lt: '<', ast.LtE: '<=', ast.Gt: '>', ast.GtE: '>=', ast.Eq: '==', ast.NotEq: '!='}


# So many libraries, of about ten components each. The name alone decides the library: a new component moves no other.
# rustc keeps a whole library in memory, so a larger specification needs more of them and not a larger machine
PARTS = 32


class Untranslatable(Exception):
    pass


def ident(name):
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]*', name):
        raise Untranslatable(f'name {name!r}')
    return name + '_' if name in KEYWORDS or name in ('i', 's', 'o') else name


def variant(word):
    return 'W_' + re.sub(r'[^A-Za-z0-9]', lambda m: f'_{ord(m[0]):x}_' if m[0] not in '-_ ' else '_', word)


def num(text):
    text = repr(float(Fraction(str(text).strip())))
    return f'{text}_f64' if text[0] != '-' else f'({text}_f64)'


def quoted(text):
    return json.dumps(' '.join(str(text).split()), ensure_ascii=False)


class Gen:
    def __init__(self, data, per=lambda link: ''):
        """`per` says what a result of another component is given for."""
        self.d, self.id, self.per_of = data, data['id'], per
        sec = lambda k: data.get(k) or {}
        self.constants, self.inputs, self.state = sec('constants'), sec('inputs'), sec('state')
        self.equations, self.functions, self.tables = sec('equations'), sec('functions'), sec('tables')
        self.readings, self.domain = sec('readings'), data.get('domain') or []
        self.items = {**self.constants, **self.inputs, **self.state, **self.equations}
        self.parent, self.words, self.numeric = {}, {}, set()
        for name, item in self.items.items():
            if item['unit'] == 'choice':
                self.seed(('name', name), item['one_of'])
        for f, item in self.functions.items():
            for a, unit in item['of'].items():
                if unit == 'choice':
                    self.seed(('arg', f, a), [])
            if item['unit'] == 'choice':
                self.seed(('ret', f), [])
        self.keys = {t: self.dims(item) for t, item in self.tables.items()}
        self.formulas = []   # (tree, index, function or None)
        for name in self.equations:
            for text in self.variants(name):
                self.formulas.append((self.tree(text), None, name))
            for text in self.equations[name].get('between', []):
                self.formulas.append((self.tree(text), None, name))
            if 'solvable' in self.equations[name]:
                self.formulas.append((self.tree(self.equations[name]['solvable']), None, None))
        for f, item in self.functions.items():
            self.formulas.append((self.tree(item['is']), f, None))
        for rule in self.domain:
            self.formulas.append((self.tree(rule['require']), None, None))
        for tree, f, name in self.formulas:
            t = self.infer(tree, f)
            target = ('ret', f) if f else ('name', name) if name else None
            if target in self.parent:
                self.join(t, ('c', target))
            elif t[0] == 'c' or t[0] == 'w' or (t[0] == 'b') != (target is None):
                raise Untranslatable(f'{name or f or "domain"}: a {t[0]} where another type is needed: {ast.unparse(tree)[:80]}')
        self.enums()

    # --- the formulas
    @staticmethod
    def tree(text):
        tree = ast.parse(' '.join(str(text).split()), mode='eval').body
        tree.source = ' '.join(str(text).split())
        for n in ast.walk(tree):
            n.source = tree.source
        return tree

    def base(self, name):
        item = self.equations[name]
        return item['zero'] if 'zero' in item else item['is']

    def setters(self, name):
        """[(reading, {option: formula})] in the order of the file."""
        return [(r, found) for r, reading in self.readings.items()
                if (found := {o: v['sets'][name] for o, v in reading['options'].items() if name in (v.get('sets') or {})})]

    def variants(self, name):
        return [self.base(name)] + [t for _, options in self.setters(name) for t in options.values()]

    # --- choices: union-find over everything that is compared or passed on
    def seed(self, key, words):
        self.parent.setdefault(key, key)
        self.words.setdefault(key, []).extend(w for w in words if w not in self.words[key])

    def find(self, key):
        while self.parent[key] != key:
            key = self.parent[key]
        return key

    def join(self, a, b):
        if a[0] == 'w' and b[0] == 'w':
            return a
        if a[0] == 'w':
            a, b = b, a
        if a[0] != 'c' or b[0] not in 'cw':
            raise Untranslatable(f'types differ: {a} and {b}')
        root = self.find(a[1])
        if b[0] == 'w':
            self.seed(root, [b[1]])
            return a
        other = self.find(b[1])
        if other != root:
            self.parent[other] = root
            self.seed(root, self.words[other])
        return a

    def dims(self, table):
        dims = [[] for _ in table['by']]

        def walk(values, depth):
            for key, value in values.items():
                if key not in dims[depth]:
                    dims[depth].append(key)
                if depth + 1 < len(dims):
                    walk(value, depth + 1)
        walk(table['values'], 0)
        return dims

    def infer(self, n, f):
        """'n' number, 'b' truth value, ('c', key) choice, ('w', word) a quoted word."""
        go = lambda m: self.infer(m, f)

        def need(m, kind):
            if (t := go(m))[0] != kind:
                raise Untranslatable(f'{ast.unparse(m)[:60]} is {t}, not {kind}')
        if isinstance(n, ast.Constant):
            return ('w', n.value) if isinstance(n.value, str) else ('n',)
        if isinstance(n, ast.Name):
            if f:
                item = self.functions[f]['of']
                if n.id in item:
                    return ('c', ('arg', f, n.id)) if item[n.id] == 'choice' else ('n',)
                if n.id not in self.constants:
                    raise Untranslatable(f'function {f} uses {n.id}')
                return ('n',)
            if n.id not in self.items:
                raise Untranslatable(f'unknown name {n.id}')
            return ('c', ('name', n.id)) if self.items[n.id]['unit'] == 'choice' else ('n',)
        if isinstance(n, ast.UnaryOp):
            kind = 'b' if isinstance(n.op, ast.Not) else 'n'
            need(n.operand, kind)
            return (kind,)
        if isinstance(n, ast.BinOp):
            need(n.left, 'n'), need(n.right, 'n')
            return ('n',)
        if isinstance(n, ast.BoolOp):
            for v in n.values:
                need(v, 'b')
            return ('b',)
        if isinstance(n, ast.IfExp):
            need(n.test, 'b')
            a, b = go(n.body), go(n.orelse)
            if a[0] in 'nb':
                if a != b:
                    raise Untranslatable('branches of different types')
                return a
            return self.join(a, b)
        if isinstance(n, ast.Compare):
            sides = [go(n.left), *map(go, n.comparators)]
            for a, b in zip(sides, sides[1:]):
                if a[0] in 'cw':
                    self.join(a, b)
                elif a[0] == b[0] == 'b' and len(sides) == 2 and isinstance(n.ops[0], (ast.Eq, ast.NotEq)):
                    pass        # both conditions hold, or neither does
                elif a[0] != 'n' or b[0] != 'n':
                    raise Untranslatable(f'comparison of {a} and {b}: {ast.unparse(n)[:60]}')
            return ('b',)
        if isinstance(n, ast.Subscript):
            t = n.value.id
            for d, key in enumerate(self.key_nodes(n)):
                kind = go(key)
                if kind[0] == 'n':
                    self.numeric.add((t, d))
                elif kind[0] == 'c':
                    self.seed(('table', t, d), self.keys[t][d])
                    self.join(kind, ('c', ('table', t, d)))
                elif kind[0] == 'b':
                    raise Untranslatable('a condition as a key')
            return ('n',)
        if isinstance(n, ast.Call):
            name = n.func.id
            if name == 'distinct':
                if go(n.args[0])[0] != 'c':
                    need(n.args[0], 'n')
                return ('b',)
            if name in REDUCE:
                if name != 'count':
                    need(n.args[1], 'n')
                return ('n',)
            if name in self.functions:
                for a, arg in zip(n.args, self.functions[name]['of']):
                    kind = go(a)
                    if self.functions[name]['of'][arg] == 'choice':
                        self.join(('c', ('arg', name, arg)), kind)
                    elif kind[0] != 'n':
                        raise Untranslatable(f'argument {arg} of {name} is {kind}')
                return ('c', ('ret', name)) if self.functions[name]['unit'] == 'choice' else ('n',)
            for a in n.args:
                need(a, 'n')
            return ('n',)
        raise Untranslatable(f'not in the notation: {ast.unparse(n)[:60]}')

    @staticmethod
    def key_nodes(n):
        return n.slice.elts if isinstance(n.slice, ast.Tuple) else [n.slice]

    def enums(self):
        self.enum, used = {}, set()
        for key in self.parent:
            root = self.find(key)
            if root not in self.enum:
                name = 'Choice_' + '_'.join(map(str, root[1:]))
                variants = [variant(w) for w in self.words[root]]
                if name in used or len(set(variants)) != len(variants):
                    raise Untranslatable(f'words that cannot be told apart: {self.words[root]}')
                used.add(name)
                self.enum[root] = name

    def enum_of(self, key):
        return self.enum[self.find(key)]

    # --- Rust text
    def rust(self, n, active=(), f=None, like=None):
        go = lambda m, like=None: self.rust(m, active, f, like)
        if isinstance(n, ast.Constant):
            if isinstance(n.value, str):
                return f'{like}::{variant(n.value)}'
            return num(n.source.encode()[n.col_offset:n.end_col_offset].decode())
        if isinstance(n, ast.Name):
            if n.id in self.constants and not (f and n.id in self.functions[f]['of']):
                return 'c_' + ident(n.id)
            per = None if f else self.items[n.id].get('per')
            if per and per not in active:
                raise Untranslatable(f'{n.id} has one value per {per}, used outside it')
            return f'{ident(n.id)}[ix_{per}]' if per else ident(n.id)
        if isinstance(n, ast.UnaryOp):
            return f'({"!" if isinstance(n.op, ast.Not) else "-"}{go(n.operand)})'
        if isinstance(n, ast.BinOp):
            a, b = go(n.left), go(n.right)
            if isinstance(n.op, ast.Div):
                if isinstance(n.right, ast.Constant) and n.right.value != 0:
                    return f'({a} / {b})'
                return f'div({a}, {b})?'
            if isinstance(n.op, ast.Pow):
                if isinstance(n.right, ast.Constant) and n.right.value in (2, 3, 4, 5, 6):
                    return f'{a}.powi({n.right.value})'
                return f'pow({a}, {b})?'
            return f'({a} {({ast.Add: "+", ast.Sub: "-", ast.Mult: "*"})[type(n.op)]} {b})'
        if isinstance(n, ast.BoolOp):
            return '(' + (' && ' if isinstance(n.op, ast.And) else ' || ').join(map(go, n.values)) + ')'
        if isinstance(n, ast.IfExp):
            like = like or self.kind_of([n.body, n.orelse], f)
            return f'(if {go(n.test)} {{ {go(n.body, like)} }} else {{ {go(n.orelse, like)} }})'
        if isinstance(n, ast.Compare):
            sides = [n.left, *n.comparators]
            like = self.kind_of(sides, f)
            text = [go(s, like) for s in sides]
            return '(' + ' && '.join(f'({a} {OPS[type(op)]} {b})' for a, op, b in zip(text, n.ops, text[1:])) + ')'
        if isinstance(n, ast.Subscript):
            return self.lookup(n, go, f)
        name = n.func.id
        if name == 'distinct':   # of one whole list
            index = self.items[n.args[0].id]['per']
            one = self.rust(n.args[0], (*active, index), f)
            if self.infer(n.args[0], f)[0] == 'c':
                one = f'({one}) as usize as f64'
            return f'distinct((0..len_{index}).map(|ix_{index}| {one}).collect())'
        if name in REDUCE:
            index = n.args[0].id
            if name == 'count':
                return f'(len_{index} as f64)'
            inner = self.rust(n.args[1], (*active, index), f)
            if name == 'sum_over':
                return f'{{ let mut acc = 0.0_f64; for ix_{index} in 0..len_{index} {{ acc += {inner}; }} acc }}'
            start, step = ('NEG_INFINITY', 'max') if name == 'max_over' else ('INFINITY', 'min')
            return (f'{{ if len_{index} == 0 {{ return Err(Refusal::Partial("no element")); }} let mut acc = f64::{start}; '
                    f'for ix_{index} in 0..len_{index} {{ acc = acc.{step}({inner}); }} acc }}')
        if name in self.functions:
            of = self.functions[name]['of']
            args = [go(a, self.enum_of(('arg', name, k)) if u == 'choice' else None) for a, (k, u) in zip(n.args, of.items())]
            if len(args) != len(of):
                raise Untranslatable(f'arguments of {name}')
            return f'f_{name}({", ".join(args)})?'
        args = [go(a) for a in n.args]
        if name == 'pi':
            return 'std::f64::consts::PI'
        if name in ('min', 'max'):
            text = args[0]
            for a in args[1:]:
                text = f'{text}.{name}({a})'
            return text
        if name in ONE:
            return f'{args[0]}.{ONE[name]}()'
        if name in PART:
            return f'{name}({args[0]})?'
        raise Untranslatable(f'function {name}')

    def kind_of(self, nodes, f):
        for n in nodes:
            t = self.infer(n, f)
            if t[0] == 'c':
                return self.enum_of(t[1])
        return None

    def lookup(self, n, go, f):
        t, keys = n.value.id, self.keys[n.value.id]
        nodes = self.key_nodes(n)
        if len(nodes) != len(keys):
            raise Untranslatable(f'keys of {t}')
        def place(d, key):
            if isinstance(key, ast.Constant) and isinstance(key.value, str):
                return f'Some({keys[d].index(key.value)}_usize)'
            kind = self.infer(key, f)[0]
            if kind == 'n':
                return f'number_key(&k_{t}_{d}, {go(key)})'
            if kind == 'w' and isinstance(key, ast.IfExp):
                return f'(if {go(key.test)} {{ {place(d, key.body)} }} else {{ {place(d, key.orelse)} }})'
            return f'w_{t}_{d}({go(key)})'
        parts = [place(d, key) for d, key in enumerate(nodes)]
        return f'look(&t_{t}, &[{", ".join(str(len(k)) for k in keys)}], &[{", ".join(parts)}])?'

    def type_of(self, name, item):
        base = self.enum_of(('name', name)) if item['unit'] == 'choice' else 'f64'
        return f'Vec<{base}>' if item.get('per') else base

    def formula(self, text, name=None, per=None):
        like = self.enum_of(('name', name)) if name and self.items[name]['unit'] == 'choice' else None
        return self.rust(self.tree(text), (per,) if per else (), None, like)

    def selected(self, name, wrap):
        """The formula of the option that holds: the last reading that sets it, else the printed one."""
        text = wrap(self.base(name))
        for reading, options in self.setters(name):
            cases = ' '.join(f'R_{idr(reading)}::{variant(o)} => {{ {wrap(t)} }}' for o, t in options.items())
            rest = '' if len(options) == len(self.readings[reading]['options']) else f' _ => {{ {text} }}'
            text = f'match o.{idr(reading)} {{ {cases}{rest} }}'
        return text

    def module(self):
        out = [f'//! {self.id}', 'use support::*;', '']          # no version or title: a change of those compiles nothing
        for root, name in self.enum.items():
            words = self.words[root]
            out += ['#[derive(Clone, Copy, PartialEq, Debug)]', f'pub enum {name} {{ {", ".join(map(variant, words))} }}',
                    f'impl Word for {name} {{', '    fn read(t: &str) -> Option<Self> { match t { '
                    + ' '.join(f'{json.dumps(w)} => Some(Self::{variant(w)}),' for w in words) + ' _ => None } }',
                    '    fn text(self) -> &\'static str { match self { ' + ' '.join(f'Self::{variant(w)} => {json.dumps(w)},' for w in words) + ' } }', '}']
        for r, reading in self.readings.items():
            out += ['#[derive(Clone, Copy, PartialEq, Debug)]', f'pub enum R_{idr(r)} {{ {", ".join(map(variant, reading["options"]))} }}']
        out += ['/// One option for each reading. The default is what the specification chose.', '#[derive(Clone, Copy, Debug)]',
                'pub struct Options {', *(f'    pub {idr(r)}: R_{idr(r)},' for r in self.readings), '}',
                'impl Default for Options { fn default() -> Self { Options { '
                + ', '.join(f'{idr(r)}: R_{idr(r)}::{variant(v["chosen"])}' for r, v in self.readings.items()) + ' } } }']
        for name, item in self.constants.items():
            out.append(f'/// {item["unit"]}\npub const c_{ident(name)}: f64 = {num(item["value"])};')
        for t, item in self.tables.items():
            flat = []

            def fill(values, depth):
                for key in self.keys[t][depth]:
                    if depth + 1 < len(self.keys[t]):
                        fill(values.get(key, {}), depth + 1)
                    else:
                        flat.append(f'Some({num(values[key])})' if key in values else 'None')
            fill(item['values'], 0)
            out.append(f'/// {item["unit"]}\npub static t_{t}: [Option<f64>; {len(flat)}] = [{", ".join(flat)}];')
            for d, keys in enumerate(self.keys[t]):
                if (t, d) in self.numeric:
                    out.append(f'static k_{t}_{d}: [f64; {len(keys)}] = [{", ".join(map(num, keys))}];')
                if ('table', t, d) in self.parent:
                    root = self.find(('table', t, d))
                    rest = '' if set(self.words[root]) <= set(keys) else ' _ => None'
                    out.append(f'fn w_{t}_{d}(k: {self.enum[root]}) -> Option<usize> {{ match k {{ '
                               + ' '.join(f'{self.enum[root]}::{variant(w)} => Some({i}),' for i, w in enumerate(keys)) + rest + ' } }')
        for f, item in self.functions.items():
            args = ', '.join(f'{ident(a)}: {self.enum_of(("arg", f, a)) if u == "choice" else "f64"}' for a, u in item['of'].items())
            ret = self.enum_of(('ret', f)) if item['unit'] == 'choice' else None
            out.append(f'pub fn f_{f}({args}) -> Result<{ret or "f64"}, Refusal> {{ Ok({self.rust(self.tree(item["is"]), (), f, ret)}) }}')
        for title, section in (('Inputs', self.inputs), ('State', self.state)):
            out += ['#[derive(Clone, Debug)]', f'pub struct {title} {{',
                    *(f'    /// {i["unit"]}\n    pub {ident(n)}: {self.type_of(n, i)},' for n, i in section.items()), '}']
        out += ['#[derive(Clone, Debug)]', 'pub struct Outputs {', *(f'    pub {ident(n)}: {self.type_of(n, self.items[n])},' for n in self.d['outputs']), '}', '']
        out.append('pub fn run(i: &Inputs, s: &State, o: &Options) -> Result<Outputs, Refusal> {')
        sizes = {}
        for title, section in (('i', self.inputs), ('s', self.state)):
            for name, item in section.items():
                v, choice = ident(name), item['unit'] == 'choice'
                per = item.get('per')
                out.append(f'    let {v} = {"&" if per else ""}{title}.{v};')
                if per:
                    out.append(f'    let len_{per} = {v}.len();' if per not in sizes else
                               f'    if {v}.len() != len_{per} {{ return Err(Refusal::Domain("{name} has another number of elements")); }}')
                    sizes[per] = 1
                check = f'{v}.iter().all(|x| {{}})' if per else '{}'
                if choice:
                    word = '*x' if per else v
                    known = ' | '.join(f'{self.enum_of(("name", name))}::{variant(w)}' for w in item['one_of'])
                    if set(self.words[self.find(('name', name))]) != set(item['one_of']):
                        test = f'matches!({word}, {known})'
                        out.append(f'    if !{check.replace("{}", test, 1)} {{ return Err(Refusal::Domain("{name}: not one of its words")); }}')
                else:
                    test = f'{"x" if per else v}.is_finite()'
                    out.append(f'    if !{check.replace("{}", test, 1)} {{ return Err(Refusal::Domain("{name} is not a finite number")); }}')
        for index in set(self.d.get('indexes') or {}) - set(sizes):
            raise Untranslatable(f'no input gives the number of elements of {index}')
        known = {*self.constants, *self.inputs, *self.state}
        rules = [(r, {n.id for n in ast.walk(self.tree(r['require'])) if isinstance(n, ast.Name) and n.id in self.items}) for r in self.domain]

        def admit():
            for entry in list(rules):
                rule, names = entry
                if names <= known:
                    rules.remove(entry)
                    per = rule.get('per')
                    test = f'if !{self.formula(rule["require"], None, per)} {{ return Err(Refusal::Domain({quoted(rule["require"])})); }}'
                    out.append(f'    for ix_{per} in 0..len_{per} {{ {test} }}' if per else f'    {test}')
        admit()
        for name, item in self.equations.items():
            v, per, kind = ident(name), item.get('per'), self.type_of(name, item)
            close = '' if item['unit'] == 'choice' else 'finite'
            if 'zero' in item:
                if per:
                    raise Untranslatable(f'{name}: a balance per {per}: `between` and `zero` would need that index')
                low, high = (self.formula(e) for e in item['between'])
                text = self.selected(name, lambda t: self.formula(t))
                if 'solvable' in item:
                    out.append(f'    if !{self.formula(item["solvable"])} {{ return Err(Refusal::Domain({quoted(item["solvable"])})); }}')
                out.append(f'    let {v}: f64 = root(|{v}: f64| -> Result<f64, Refusal> {{ Ok({text}) }}, {low}, {high})?;')
            elif per:
                body = self.selected(name, lambda t: self.formula(t, name, per))
                push = f'finite({body}, "{name}")?' if close else body
                out.append(f'    let {v}: {kind} = {{ let mut list = Vec::with_capacity(len_{per}); for ix_{per} in 0..len_{per} {{ list.push({push}); }} list }};')
            else:
                body = self.selected(name, lambda t: self.formula(t, name))
                out.append(f'    let {v}: {kind} = ' + (f'finite({body}, "{name}")?;' if close else f'{body};'))
            known.add(name)
            admit()
        if rules:
            raise Untranslatable('conditions with unknown names')
        fields = []
        for n in self.d['outputs']:
            v = ident(n)
            fields.append(f'{v}: c_{v}' if n in self.constants else f'{v}: {v}.clone()' if self.items[n].get('per') else v)
        out += [f'    Ok(Outputs {{ {", ".join(fields)} }})', '}', '']
        return '\n'.join(out + self.by_name()) + '\n'

    # --- the same component for a caller that knows only names: links.rs
    def by_name(self):
        q = lambda v: json.dumps(v, ensure_ascii=False)
        indexes, rows, build = self.d.get('indexes') or {}, [], []
        for title, section in (('Inputs', self.inputs), ('State', self.state)):
            fields = []
            for n, item in section.items():
                links, run, per = item.get('from') or [], item.get('run', ''), item.get('per', '')
                links = [l if '.' in l else f'{l}.{n}' for l in ([links] if isinstance(links, str) else links)]
                runs = [run.get(l.split('.')[0], '') if isinstance(run, dict) else run for l in links]
                # a source with a word for each of its runs is one source for each
                ways = [(l, r, [w] if isinstance(w, str) else w) for l, one in zip(links, runs) for r, w in (one.items() if isinstance(one, dict) else [(one, [])])]
                links, runs, more = [w[0] for w in ways], [w[1] for w in ways], [w[2] for w in ways]
                serves = {k if '.' in k else f'{k}.{n}': [v] if isinstance(v, str) else v for k, v in (item.get('serves') or {}).items()}
                if set(serves) - set(links):
                    raise Untranslatable(f'{n}: serves names {set(serves) - set(links)}, which is no source')
                serves = [serves.get(l, []) for l in links]
                if names := item.get('names'):
                    # a run here that takes a run with another name is a source of its own, for that run alone
                    parts = []
                    for l, r, m, s in zip(links, runs, more, serves):
                        here = [n for n in s or self.d.get('runs') or ('heating', 'cooling', 'hot-water') if r == 'same' and n in names]
                        rest = [n for n in s or self.d.get('runs') or ('heating', 'cooling', 'hot-water') if n not in here]
                        parts += [(l, names[n], m, [n]) for n in here] + ([(l, r, m, rest if here else s)] if rest or not here else [])
                    links, runs, more, serves = map(list, zip(*parts))
                only = item.get('only_with') or {}
                only = {k if '.' in k else f'{k}.{n}': v for k, v in only.items()} if isinstance(only, dict) else {l: only for l in links}
                if set(only) - set(links):
                    raise Untranslatable(f'{n}: only_with names {set(only) - set(links)}, which is no source')
                only = [([only[l]] if isinstance(only.get(l), str) else only.get(l, [])) + words for l, words in zip(links, more)]
                index = indexes.get(per)
                window = index.get('window', '') if isinstance(index, dict) else ''
                first = item['initial']['is'] if isinstance(item.get('initial'), dict) else ''
                # one word for all sources, or one for each: that whose index is what the source is given for
                collect = item.get('collect') or {'': ''}
                how, what = ('sum', collect['sum']) if 'sum' in collect else next(iter(collect.items()))
                what = ' '.join(what) if isinstance(what, list) else what
                own = {} if len(collect) == 1 else {l: [w for w, index in collect.items() if self.per_of(l) in (index if isinstance(index, list) else [index])] for l in links}
                if any(w not in ([how], ['each'], []) for w in own.values()):
                    raise Untranslatable(f'{n}: collect joins its sources in ways that cannot stand together')
                apart = [l.split('.')[0] for l, w in own.items() if w == ['each']]
                choice = item['unit'] == 'choice'
                fields.append(f'{ident(n)}: v[{len(rows)}].{"word" if choice else "number"}{"s" if per else ""}("{n}")?')
                rows.append(f'    Input {{ name: {q(n)}, state: {q(title == "State")}, choice: {q(choice)}, per: {q(per)}, from: &{q(links)}, runs: &{q(runs)}, serves: &[{", ".join("&" + q(s) for s in serves)}], only: &[{", ".join("&" + q(o) for o in only)}], step: {q(item.get("step", ""))}, take: {q(item.get("take", ""))}, '
                            f'how: {q(how)}, what: {q(what)}, apart: &{q(apart)}, window: {q(",".join(window) if isinstance(window, list) else window)}, first: {q(str(first))} }},')
            build.append(f'{title} {{ {", ".join(fields)} }}')
        results = []
        for n in self.d['outputs']:
            kind = ('Ws' if self.items[n].get('per') else 'W') if self.items[n]['unit'] == 'choice' else ('V' if self.items[n].get('per') else 'N')
            r = f'r.{ident(n)}'
            results.append(f'Val::{kind}(' + {'Ws': f'{r}.iter().map(|x| x.text()).collect()', 'W': f'{r}.text()'}.get(kind, r) + ')')
        others = [(r, o) for r, v in self.readings.items() for o, x in v['options'].items() if o != v['chosen'] and x.get('effect', 'as-printed') == 'as-printed']
        return ['fn choose(o: &mut Options, reading: &str, option: &str) -> bool {', '    match (reading, option) {',
                *(f'        ({q(r)}, {q(w)}) => o.{idr(r)} = R_{idr(r)}::{variant(w)},' for r, v in self.readings.items() for w in v['options']), '        _ => return false,', '    }', '    true', '}',
                'fn call(v: &[Val], options: &[(&str, &str)]) -> Result<Vec<Val>, Refusal> {', '    let mut o = Options::default();',
                '    for (reading, option) in options { if !choose(&mut o, reading, option) { return Err(Refusal::Domain("no such option")); } }',
                f'    let r = run(&{build[0]}, &{build[1]}, &o)?;', f'    Ok(vec![{", ".join(results)}])', '}',
                f'pub static COMPONENT: Component = Component {{ name: {q(self.id)}, often: {q(self.d["how_often"]["is"])}, runs: &{q(list(self.d.get("runs") or {}))}, outputs: &{q(list(self.d["outputs"]))}, call,',
                f'    options: &[{", ".join(f"({q(r)}, {q(o)})" for r, o in others)}], inputs: &[', *rows, '] };']


def idr(reading):
    return ident(re.sub(r'[^A-Za-z0-9]', '_', reading) + '_r')


def main():
    spec, out = Path(sys.argv[1]), Path(sys.argv[2])
    names = sorted(p.stem for p in (spec / 'components').glob('*.yaml'))
    parts = {n: yaml.load((spec / 'components' / f'{n}.yaml').read_text(encoding='utf8'), Loader=getattr(yaml, 'CBaseLoader', yaml.BaseLoader)) for n in names}

    def per(link):
        of, item = link.split('.')
        return next((part[item].get('per', '') for part in (parts[of].get(k) or {} for k in ('equations', 'state', 'inputs')) if item in part), '')
    library = {n: f'{zlib.crc32(n.encode()) % PARTS:02}' for n in names}
    for name in names:
        folder = out / 'parts' / library[name]
        folder.mkdir(parents=True, exist_ok=True)
        try:
            (folder / f'{name.replace("-", "_")}.rs').write_text(Gen(parts[name], per).module())
        except (Untranslatable, SyntaxError, KeyError) as error:
            sys.exit(f'{name}: not translated: {type(error).__name__} {error}')
    for one in sorted(set(library.values())):
        (out / 'parts' / one / 'lib.rs').write_text('#![allow(non_snake_case, non_camel_case_types, non_upper_case_globals, unused, clippy::all)]\n'
                                                    + ''.join(f'pub mod {n.replace("-", "_")};\n' for n in names if library[n] == one))
    (out / 'all.rs').write_text('pub static ALL: &[&support::Component] = &[' + ', '.join(f'&part_{library[n]}::{n.replace("-", "_")}::COMPONENT' for n in names) + '];\n')
    print(len(names), 'components')


if __name__ == '__main__':
    main()
