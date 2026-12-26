"""Write ISSUES.md: every place where the official text is unclear, from the readings of the finished components.

    python3 spec/tools/issues.py            write spec/ISSUES.md
    python3 spec/tools/issues.py --check    fail if it is out of date
"""
import re
import sys
from pathlib import Path

import yaml

KINDS = {
    'error': ('Errors', 'Followed as printed, the formulas give a result that cannot be right, such as heat that disappears'),
    'contradiction': ('Contradictions', 'Two places in the text disagree'),
    'gap': ('Gaps', 'The text does not say what to do, or leaves something undefined'),
    'wording': ('Unclear wording', 'A name or a sign can be misread, and the rest of the text settles it'),
}
SPEC = Path(__file__).resolve().parent.parent
HEAD = """# Problems in the official text

Places where Annexe III, as printed, contradicts itself, leaves something out, or can be read in more than one way. What the specification does there is our choice, not an official answer, unless the status says otherwise.

**This list is long, and there will be problems that we have not found.** To find something, search for the name of a component, a page such as `p. 1105`, or an equation such as `Eq. 1773`. For the choices that matter most, read the [doubts](DOUBTS.md) instead.

This file is written by `tools/issues.py` from the `readings` of the components that have a row in [STATUS.md](STATUS.md). Change the component, not this file. The reasons and the formulas of every option are in the component.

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


def render():
    found = {kind: [] for kind in KINDS}
    for name in finished():
        component = yaml.load((SPEC / 'components' / f'{name}.yaml').read_text(encoding='utf8'), Loader=getattr(yaml, 'CSafeLoader', yaml.SafeLoader))
        for key, reading in component['readings'].items():
            if reading.get('kind') not in KINDS:
                sys.exit(f"{name}: reading {key} needs a kind: {', '.join(KINDS)}")
            found[reading['kind']].append(entry(name, component, key, reading))
    rows = ''.join(f'| {title} | {meaning} | {len(found[kind])} |\n' for kind, (title, meaning) in KINDS.items())
    lists = ''.join(f'\n## {title}\n' + ''.join(found[kind]) for kind, (title, _) in KINDS.items())
    return f'{HEAD}\n| Kind | Meaning | Found |\n| --- | --- | --- |\n{rows}{lists}'


if __name__ == '__main__':
    target, text = SPEC / 'ISSUES.md', render()
    if '--check' in sys.argv[1:]:
        if not target.exists() or target.read_text() != text:
            sys.exit('spec/ISSUES.md is out of date: run python3 spec/tools/issues.py')
        print('ISSUES.md: ok')
    else:
        target.write_text(text)
