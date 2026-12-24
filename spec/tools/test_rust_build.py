"""What rust/build.sh compiles again after a change. A small program stands in for rustc: it writes down what it was asked, and its result depends on the sources."""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from thspec import ROOT

RUSTC = '''#!/usr/bin/env python3
import hashlib, os, pathlib, sys
home = pathlib.Path(__file__).parent
if '-vV' in sys.argv:
    sys.exit(print((home / 'version').read_text()))
out, source = pathlib.Path(sys.argv[sys.argv.index('-o') + 1]), pathlib.Path(sys.argv[-1])
with open(home / 'log', 'a') as log:
    log.write(out.name + chr(10))
if (home / 'broken').exists() and (home / 'broken').read_text() == out.name:
    out.write_text('half')
    sys.exit(1)
files = sorted(source.parent.glob('*.rs')) + [pathlib.Path(a.split('=')[1]) for a in sys.argv if a.endswith('.rlib') and '=' in a]
out.write_text(hashlib.sha256(b''.join(f.read_bytes() for f in files)).hexdigest())
'''
NAMES = ['tank-losses', 'reference-area', 'legal-time', 'wood-stove']


class RustBuildTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name)
        (self.home / 'spec' / 'components').mkdir(parents=True)
        for name in NAMES:
            shutil.copy(ROOT / 'components' / f'{name}.yaml', self.home / 'spec' / 'components')
        (self.home / 'rustc').write_text(RUSTC)
        (self.home / 'rustc').chmod(0o755)
        (self.home / 'version').write_text('compiler 1')
        self.all = self.build()

    def build(self, fails=False):
        """The results that were compiled."""
        (self.home / 'log').write_text('')
        run = subprocess.run(['sh', ROOT / 'tools' / 'rust' / 'build.sh', self.home / 'spec', self.home / 'out'], capture_output=True, text=True,
                             env={**os.environ, 'PATH': f'{self.home}:{Path(sys.executable).parent}:{os.environ["PATH"]}'})
        self.assertEqual(run.returncode != 0, fails, run.stdout + run.stderr)
        return (self.home / 'log').read_text().split()

    def change(self, old, new, name='tank-losses'):
        path = self.home / 'spec' / 'components' / f'{name}.yaml'
        text = path.read_text(encoding='utf8')
        self.assertIn(old, text)
        path.write_text(text.replace(old, new, 1), encoding='utf8')

    def library(self, name):
        source, = (self.home / 'out' / 'src' / 'parts').glob(f'*/{name.replace("-", "_")}.rs')
        return f'libpart_{source.parent.name}.rlib'

    def test_everything_once_and_then_nothing(self):
        self.assertEqual(sorted(self.all), sorted({'libsupport.rlib', *map(self.library, NAMES), 'thbce'}))
        self.assertEqual((self.all[0], self.all[-1]), ('libsupport.rlib', 'thbce'))
        self.assertEqual(self.build(), [])

    def test_a_changed_text_compiles_nothing(self):
        path = self.home / 'spec' / 'components' / 'tank-losses.yaml'
        meaning = re.search(r"meaning: '[^']*", path.read_text(encoding='utf8'))[0]
        self.change(meaning, meaning + ', in other words')
        self.assertEqual(self.build(), [])

    def test_a_changed_formula_compiles_its_library_and_the_program(self):
        path = self.home / 'spec' / 'components' / 'tank-losses.yaml'
        first = next(line for line in path.read_text(encoding='utf8').splitlines() if ' is: ' in line and ' * ' in line)
        self.change(first, first.replace(' * ', ' + ', 1))
        self.assertEqual(self.build(), [self.library('tank-losses'), 'thbce'])

    def test_a_new_component_moves_no_other(self):
        shutil.copy(ROOT / 'components' / 'outdoor-climate.yaml', self.home / 'spec' / 'components')
        self.assertEqual(self.build(), [self.library('outdoor-climate'), 'thbce'])

    def test_another_compiler_compiles_everything(self):
        (self.home / 'version').write_text('compiler 2')
        self.assertEqual(self.build(), self.all)

    def test_a_damaged_library_is_made_again(self):
        (self.home / 'out' / 'lib' / self.library('legal-time')).write_text('damaged')
        self.assertEqual(self.build(), [self.library('legal-time')])

    def test_a_library_that_does_not_compile_stops_the_build(self):
        name = self.library('wood-stove')
        (self.home / 'out' / 'lib' / name).unlink()
        (self.home / 'broken').write_text(name)
        self.assertEqual(self.build(fails=True), [name])
        self.assertEqual(self.build(fails=True), [name])
        (self.home / 'broken').unlink()
        self.assertEqual(self.build(), [name])


if __name__ == '__main__':
    unittest.main()
