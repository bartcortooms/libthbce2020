"""Write INPUTS.md: what must be known of an ordinary house, from the inputs of the components and inputs.yaml, which says who gives each.

    python3 spec/tools/inputs.py            write spec/INPUTS.md
    python3 spec/tools/inputs.py --check    fail if it is out of date
"""
import json
import re
import sys
from pathlib import Path

import yaml

SPEC = Path(__file__).resolve().parent.parent
LOADER = getattr(yaml, 'CBaseLoader', yaml.BaseLoader)
WHO = {'project': 'Project', 'product': 'Product', 'th-bat': 'Th-Bat rules', 'timetable': 'Timetable', 'weather': 'Weather', 'regulation': 'Regulation'}      # and run, which nobody gives
MARKS = ('<!-- inputs: written by tools/inputs.py -->', '<!-- end -->')


def load(path):
    return yaml.load((SPEC / path).read_text(encoding='utf8'), Loader=LOADER)


def names_in(part):
    """Every name of a component in the lists of order.yaml."""
    if isinstance(part, str):
        yield part.split('@')[0]
    else:
        for x in part.values() if isinstance(part, dict) else part:
            yield from names_in(x)


def given_by_files(components):
    """The inputs with a link that a file of the known homes gives all the same, because no component of the home calculates them. As (component, input)."""
    found = set()

    def look(part):
        for key, value in part.items():
            if key in components and isinstance(value, dict):
                found.update((key, i) for i in value if i in components[key]['inputs'])
            elif isinstance(value, dict) and key not in ('not_there', 'about', 'arrangements'):
                look(value)
    for path in sorted((SPEC / 'year').glob('house-*.json')):
        look(json.loads(path.read_text(encoding='utf8')))
    house = json.loads((SPEC / 'year' / 'house.json').read_text(encoding='utf8'))
    parts = [house[p] for p in ('house', 'every_wall', 'every_bridge', 'every_window')] + [x for p in ('walls', 'bridges', 'windows') for x in house[p]]
    names = {name for part in parts for name in part}
    return found | {(c, i) for c, body in components.items() for i in body['inputs'] if i in names}


def asked(components, listed):
    """{component: [the inputs that somebody or something outside the components must give]} for the components of `listed`."""
    by_file = given_by_files(components)
    return {c: [i for i, field in components[c]['inputs'].items() if 'from' not in field or (c, i) in by_file] for c in listed}


def assigned(entry, inputs):
    """{input: who} for one component, and the names of `entry` that are not asked."""
    other = {i: who for who, names in (entry.get('except') or {}).items() for i in names}
    return {i: other.get(i, entry['who']) for i in inputs}, sorted(set(other) - set(inputs))


def meaning(field):
    """The first sentence, and each other one that gives a conventional or a default value."""
    sentences = re.split(r'(?<=[.)]) (?=[A-Z])', ' '.join(field['meaning'].split()))
    text = ' '.join([sentences[0], *(s for s in sentences[1:] if re.search(r'convention|default|if nothing is known', s) and not s.startswith('See the'))]).rstrip('.').replace('|', '\\|')
    return text if text.startswith('m²') else text[0].upper() + text[1:]


def rows_of(component, who):
    """[unit, giver, [names], meaning]. An input whose meaning only says that it is like the one before it stands in the row of that one."""
    rows = []
    for name, giver in who.items():
        field = component['inputs'][name]
        if giver == 'run':
            continue
        like = re.match(r'(the same|likewise)(,| for| at| in| between| outside| to|$)', field['meaning'])
        if like and rows and rows[-1][:2] == [field['unit'], giver]:
            rows[-1][2].append(name)
            if not re.match(r'(the same|likewise)( for column|, likewise|$)', field['meaning']):
                rows[-1][3] += f'. `{name}`: {meaning(field)[0].lower() + meaning(field)[1:]}'
        else:
            rows.append([field['unit'], giver, [name], meaning(field)])
    return rows


def faults(components, sections):
    listed = [c for s in sections for c in s['components']]
    wanted = {n for n in names_in(load('year/order.yaml')) if n in components}
    found = [f'{c}: twice in inputs.yaml' for c in {c for c in listed if listed.count(c) > 1}] + [f'{c}: no such component' for c in listed if c not in components]
    if found:
        return found
    found = [f'{c}: a known year runs it and inputs.yaml does not have it' for c, inputs in asked(components, sorted(wanted - set(listed))).items() if inputs]
    for section in sections:
        for c, inputs in asked(components, section['components']).items():
            entry = section['components'][c]
            who, unknown = assigned(entry, inputs)
            found += [f'{c}.{i}: in inputs.yaml, but nobody has to give it' for i in unknown]
            found += [f'{c}.{i}: who is {w}?' for i, w in who.items() if w not in (*WHO, 'run')]
    return found


def tables(components, sections, once):
    """`once`: names that mean the same thing in every component. They have one row, which names all these components."""
    text, seen = '', {}
    for section in sections:
        for c, inputs in asked(components, section['components']).items():
            for i in inputs:
                if i in once:
                    seen.setdefault(i, []).append(c)
    for section in sections:
        text += f"\n### {section['name']}\n\n" + (f"{section['intro']}\n\n" if section.get('intro') else '') + '| Input | Unit | Who gives it | What it is | Component |\n| --- | --- | --- | --- | --- |\n'
        for c, inputs in asked(components, section['components']).items():
            for unit, giver, names, what in rows_of(components[c], assigned(section['components'][c], inputs)[0]):
                if names[0] in once and seen[names[0]][0] != c:
                    continue
                also = [x for n in names for x in seen.get(n, [])[1:]]
                links = ', '.join(f'[{x}](components/{x}.yaml)' for x in dict.fromkeys([c, *also]))
                text += f"| {', '.join(f'`{n}`' for n in names)} | {unit} | {WHO[giver]} | {what} | {links} |\n"
    return text


def render(page):
    components = {p.stem: load(f'components/{p.name}') for p in sorted((SPEC / 'components').glob('*.yaml'))}
    data = load('inputs.yaml')
    sections = data['sections']
    wrong = faults(components, sections)
    if wrong:
        sys.exit('\n'.join(wrong))
    before, rest = page.split(MARKS[0])
    return before + MARKS[0] + '\n' + tables(components, sections, data['once']) + MARKS[1] + rest.split(MARKS[1])[1]


if __name__ == '__main__':
    path = SPEC / 'INPUTS.md'
    now = path.read_text(encoding='utf8')
    new = render(now)
    if '--check' in sys.argv[1:]:
        sys.exit(0 if new == now else 'INPUTS.md is out of date: run spec/tools/inputs.py')
    path.write_text(new, encoding='utf8')
