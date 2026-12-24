"""Check repeats.yaml: what the equation numbers are that no component cites.

  repeats.py            check every line, and count them by sheet
  repeats.py --missing  list what is missing

repeats.yaml has one line for each number, below its sheet (fiche):
  page     the page of the PDF
  kind     repeats | renames | setting | start | overwritten | says | used | missing
  of       the number or numbers that it repeats
  in       component, or component.result, that calculates it. Needed where `of` does not lead to one
  compare  only with `of`: identical | names (other names or indices, same calculation) | differs
  reading  for a difference that is a contradiction: component.reading, which tells it and chooses
  prints   what the page prints, in plain text, where nothing is repeated
  note     what a reader needs beyond that. For `missing`: what it does and which buildings have it
"""
import argparse
import re
import sys
from collections import Counter
from pathlib import Path

import yaml

SPEC = Path(__file__).resolve().parent.parent
LOADER = getattr(yaml, 'CSafeLoader', yaml.SafeLoader)
KINDS = ('repeats', 'renames', 'setting', 'start', 'overwritten', 'says', 'used', 'missing')
COMPARE = ('identical', 'names', 'differs')
FIELDS = {'page', 'kind', 'of', 'in', 'compare', 'reading', 'prints', 'note'}
EQ = re.compile(r'\d+( to \d+)?((, | and |, and )\d+( to \d+)?)*')
PARTS = ('constants', 'inputs', 'state', 'equations', 'domain', 'functions', 'tables', 'runs')


def read(path):
    return yaml.load(path.read_text(encoding='utf8'), Loader=LOADER)


def numbers(text):
    """The equation numbers of an `eq` field: 12, 14 to 16. EQ tells whether a field has this form."""
    found = set()
    for first, last in re.findall(r'(\d+)(?: to (\d+))?', str(text)):
        found |= set(range(int(first), int(last or first) + 1))
    return found


def cited(node):
    found = set()
    if isinstance(node, dict):
        found |= numbers(node.get('eq', ''))
        for value in node.values():
            found |= cited(value)
    elif isinstance(node, list):
        for value in node:
            found |= cited(value)
    return found


def names_in(component):
    """Everything in a component that `in` can name."""
    return {name for part in PARTS[:4] + PARTS[5:7] for name in (component.get(part) or {}) if isinstance(component.get(part), dict)}


def listed(value):
    return [] if value is None else value if isinstance(value, list) else [value]


def check(lines, components, finished=None):
    """The faults of repeats.yaml, in words. Only the components in `finished` count as citing a number."""
    faults, seen = [], {}
    by_component = {name: cited({part: c.get(part) for part in PARTS if c.get(part)}) for name, c in (finished or components).items()
                    if str(c['source'].get('text')).startswith('Annexe III')}
    known = set().union(*by_component.values()) if by_component else set()
    entries = {number: line for sheet in lines.values() for number, line in sheet.items()}
    for sheet, group in lines.items():
        for number, line in group.items():
            at = f'{sheet} Eq. {number}'
            if number in seen:
                faults.append(f'{at}: also below {seen[number]}')
            seen[number] = sheet
            if number in known:
                faults.append(f'{at}: a component cites it now. Remove the line')
            if set(line) - FIELDS or line.get('kind') not in KINDS or not isinstance(line.get('page'), int):
                faults.append(f'{at}: unknown field or kind, or no page')
                continue
            kind, of = line['kind'], listed(line.get('of'))
            if kind == 'repeats' and not of:
                faults.append(f'{at}: repeats what?')
            if bool(of) != ('compare' in line) or line.get('compare', 'names') not in COMPARE:
                faults.append(f'{at}: `compare` goes with `of`')
            for original in of:
                trail = {number}
                while original not in known:      # an original that is itself a repeat leads on to a cited one
                    after = listed(entries.get(original, {}).get('of'))
                    if original in trail or not after:
                        if not line.get('in') and not entries.get(original, {}).get('in') and kind != 'missing':
                            faults.append(f'{at}: Eq. {original} is cited nowhere')
                        break
                    trail.add(original)
                    original = after[0]
            if kind in ('used', 'renames', 'overwritten') and not of and not line.get('in'):
                faults.append(f'{at}: `{kind}` needs `of` or `in`')
            for place in listed(line.get('in')):
                name, _, result = place.partition('.')
                if name not in components or result and result not in names_in(components[name]):
                    faults.append(f'{at}: there is no {place}')
            if 'reading' in line:
                name, _, reading = line['reading'].partition('.')
                if reading not in (components.get(name, {}).get('readings') or {}):
                    faults.append(f'{at}: there is no reading {line["reading"]}')
            if (kind == 'missing' or line.get('compare') == 'differs' and 'reading' not in line) and not line.get('note'):
                faults.append(f'{at}: needs a note')
    return faults


def files():
    """All components, and those that count: the ones with a row in STATUS.md. The others are drafts."""
    components = {path.stem: read(path) for path in sorted((SPEC / 'components').glob('*.yaml'))}
    listed_there = re.findall(r'^\| \[([\w-]+)\]\(components/', (SPEC / 'STATUS.md').read_text(encoding='utf8'), re.M)
    return components, {name: components[name] for name in listed_there if name in components}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--missing', action='store_true', help='list what is missing')
    args = parser.parse_args(argv)
    lines = read(SPEC / 'repeats.yaml')
    faults = check(lines, *files())
    for fault in faults:
        print(fault)
    if args.missing:
        for sheet, group in lines.items():
            for number, line in group.items():
                if line['kind'] == 'missing':
                    print(f'{sheet} Eq. {number}, p. {line["page"]}: {line.get("note", "")}')
    else:
        for sheet, group in lines.items():
            count = Counter(line.get('kind') for line in group.values())
            print(f'{sheet}: ' + ', '.join(f'{count[kind]} {kind}' for kind in KINDS if count[kind]))
    total = Counter(line.get('kind') for group in lines.values() for line in group.values())
    print(f'{sum(total.values())} numbers, {total["missing"]} missing, {len(faults)} faults')
    return 1 if faults else 0


if __name__ == '__main__':
    sys.exit(main())
