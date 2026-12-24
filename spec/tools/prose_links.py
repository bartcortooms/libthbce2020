"""Compare what the components say about each other in words with their links, and find results that nobody takes.

    python3 spec/tools/prose_links.py           fails on a finding that prose_links.yaml does not explain, and on an explanation that is no longer needed
    python3 spec/tools/prose_links.py --all     also the findings that it explains

Three questions. A yes needs a link, or a line with the reason in prose_links.yaml:
1. goes-to:  how_to_use says that a result goes to another component, and nothing there takes it from here.
2. comes-from: an input without `from` names in its meaning a result of another component.
3. untaken:  no component takes a result, and nothing says for whom it is.
It reads words and calculates nothing, so a sentence can escape it: name the result and the component in one sentence.
"""
import argparse
import re
import sys
from pathlib import Path

import yaml

SPEC = Path(__file__).resolve().parent.parent
EXCEPTIONS = Path(__file__).with_suffix('.yaml')
LOADER = getattr(yaml, 'CBaseLoader', yaml.BaseLoader)
WORD = re.compile(r'[A-Za-z_]\w*')
# A sentence that hands something on, and not one that only names two components
HANDS_ON = re.compile(r'\b(go|goes|pass|passes|give|gives|take|takes|add|adds|added|replace|replaces|needs?|belongs?|counts?)\b', re.I)
SENTENCE = re.compile(r'(?<=[.:;])\s+(?=[A-Za-z(])')
KINDS = ('goes-to', 'comes-from', 'untaken')


def listed(value):
    return [] if not value else [value] if isinstance(value, str) else list(value)


def load(folder):
    return {path.stem: yaml.load(path.read_text(encoding='utf8'), Loader=LOADER) for path in sorted(folder.glob('*.yaml'))}


def fields(component):
    """The inputs and the state: (name, field)."""
    return [(name, field) for part in ('inputs', 'state') for name, field in (component.get(part) or {}).items() if isinstance(field, dict)]


def links(components):
    """(source, result) -> the components that take it."""
    found = {}
    for name, component in components.items():
        for item, field in fields(component):
            for source in listed(field.get('from')):
                other, _, result = source.partition('.')
                found.setdefault((other, result or item), set()).add(name)
    return found


def findings(components):
    """What the three questions find: (kind, key, text). The key is what prose_links.yaml names."""
    taken, found = links(components), []
    names = re.compile(r'(?<![\w.-])(' + '|'.join(map(re.escape, sorted(components, key=len, reverse=True))) + r')(?![\w-])')
    results = {name: set(listed(component.get('outputs'))) for name, component in components.items()}
    for name, component in components.items():
        for sentence in SENTENCE.split(' '.join(str(component.get('how_to_use', '')).split())):
            if not HANDS_ON.search(sentence):
                continue
            mine = [word for word in dict.fromkeys(WORD.findall(sentence)) if word in results[name]]
            for other in dict.fromkeys(names.findall(sentence)):
                # One link is enough: a sentence often names several results and several takers
                if other != name and mine and not any(other in taken.get((name, result), ()) for result in mine):
                    found.append(('goes-to', f'{name} > {other}', f'{", ".join(mine)}: {sentence}'))
        for item, field in fields(component):
            if field.get('from'):
                continue
            for sentence in SENTENCE.split(field.get('meaning', '')):
                words = dict.fromkeys(WORD.findall(sentence))
                for other in dict.fromkeys(names.findall(sentence)):
                    given = [word for word in words if word in results[other]] if other != name else []
                    if given:
                        found.append(('comes-from', f'{name}.{item}', f'{", ".join(given)} of {other}: {sentence}'))
        found += [('untaken', f'{name}.{result}', '') for result in listed(component.get('outputs')) if not taken.get((name, result))]
    return found


def explained(exceptions, components):
    """The keys that prose_links.yaml explains. `untaken` lists the results of each component below their reason."""
    keys = {(kind, key) for kind in KINDS[:2] for key in exceptions.get(kind) or {}}
    for group in exceptions.get('untaken') or []:
        for name, chosen in group['results'].items():
            keys |= {('untaken', f'{name}.{result}') for result in (listed((components.get(name) or {}).get('outputs')) if chosen == 'all' else listed(chosen))}
    return keys


def feeds_its_own(component, result):
    """Another equation of the same component uses this result."""
    word = re.compile(rf'(?<!\w){re.escape(result)}(?!\w)')
    prose = {'meaning', 'basis', 'because', 'unit', 'eq', 'page'}
    return any(word.search(str(value)) for name, field in (component.get('equations') or {}).items() if name != result and isinstance(field, dict)
               for key, value in field.items() if key not in prose)


def not_inside(exceptions, components):
    """Results in a group marked `inside` that no other equation of their component uses, so that the reason is not true."""
    return [f'{name}.{result}' for group in exceptions.get('untaken') or [] if group.get('inside') for name, chosen in group['results'].items()
            for result in listed(chosen) if name in components and not feeds_its_own(components[name], result)]


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--all', action='store_true', help='also what prose_links.yaml explains')
    parser.add_argument('--spec', type=Path, default=SPEC, help='another folder with components')
    args = parser.parse_args(argv)
    components = load(args.spec / 'components')
    exceptions = yaml.load(EXCEPTIONS.read_text(encoding='utf8'), Loader=LOADER) or {}
    known, untrue = explained(exceptions, components), not_inside(exceptions, components)
    found = findings(components)
    new = [item for item in found if item[:2] not in known]
    for kind, key, text in found if args.all else new:
        print(f'{kind}: {key}{" | " + text if text else ""}')
    stale = sorted(known - {item[:2] for item in found})
    for kind, key in stale:
        print(f'{kind}: {key} is explained in {EXCEPTIONS.name}, but nothing is found there any more: remove the line')
    for key in untrue:
        print(f'untaken: {key} is listed as used inside its component, but no other equation there uses it')
    print(f'{len(components)} components, {len(found)} findings, {len(new)} without an explanation, {len(stale)} explanations too many')
    return 1 if new or stale or untrue else 0


if __name__ == '__main__':
    sys.exit(main())
