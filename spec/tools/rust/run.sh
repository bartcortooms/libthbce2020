#!/bin/sh
# From the specification to the comparison of all its years: run.sh [SPEC [FOLDER]]. SPEC is the folder with components, vectors and year (default: the one this file is in).
# FOLDER (default: build, beside this file) gets the Rust, the program and the data. A program that was made there from the same Rust, to the last byte,
# with the same compiler is used again: a changed text in a component changes no Rust. JOBS=N (default 3) calculates so many years side by side.
set -e
here=$(cd "$(dirname "$0")" && pwd)
spec=${1:-$here/../..}
out=${2:-$here/build}
command -v rustc > /dev/null || { echo "run.sh needs rustc, the Rust compiler" >&2; exit 2; }
rm -rf "$out/src"
mkdir -p "$out/src" "$out/tmp"
cp "$here"/main.rs "$here"/links.rs "$here"/support.rs "$here"/year.rs "$out/src/"
python3 "$here/gen.py" "$spec" "$out/src/parts"
made=$({ rustc -vV; cat "$here/run.sh"; cd "$out/src"; find . -type f | LC_ALL=C sort | xargs sha256sum; } | sha256sum)
if [ ! -x "$out/thbce" ] || [ "$(cat "$out/made-from" 2> /dev/null)" != "$made $(sha256sum < "$out/thbce")" ]; then
  rm -f "$out/made-from"
  TMPDIR=$(cd "$out/tmp" && pwd) rustc --edition 2021 -C opt-level=1 -C codegen-units=2 -o "$out/thbce" "$out/src/main.rs"
  echo "$made $(sha256sum < "$out/thbce")" > "$out/made-from"
fi
python3 "$here/check.py" "$spec" "$out/thbce" "$out/data"
python3 "$spec/tools/order.py" --program "$out/thbce" "$out/data"
