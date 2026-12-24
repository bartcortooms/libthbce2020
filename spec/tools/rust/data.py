"""Writes the house, the timetables and the weather of a run as plain lines for the program: data.py SPEC FOLDER RUN [HOUSE]
The line `arrangements` of a scope has the words of only_with that are true there.
RUN is bbio, element, heat-pump, cooled, buffer, flats, stove, dh, or dh- and one of the six homes with equipment, HOUSE one of HOUSES. A line of house.txt: scope, input, L for a list or S, values.
Scopes: * the house, w0 an element, a component, or component#use. In a home with several groups of rooms also g0 a group, g0/w0 its window and component#g0."""
import json
import math
import sys
from pathlib import Path


def windows_twice(H):
    for w in H['windows']:
        w['A_b'], w['l_p'] = 2 * w['A_b'], 2 * w['l_p']
    for w, d in zip(H['walls'], (8, 4, 2, 4)):
        w['A_k'] -= d


def quarter_turn(H):
    for w in H['walls'] + H['bridges'] + H['windows']:
        for k in ('alpha', 'alpha_b'):
            if k in w and w.get('beta_k') != 0:
                w[k] = (w[k] + 90) % 360


def mass(daily, two_weeks=None, area=0):   # areas of the Th-Bat rules, as long-heat-storage gives them
    def change(H, D, W):
        H['house']['inertia'] = daily
        if two_weeks:
            D['house']['long-heat-storage'].update(inertia_seq=two_weeks, A_ms_surf=area, A_ma_surf=area)
    return change


def warmer(kelvin):
    return lambda H, D, W: W.update(mean=f"{W['mean']} + {kelvin}")


# Invented, one change each. None is a real building.
HOUSES = {
    'base': lambda H, D, W: None,
    'heavy': mass('very-heavy', 'heavy', 3),
    'light': mass('very-light', 'light', 2),
    'large-windows': lambda H, D, W: windows_twice(H),
    'turned': lambda H, D, W: quarter_turn(H),
    'cold': warmer(-4),
    'warm': warmer(4),
    'medium-heavy': mass('medium', 'heavy', 3),     # these two differ in the summer comfort only
    'medium-medium': mass('medium', 'medium', 2.5),
}


def write(spec, folder, run, house='base'):
    out = Path(folder)
    out.mkdir(parents=True, exist_ok=True)

    def read(name):
        return json.loads((Path(spec) / 'year' / f'{name}.json').read_text())
    H, S, W, C, D = map(read, ('house', 'scenarios', 'weather', 'house-cep', 'house-dh'))
    summer, heater = run.startswith('dh'), run.removeprefix('dh-')
    other = None
    if heater in ('cooled', 'buffer', 'flats', 'stove'):      # the run element with a few differences, or without its heater
        other, heater = read(f'house-{heater}'), 'flats' if heater == 'flats' else 'element'
    groups = other.get('groups', []) if other else []
    own = [p for p in ('stove', 'radiators', 'collectors', 'panels') if other and p in other]      # parts of a home without heating pipes
    if own:
        for of, name in ((C, 'heating'), (C['not_there'], 'heating'), (C['arrangements'], 'heating'), (C['house'], 'temperatures-of-the-heating-pipes'), (C['house'], 'losses-of-the-heating-pipes')):
            of.pop(name)
    equations = {}
    for k, v in W['equations'].items():
        if summer and k == 'c':
            equations |= D['weather']['new_equation']
        equations[k] = D['weather']['changed_equations'].get(k, v) if summer else v
    HOUSES[house](H, D, equations)
    new = other.get('replaced', {}) if other else {}
    if ('Th-D' if summer else 'Th-C') not in new.get('in', []):
        new = {}
    for d in (H['house'], H['bbio'], H['every_wall'], H['every_bridge'], H['every_window'], H['without_effect']['values'], C['replaced'], D['replaced']):
        d.update({k: v for k, v in new.items() if k in d and k not in ('about', 'in')})
    for part in ('every_wall', 'every_bridge', 'every_window'):
        H[part].update(new.get(part, {}))

    def elements(kind, common, of):
        return [{**common, 'beta': x.get('beta_k', x.get('beta_b')), **({'alpha': x['alpha_b']} if 'alpha_b' in x else {}), **x} for x in ({**common, **e} for e in of[kind])]
    without = H['without_effect']['values']
    parts = [('*', H['house']), ('*', H['not_there']['values']), ('*', H['bbio']), ('*', without), ('*', S['values'])]
    for g, of in [(f'g{n}', x) for n, x in enumerate(groups)] or [('', H)]:
        walls = elements('walls', {**H['every_wall'], **{k: without[k] for k in ('S_f_c_v_k', 'S_f_e_v_k')}}, of)
        bridges, windows = elements('bridges', H['every_bridge'], of), elements('windows', H['every_window'], of)
        for letter, rows, takers in (('k', walls, ['opaque-walls']), ('l', bridges, ['thermal-bridges']), ('w', windows, ['window-airflow', 'group-windows'])):
            parts += [(f'{g}/{letter}{n}' if g else f'{letter}{n}', r) for n, r in enumerate(rows)]
            parts += [(f'{t}#{g}' if g else t, {k: [r[k] for r in rows] for k in rows[0] if all(k in r for r in rows)}) for t in takers]
        if g:
            parts += [(g, of['house'])] + [(f'{component}#{g}', values) for component, values in of['components'].items()]
    # the summer year of a house with pipes and a tank takes from house-dh.json only the components that house-cep.json does not have
    files = ([D] if summer else []) + ([C] if heater in ('element', 'heat-pump', 'flats') else [])
    if len(files) == 2:
        there = {**C['house'], **C['not_there']['house']}
        files[0] = {'house': {k: v for k, v in D['house'].items() if k not in there}, 'not_there': {}}
    if files:
        parts.append(('*', (D if summer else C)['replaced']))
    if other:
        files.append(other)
    words = {}      # what is true of the house, the generations and the heater: a later file replaces the list of a part
    for file in [H, *files]:
        words |= {part: list_ for part, list_ in file.get('arrangements', {}).items() if part in ('house', 'generation', 'heating', 'second', 'hot-water', 'hot-water/base', heater, *own)}
    parts += [('*', {'arrangements': words.get('house', [])}), *((part, {'arrangements': words.get(part, [])}) for part in ('generation', 'heating', 'second', 'hot-water/base', *own)),
              ('hot-water', {'arrangements': words.get('hot-water', []) + words.get(heater, [])})]
    if own:      # the plane of the collectors and that of the panels are surfaces, like a wall
        parts += [('emitters', {'generation': other['emitters']['generation']})] + [(f'emitter{n}', {'arrangements': of}) for n, of in enumerate(other['emitters']['arrangements'])]
        parts += [(p, other[p].pop('plane')) for p in own if 'plane' in other[p]] + [(p, {'part_of': other[p].pop('part_of')}) for p in own if 'part_of' in other[p]]
    for file in files:
        for part, use in [('house', ''), ('heating', '#heating'), *([('heating', '#second'), ('second', '#second')] if groups else []), ('cooling', '#heating/cooling'), ('hot-water', '#hot-water'), (heater, '#hot-water'), *((p, f'#{p}') for p in own)]:
            for d in (file.get(part, {}), file['not_there'].get(part, {})):
                parts += [(component + use, values) for component, values in d.items() if component != 'about']
    text = lambda x: 'NaN' if x is None else repr(x) if isinstance(x, float) else str(x).replace(' ', '~')
    (out / 'house.txt').write_text(''.join(
        f'{scope} {k} {"L" if isinstance(v, list) else "S"} ' + ','.join(map(text, v if isinstance(v, list) else [v])) + '\n'
        for scope, d in parts for k, v in d.items() if k not in ('about', 'name', 'in')))

    table = lambda rows: ' '.join(','.join(map(str, r)) for r in rows)
    (out / 'tables.txt').write_text(''.join(f'{a}_s_{b} {table(t["week"])}\n{a}_a_{b} {table(t["year"])}\n' for (a, b), t in ((k.split('_'), t) for k, t in S['tables'].items())))

    known = {k: getattr(math, k) for k in 'sin cos tan asin acos atan exp log sqrt floor'.split()}
    known |= dict(max=max, min=min, abs=abs, pi=lambda: math.pi, cloud=[W['tables']['cloud']['values'][str(n)] for n in range(11)])
    code = [(k, compile(v, k, 'eval')) for k, v in equations.items()]
    lines = [' '.join(W['outputs'])]
    for h in range(1, 8761):
        now = {**known, 'h': h}
        for k, formula in code:
            now[k] = eval(formula, {}, now)
        lines.append(' '.join(repr(float(now[k])) for k in W['outputs']))
    (out / 'weather.txt').write_text('\n'.join(lines) + '\n')


if __name__ == '__main__':
    write(*sys.argv[1:])
