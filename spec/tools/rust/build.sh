#!/bin/sh
# Translates the components and compiles the program: build.sh SPEC FOLDER. FOLDER gets the Rust (src), the libraries (lib) and the program (thbce).
# The components stand in small libraries (gen.py), compiled one after the other: rustc keeps a whole library in memory, and all components in one took more than 1.5 GB.
# What was made there from the same Rust, to the last byte, with the same compiler and the same libraries is used again. A changed text in a component changes no Rust.
set -e
here=$(cd "$(dirname "$0")" && pwd)
spec=$1
out=$2
command -v rustc > /dev/null || { echo "build.sh needs rustc, the Rust compiler" >&2; exit 2; }
rm -rf "$out/src"
mkdir -p "$out/src" "$out/tmp" "$out/lib"
cp "$here"/main.rs "$here"/links.rs "$here"/support.rs "$here"/year.rs "$out/src/"
python3 "$here/gen.py" "$spec" "$out/src"
out=$(cd "$out" && pwd)
compiler=$(rustc -vV; cat "$here/build.sh")
compiled=0
name() { basename "$1" .rlib | sed 's/^lib//'; }      # lib/libpart_07.rlib is the library part_07

# compile RESULT ROOT "SOURCES" [LIBRARY ...]: makes RESULT from the file ROOT, unless RESULT.made-from says that this very file came from the same compiler, sources and libraries.
compile() {
  result=$1 root=$2 sources=$3
  shift 3
  made=$({ echo "$compiler"; cd "$out/src"; find $sources -type f | LC_ALL=C sort | xargs sha256sum; [ $# = 0 ] || sha256sum "$@"; } | sha256sum)
  if [ -f "$result" ] && [ "$(cat "$result.made-from" 2> /dev/null)" = "$made $(sha256sum < "$result")" ]; then return; fi
  rm -f "$result" "$result.made-from"
  for library in "$@"; do
    set -- "$@" --extern "$(name "$library")=$library"
    shift
  done
  case $result in *.rlib) set -- "$@" --crate-type rlib --crate-name "$(name "$result")" ;; esac
  TMPDIR=$out/tmp rustc --edition 2021 -C opt-level=1 -C codegen-units=1 "$@" -o "$result" "$out/src/$root"
  echo "$made $(sha256sum < "$result")" > "$result.made-from"
  compiled=$((compiled + 1))
}

support=$out/lib/libsupport.rlib
compile "$support" support.rs support.rs
set --
for folder in "$out"/src/parts/*; do
  part=${folder##*/}
  compile "$out/lib/libpart_$part.rlib" "parts/$part/lib.rs" "parts/$part" "$support"
  set -- "$@" "$out/lib/libpart_$part.rlib"
done
compile "$out/thbce" main.rs "main.rs links.rs year.rs all.rs" "$support" "$@"
echo "$compiled of $(($# + 2)) compiled"
