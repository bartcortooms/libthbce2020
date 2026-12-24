"""Write what can be counted: the equations of each component and the counts in STATUS.md, the table of COVERAGE.md, and two lines of README.md.

    python3 spec/tools/coverage.py            write them
    python3 spec/tools/coverage.py --check    fail if one is out of date

The numbers come from the `eq` fields of the components that have a row in STATUS.md, from repeats.yaml, and from
sheets.yaml, which says which numbers each sheet prints. Everything else in these files is written by hand and stays:
in COVERAGE.md the title of a sheet and its last cell, in STATUS.md all other cells. A line of repeats.yaml goes
once a component cites its number.
"""
import re
import sys

import yaml

import repeats
from repeats import EQ, PARTS, SPEC, listed, numbers, read

ROW = re.compile(r'^\| (\[([\w-]+)\]\(components/[\w-]+\.yaml\)[^|]*) \| ([^|]*) \|', re.M)
SHEET = re.compile(r'^\| (\d+\.\d+) \| ([^|]*) \|.*\| ([^|]*) \|$', re.M)
COUNTS = re.compile(r'(<!-- (\w+): written by tools/coverage.py -->).*?(<!-- end -->)', re.S)

SHARED = 3  # an equation that more components cite, such as a rule for reading a table, belongs to none of them


def ranges(found):
    runs = []
    for number in sorted(found):
        if runs and number == runs[-1][1] + 1:
            runs[-1][1] = number
        else:
            runs.append([number, number])
    return ', '.join(str(a) if a == b else f'{a}–{b}' for a, b in runs)


def citations(node):
    """(number, pages) of every `eq` field."""
    if isinstance(node, dict):
        pages = [int(page) for page in re.findall(r'\d+', str(node.get('page', '')))]
        yield from ((number, pages) for number in numbers(node.get('eq', '')))
    for value in node.values() if isinstance(node, dict) else node if isinstance(node, list) else []:
        yield from citations(value)


def fields(node):
    """The text of every `eq` field."""
    if isinstance(node, dict) and 'eq' in node:
        yield str(node['eq'])
    for value in node.values() if isinstance(node, dict) else node if isinstance(node, list) else []:
        yield from fields(value)


def without_cited(text, components):
    """repeats.yaml without the numbers that a component cites by now."""
    known = {number for component in components.values() for number, _ in cited_by(component)}
    return re.sub(r'^  (\d+): .*\n', lambda m: '' if int(m[1]) in known else m[0], text, flags=re.M)


def listed_names(names):
    return ', '.join(names[:-1]) + f' and {names[-1]}' if len(names) > 1 else ''.join(names)


def checked(text, unlisted):
    """How many components had each check, from the cells of STATUS.md that are written by hand, and the files in components/ without a row."""
    rows = [[cell.strip() for cell in line.strip().strip('|').split(' | ')] for line in text.splitlines() if ROW.match(line)]

    def without(column, *words):
        return [ROW.match(f'| {row[0]} | x |')[2] for row in rows if row[column].startswith(words)]

    def but(names):
        return f'all {len(rows)} components' if not names else f'{len(rows) - len(names)} of {len(rows)} components, all but {listed_names(names)}'

    apart = without(6, 'Has none', 'No counterpart', 'Not compared', 'Leaves', '–')
    words = [f'- **Read blind:** {but(without(2, "None"))}.',
             f'- **Reviewed:** {but(without(3, "No"))}.',
             f'- **Planted errors:** the tests notice every one in {len(without(4, "0"))} components. In the others the column says how many they miss.',
             f'- **Implemented blind:** {but(without(5, "No"))}.',
             f'- **Compared with the library in `src/`:** {len(rows) - len(apart)} components, some of them in part. For the other {len(apart)} the library has nothing to compare, or nobody compared.']
    if unlisted:
        words.append(f'- **Not finished:** {listed_names(sorted(unlisted))}. They are in `components/` but have no row here, and nothing on this page or in the other lists counts them.')
    return '\n'.join(words)


def extent(components, done, every):
    return (f'It has {len(components)} components. They cite {len(done):,} of the {len(every):,} numbered equations of the Annexe, and most of the others repeat one of these or need no calculation. '
            '[COVERAGE.md](COVERAGE.md) goes through the sheets, and says [what is not there yet](COVERAGE.md#what-a-project-needs-that-is-not-there-yet).')


def write(text, said):
    return COUNTS.sub(lambda m: f'{m[1]}\n{said[m[2]]}\n{m[3]}', text)


def of_annexe(component):
    return str(component['source'].get('text')).startswith('Annexe III')


def cited_by(component):
    return list(citations({part: component.get(part) for part in PARTS if component.get(part)})) if of_annexe(component) else []


def repeated_in(components, lines):
    """For each component the numbers that print one of its equations again."""
    found = {name: set() for name in components}
    home = {}
    for name, component in components.items():
        for number, _ in cited_by(component):
            home.setdefault(number, set()).add(name)
    for number, line in ((n, line) for group in lines.values() for n, line in group.items() if line['kind'] == 'repeats'):
        places = {place.split('.')[0] for place in listed(line.get('in'))}
        for original in [] if places else listed(line['of']):
            if len(home.get(original, ())) <= SHARED:
                places |= home.get(original, set())
        for name in places:
            if name in found:
                found[name].add(number)
    return found


def equations(name, component, again, words):
    own = ranges({number for number, _ in cited_by(component)})
    text = ', '.join(part for part in (own, words.get(name)) if part) or 'None with a number'
    return text + (f'; repeats {ranges(again)}' if again else '')


def status(text, components, lines, words):
    again = repeated_in(components, lines)
    return ROW.sub(lambda m: f'| {m[1]} | {equations(m[2], components[m[2]], again[m[2]], words)} |', text)


def placed(components, sheets):
    """Which components cite each number of each sheet. Of a number on two sheets the page decides."""
    where = {}
    for sheet, data in sheets.items():
        for number in numbers(data.get('numbers', '')):
            where.setdefault(number, []).append(sheet)

    def away(sheet, pages):
        first, last = sheets[sheet]['pages']
        return min([max(first - page, page - last, 0) for page in pages] or [0])

    found, unknown = {}, []
    for name, component in components.items():
        for number, pages in cited_by(component):
            if number in where:
                found.setdefault((min(where[number], key=lambda sheet: away(sheet, pages)), number), set()).add(name)
            else:
                unknown.append(f'{name} cites Eq. {number}, which no sheet has')
    return found, unknown


def coverage(text, components, lines, sheets):
    cited, unknown = placed(components, sheets)
    if unknown:
        sys.exit('\n'.join(sorted(set(unknown))))
    named = {sheet: set() for sheet in sheets}
    for name, component in components.items():
        if of_annexe(component):
            source = component['source']
            for sheet in re.findall(r'(?<![\d.])(\d{1,2}\.\d{1,2})(?!\d)', f"{source.get('section')} {source.get('sheet')}"):
                named.get(sheet, set()).add(name)
    empty, total = [], {'again': 0, 'missing': 0, 'left': 0}

    def row(match):
        sheet, title, remark = match.groups()
        every, sorted_out = numbers(sheets[sheet].get('numbers', '')), lines.get(sheet, {})
        have = {number for number in every if (sheet, number) in cited}
        missing = {number for number, line in sorted_out.items() if line['kind'] == 'missing'}
        again, left = set(sorted_out) - missing, every - have - set(sorted_out)
        total['again'] += len(again)
        total['missing'] += len(missing)
        total['left'] += len(left)
        if not have and not named[sheet]:
            empty.append(sheet)
        cells = [sheet, title, '–'.join(map(str, sheets[sheet]['pages'])), f'{len(have)} of {len(every)}' if every else 'none',
                 ', '.join(f'[{name}](components/{name}.yaml)' for name in sorted(named[sheet])) or '–',
                 str(len(again) or '–'), ranges(missing) or '–', ranges(left) or '–', remark]
        return f'| {" | ".join(cells)} |'

    text = SHEET.sub(row, text)
    every = set().union(*(numbers(data.get('numbers', '')) for data in sheets.values()))
    done = {number for _, number in cited}
    said = {
        'summary': f'**{len(done):,} of {len(every):,} equation numbers are cited (about {100 * len(done) / len(every):.0f} %). '
                   f'{len(SHEET.findall(text)) - len(empty)} of the {len(SHEET.findall(text))} sheets in the table have a component or a cited equation.**'
                   + (f' The remark of {listed_names(empty)} says why there is none.' if empty else ''),
        'counts': f'- The equation numbers of the Annexe run from {min(every)} to {max(every):,}.\n'
                  f'- {len(done):,} are cited by at least one of the {len(components)} components.\n'
                  f'- Of the others, {total["again"]} repeat another equation or need no calculation, missing: {total["missing"]}, '
                  f'and not looked at one by one: {total["left"]}. A number on two sheets counts twice here.',
    }
    return write(text, said)


def main(check):
    before = {name: (SPEC / name).read_text(encoding='utf8') for name in ('STATUS.md', 'COVERAGE.md', 'README.md', 'repeats.yaml')}
    data = read(SPEC / 'sheets.yaml')
    components = {match[2]: read(SPEC / 'components' / f'{match[2]}.yaml') for match in ROW.finditer(before['STATUS.md'])}
    after = {'repeats.yaml': without_cited(before['repeats.yaml'], components)}
    lines = {sheet: group or {} for sheet, group in yaml.safe_load(after['repeats.yaml']).items()}
    faults = [f'{name}: eq has "{text}". Write only numbers there, as in 12, 14 to 16, and the rest under basis, table or section'
              for name, component in components.items() for text in fields(component) if not EQ.fullmatch(text)]
    faults += [f'sheets.yaml has words for {name}, which has no row in STATUS.md' for name in data['words'] if name not in components]
    every = {path.stem: read(path) for path in (SPEC / 'components').glob('*.yaml')}
    faults += repeats.check(lines, {**every, **components}, finished=components)
    if faults:
        sys.exit('\n'.join(faults))
    after['STATUS.md'] = write(status(before['STATUS.md'], components, lines, data['words']), {'checked': checked(before['STATUS.md'], every.keys() - components.keys())})
    numbered = set().union(*(numbers(sheet.get('numbers', '')) for sheet in data['sheets'].values()))
    cited = {number for component in components.values() for number, _ in cited_by(component)}
    after['README.md'] = write(before['README.md'], {'extent': extent(components, cited, numbered)})
    after['COVERAGE.md'] = coverage(before['COVERAGE.md'], components, lines, data['sheets'])
    old = [name for name in after if after[name] != before[name]]
    if check and old:
        sys.exit(f'{" and ".join(old)} out of date: run python3 spec/tools/coverage.py')
    for name in old:
        (SPEC / name).write_text(after[name], encoding='utf8')
    print(f'{", ".join(after)}: ok' if not old else f'{" and ".join(old)}: written')


if __name__ == '__main__':
    main('--check' in sys.argv[1:])
