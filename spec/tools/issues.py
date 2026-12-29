"""Write ISSUES.md and issues/: every place where the official text is unclear, from the readings of the finished components.

    python3 spec/tools/issues.py            write spec/ISSUES.md and spec/issues/
    python3 spec/tools/issues.py --check    fail if a file is out of date, missing or left over

chapters.yaml says how the entries are divided into files.
"""
import re
import sys

import yaml

from pages import SPEC, division, file_of, inside, main, section
from thspec import read_yaml

KINDS = {
    'error': ('Errors', 'Followed as printed, the formulas give a result that cannot be right, such as heat that disappears'),
    'contradiction': ('Contradictions', 'Two places in the text disagree'),
    'gap': ('Gaps', 'The text does not say what to do, or leaves something undefined'),
    'wording': ('Unclear wording', 'A name or a sign can be misread, and the rest of the text settles it'),
}
HEAD = """# Problems in the official text

Places where Annexe III, as printed, contradicts itself, leaves something out, or can be read in more than one way. What the specification does there is our choice, not an official answer, unless the status says otherwise.

**This list is long, and there will be problems that we have not found.** The entries are in the folder [issues](issues), divided by [chapter](#chapters). To find something, search that folder for the name of a component, a page such as `p. 1105`, or an equation such as `Eq. 1773`. For the choices that matter most, read the [doubts](DOUBTS.md) instead.

This page and the folder are written by `tools/issues.py` from the `readings` of the components that have a row in [STATUS.md](STATUS.md). Change the component, not these files. The reasons and the formulas of every option are in the component.

**How far to trust this list.** On 24 December 2026 every claim here that the text is silent or wrong went to an AI agent that did not know our choice and searched the whole document for an answer. We had called 1214 places gaps and 261 errors. For 295 gaps (24 %) the text does answer the question, nearly always as we chose, and they now stand under unclear wording. 94 more are contradictions. Of the errors, 13 were no more than unclear wording and 14 were contradictions. Each claim had one such reader, so some mistakes will be left.
"""


def line(text):
    return ' '.join(str(text).split())


def finished():
    # Once each: the text of STATUS.md can link to a component of its table.
    return list(dict.fromkeys(re.findall(r'\(components/([\w-]+)\.yaml\)', (SPEC / 'STATUS.md').read_text())))


def entry(name, component, key, reading):
    text = f"\n### {line(reading['question'])}\n\n[{line(component['title'])}](components/{name}.yaml), `{key}` · {line(reading['where'])}\n\n"
    for option, body in reading['options'].items():
        mark = ' **(chosen)**' if option == reading['chosen'] else ''
        text += f"- `{option}`{mark}: {line(body['says'])}\n"
    if 'in_2012' in reading:
        text += f"\nIn 2012: {line(reading['in_2012'])}\n"
    return text + f"\nStatus: {line(reading['status'])}\n"


def found():
    """{file: {kind: [entry]}} with the files of chapters.yaml in their order, and the entries of a file in the order of the sections."""
    files = division('issues')
    paths = {name: SPEC / 'components' / f'{name}.yaml' for name in finished()}
    components = {name: yaml.load(path.read_text(encoding='utf8'), Loader=getattr(yaml, 'CSafeLoader', yaml.SafeLoader)) for name, path in paths.items()}
    # read_yaml keeps every value as text: here section 8.30 would be the number 8.3
    placed = {name: read_yaml(path) for name, path in paths.items()}
    entries = {file['file']: {kind: [] for kind in KINDS} for file in files}
    for name, component in sorted(components.items(), key=lambda item: section(placed[item[0]])):
        for key, reading in component['readings'].items():
            if reading.get('kind') not in KINDS:
                sys.exit(f"{name}: reading {key} needs a kind: {', '.join(KINDS)}")
            entries[file_of(name, placed[name], files)['file']][reading['kind']].append(entry(name, component, key, reading))
    return entries


def chapter(file, entries):
    """One file of issues/, the errors first."""
    counts = ', '.join(f'[{title}](#{title.lower().replace(" ", "-")}): {len(entries[kind])}' for kind, (title, _) in KINDS.items() if entries[kind])
    return (f"# Problems in the official text: {file['title']}\n\nSheets: {file['sheets']}. {counts}.\n\n"
            '[All chapters](../ISSUES.md), with what the kinds mean and how far to trust this list. Written by `tools/issues.py`: change the component, not this file.\n'
            + ''.join(f'\n## {title}\n' + inside(''.join(entries[kind])) for kind, (title, _) in KINDS.items() if entries[kind]))


def render():
    """{path: text} of ISSUES.md and of every file in issues/."""
    entries, files = found(), {file['file']: file for file in division('issues')}
    entries = {name: kinds for name, kinds in entries.items() if any(kinds.values())}
    total = {kind: sum(len(kinds[kind]) for kinds in entries.values()) for kind in KINDS}
    text = f'{HEAD}\n| Kind | Meaning | Found |\n| --- | --- | --- |\n'
    for kind, (title, meaning) in KINDS.items():
        # Links from elsewhere to the lists that stood here keep working
        anchor = '' if kind == 'error' else f'<a id="{title.lower().replace(" ", "-")}"></a>'
        text += f'| {anchor}{title} | {meaning} | {total[kind]} |\n'
    text += f"\n## Errors\n\nWe suspect {total['error']} errors. [Errors in the text](../docs/errors-in-the-text.md) is a short page with those that matter most. For the others, follow the numbers in the column “Errors” below. In the file of each chapter the errors come first.\n"
    text += '\n## Chapters\n\nThe numbers are those of the sheets (*fiches*) of Annexe III. A component that uses several sheets stands under the first that it names, so a problem can also stand in another chapter.\n'
    text += '\n| Sheets | About | Errors | Other questions |\n| --- | --- | --- | --- |\n'
    parts, before = read_yaml(SPEC / 'chapters.yaml')['parts'], None
    for name, kinds in entries.items():
        file = files[name]
        part = 'other' if 'document' in file else re.match(r'\d+', file['sheets'])[0]
        if part != before:
            text += f"| | **{parts[part] if part == 'other' else f'{part}. {parts[part]}'}** | | |\n"
            before = part
        errors, others = len(kinds['error']), sum(len(kinds[kind]) for kind in KINDS if kind != 'error')
        text += f"| {file['sheets']} | [{file['title']}](issues/{name}.md) | {f'[{errors}](issues/{name}.md#errors)' if errors else '–'} | {others or '–'} |\n"
    return {'ISSUES.md': text, **{f'issues/{name}.md': chapter(files[name], kinds) for name, kinds in entries.items()}}


if __name__ == '__main__':
    main(render(), 'issues', 'issues.py')
