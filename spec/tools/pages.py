"""The long lists in several files: which file a component belongs to (chapters.yaml), and writing or checking the files of issues.py and doubts.py."""
import re
import sys
from pathlib import Path

from thspec import read_yaml

SPEC = Path(__file__).resolve().parent.parent


def numbered(text):
    """The first section number in a text: (8, 17, 3) for 8.17.3."""
    return tuple(int(part) for part in re.search(r'\d+(?:\.\d+)+', text)[0].split('.'))


def section(component):
    source = component['source']
    return numbered(f"{source.get('section')} {source.get('sheet')}")


def division(kind):
    """The files of chapters.yaml for `issues` or `doubts`, in their order."""
    return read_yaml(SPEC / 'chapters.yaml')[kind]


def file_of(name, component, files):
    """The entry of `files` for a component."""
    for file in files:
        if name in file.get('components', ()):
            return file
    here, found = section(component), None
    for file in files:
        if 'from' in file and component['source']['text'].startswith(file.get('document', 'Annexe III to')):
            if tuple(map(int, file['from'].split('.'))) <= here:
                found = file
    if found is None:
        sys.exit(f'{name}: chapters.yaml has no file for section {".".join(map(str, here))}')
    return found


def inside(text):
    """A text for a folder in spec/: its links to other files go up one step."""
    return re.sub(r'\]\((?!https?:|#)', '](../', text)


def wrong(pages, folder, root=SPEC):
    """What is wrong with the files on the disk. `pages` holds the text of each file by its path, and `folder` must hold no others."""
    faults = []
    for path, text in pages.items():
        if not (root / path).exists():
            faults.append(f'spec/{path} is missing')
        elif (root / path).read_text(encoding='utf8') != text:
            faults.append(f'spec/{path} is out of date')
    return faults + [f'spec/{path} is left over' for path in left_over(pages, folder, root)]


def left_over(pages, folder, root=SPEC):
    return sorted(path for path in (file.relative_to(root).as_posix() for file in (root / folder).rglob('*') if file.is_file()) if path not in pages)


def write(pages, folder, root=SPEC):
    """Write every page, and remove the pages of an earlier division."""
    (root / folder).mkdir(exist_ok=True)
    for path, text in pages.items():
        (root / path).write_text(text, encoding='utf8')
    for path in left_over(pages, folder, root):
        if path.endswith('.md'):
            (root / path).unlink()


def main(pages, folder, tool):
    """What issues.py and doubts.py do when they are started."""
    if '--check' not in sys.argv[1:]:
        return write(pages, folder)
    faults = wrong(pages, folder)
    if faults:
        sys.exit('\n'.join([*faults, f'Run python3 spec/tools/{tool}']))
    print(f'{next(iter(pages))} and {folder}/: ok')
