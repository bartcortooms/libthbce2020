#!/bin/sh
# From the specification to the comparison of all its years: run.sh [SPEC [FOLDER]]. SPEC is the folder with components, vectors and year (default: the one this file is in).
# FOLDER (default: build, beside this file) gets the program, made by build.sh, and the data. JOBS=N (default 3) calculates so many years side by side.
set -e
here=$(cd "$(dirname "$0")" && pwd)
spec=${1:-$here/../..}
out=${2:-$here/build}
sh "$here/build.sh" "$spec" "$out"
python3 "$here/check.py" "$spec" "$out/thbce" "$out/data"
python3 "$spec/tools/order.py" --program "$out/thbce" "$out/data"
