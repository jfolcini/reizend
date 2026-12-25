#!/usr/bin/env bash
# Rebuilds data/lab, lab/weights.txt and src/ai/weights.ts from nothing. Needs gcc, node, and Python 3.12 with numpy and
# scipy (`npm run setup python` puts those into .venv, which is used if it is there). Roughly ten minutes of CPU time.
# Every step can be interrupted and continued: finished items are kept in lab/out.
#
#   lab/run.sh            everything
#   lab/run.sh build      only the programs and their self-tests
#   lab/run.sh check      the programs without a warning, and the self-tests with sanitizers (needs clang as well)
#   lab/run.sh analyze    clang-tidy and cppcheck, which come with `npm run setup`
#   lab/run.sh tables     only the JSON files and docs/lab.md, from existing results
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/.venv/bin:$PATH" OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
threads=(--threads "${THREADS:-2}")
quietly=(nice -n 15)
out=lab/out
mkdir -p lab/bin "$out" data/lab

standard=(-std=gnu17)
# Every warning worth reading, except the one about signs: a card is an int, a set of cards a u32, and every shift mixes them.
warnings=(-Wall -Wextra -Wpedantic -Wshadow -Wconversion -Wno-sign-conversion -Wformat=2 -Wundef -Wvla -Wcast-qual
  -Wwrite-strings -Wstrict-prototypes -Wmissing-prototypes -Wnull-dereference)
programs=(test_solver test_play evaldump gen exp sim bench_play lost-tricks hand pick handgame equal-suits hand-score last-jack defense)

# compile <folder> <program> <compiler and flags>
compile() {
  local folder=$1 program=$2
  shift 2
  mkdir -p "$folder"
  "$@" "${standard[@]}" -o "$folder/$program" "lab/$program.c" lab/play.c lab/eval.c lab/solver.c -lm -lpthread
}

# self_test <folder> <endgames for the solver> <games for the players>
self_test() {
  "$1/test_solver" "$2"
  "$1/test_play" --weights lab/weights.txt --n "$3"
}

build() {
  local p
  for p in "${programs[@]}"; do compile lab/bin "$p" gcc -O3 -march=native "${warnings[@]}"; done
  self_test lab/bin 60000 60
}

# What CI runs: no warning in any program, then the self-tests of solver and players with a compiler that watches every access to
# memory, every shift, and every value that was never set.
check() {
  local p watched=(clang -g -O1 -fno-omit-frame-pointer -fno-sanitize-recover=all)
  for p in "${programs[@]}"; do compile lab/bin/plain "$p" gcc -O2 "${warnings[@]}" -Werror; done
  self_test lab/bin/plain 20000 60
  for p in test_solver test_play; do
    compile lab/bin/address "$p" "${watched[@]}" -fsanitize=address,undefined
    compile lab/bin/memory "$p" "${watched[@]}" -fsanitize=memory -fsanitize-memory-track-origins
  done
  self_test lab/bin/address 20000 60
  self_test lab/bin/memory 10000 30
}

# Reads the C code without running it. What is checked and what is not: lab/.clang-tidy.
analyze() {
  # cppcheck does not see that skip_similar reads the list "val" of the solver.
  cppcheck --std=c17 --language=c --enable=warning,style,performance,portability --suppress=missingIncludeSystem \
    --suppress=unreadVariable:lab/solver.c --error-exitcode=1 --quiet lab/*.c
  printf '%s\n' lab/*.c | xargs -P 2 -I{} clang-tidy --quiet {} -- "${standard[@]}" -march=x86-64-v3
}

# 1. Open-card deals give the evaluator its shape.
fit_open() {
  python3 lab/bootstrap.py "$out/bootstrap.txt"
  local kind n seed accept
  while read -r kind n seed accept; do
    [ -f "$out/r0_$kind.bin" ] || "${quietly[@]}" lab/bin/gen "${threads[@]}" --kind "$kind" --n "$n" --seed "$seed" \
      --temp 0.9 --accept "$accept" --weights "$out/bootstrap.txt" --out "$out/r0_$kind.bin"
  done << 'KINDS'
suit 60000 11 1.0
grand 40000 14 1.0
null 60000 12 0.5
open 60000 13 0.5
KINDS
  python3 lab/fit.py --out lab/weights-open.txt "suit=$out/r0_suit.bin" "grand=$out/r0_grand.bin" "null=$out/r0_null.bin" \
    "open=$out/r0_open.bin"
  cp lab/weights-open.txt "$out/w0.txt"
}

# 2. Hands of every strength, played out. They feed both the tables and the correction of the evaluator.
play_hands() {
  local first=(--weights "$out/w0.txt")
  "${quietly[@]}" lab/bin/exp grands "${threads[@]}" --n 240 --seed 31 "${first[@]}" --out "$out/a_grands.csv"
  "${quietly[@]}" lab/bin/exp weakgrands "${threads[@]}" --n 1000 --seed 33 "${first[@]}" --out "$out/a_weakgrands.csv"
  "${quietly[@]}" lab/bin/exp hands "${threads[@]}" --n 260 --seed 32 "${first[@]}" --out "$out/a_hands.csv"
  [ -f "$out/p1_null.bin" ] || "${quietly[@]}" lab/bin/gen "${threads[@]}" --kind null --play 1 --n 6000 --seed 23 \
    --temp 0.6 --accept 0.7 "${first[@]}" --out "$out/p1_null.bin"
}

# 3. Maxims and auctions, with the weights they were published with.
experiments() {
  local name n open weights=(--weights lab/weights-experiments.txt)
  while read -r name n open; do
    "${quietly[@]}" lab/bin/exp "$name" "${threads[@]}" --n "$n" --open "$open" --seed 41 "${weights[@]}" --out "$out/x_$name.csv"
  done << 'EXPERIMENTS'
suitlead 1600 10900
grandlead 300 8000
drawing 300 3000
cardlead 300 3000
trumplead 300 3000
ten 300 3000
void 300 3000
leave 300 0
EXPERIMENTS
  # which cards the choices were, for the breakdown and for the fit
  lab/bin/exp suitlead --n 1600 --open 20000 --seed 41 --dry 1 "${weights[@]}" --out "$out/h_suitlead.csv"
  lab/bin/exp void --n 300 --open 3000 --seed 41 --dry 1 "${weights[@]}" --out "$out/h_void.csv"
  lab/bin/exp ten --n 300 --open 3000 --seed 41 --dry 1 "${weights[@]}" --out "$out/h_ten.csv"
  [ -f "$out/sim_deals.csv" ] || "${quietly[@]}" lab/bin/sim deals "${threads[@]}" --n 1200 --skats 60 --seed 51 \
    "${weights[@]}" --out "$out/sim_deals.csv"
}

# 4. Played games set the level; then the final weights go to TypeScript.
fit_played() {
  python3 lab/refine.py --start "$out/w0.txt" --out lab/weights.txt \
    "suit=$out/a_hands.csv,$out/x_void.csv,$out/x_ten.csv" "grand=$out/a_grands.csv,$out/a_weakgrands.csv" "null=$out/p1_null.bin"
  lab/bin/evaldump lab/weights.txt 420 > data/lab/eval-fixture.json
  python3 lab/export_ts.py lab/weights.txt src/ai/weights.ts "Shape from open-card deals, level from played games, see docs/lab.md."
  [ -f "$out/sim_tells.csv" ] || "${quietly[@]}" lab/bin/sim tells "${threads[@]}" --n 12000 --skats 60 --seed 52 \
    --weights lab/weights.txt --out "$out/sim_tells.csv"
}

tables() {
  [ -f "$out/l_hands.bin" ] || lab/bin/exp hands --n 9000 --noplay 1 --seed 91 --weights "$out/w0.txt" --out "$out/l_hands.bin"
  [ -f "$out/l_grands.bin" ] || lab/bin/exp grands --n 6000 --noplay 1 --seed 92 --weights "$out/w0.txt" --out "$out/l_grands.bin"
  python3 lab/handcount.py
  [ -f "$out/lost_tricks.csv" ] || "${quietly[@]}" lab/bin/lost-tricks --n 6000 --seed 7 --weights lab/weights.txt > "$out/lost_tricks.csv"
  python3 lab/lost_tricks.py "$out/lost_tricks.csv"
  [ -f "$out/kontra.csv" ] || "${quietly[@]}" lab/bin/sim kontra "${threads[@]}" --n 16000 --skats 60 --seed 71 \
    --weights lab/weights.txt --out "$out/kontra.csv"
  python3 lab/fit_defense.py
  node scripts/lab-kontra.ts
  if [ ! -f "$out/defense.csv" ]; then # about a quarter of an hour on one core
    "${quietly[@]}" lab/bin/defense --n 1000 --played 1000 --seed 61 --weights lab/weights.txt > "$out/defense.part"
    "${quietly[@]}" lab/bin/defense --from 4000 --n 8000 --seed 61 --weights lab/weights.txt >> "$out/defense.part"
    mv "$out/defense.part" "$out/defense.csv"
  fi
  python3 lab/defense.py "$out/defense.csv"
  python3 lab/tables.py
  python3 lab/report.py
}

case "${1:-all}" in
  build) build ;;
  check) check ;;
  analyze) analyze ;;
  tables) tables ;;
  all)
    build
    fit_open
    play_hands
    experiments
    fit_played
    tables
    ;;
  *)
    echo "usage: lab/run.sh [build|check|analyze|tables]"
    exit 1
    ;;
esac
