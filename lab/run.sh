#!/usr/bin/env bash
# Rebuilds data/lab, lab/weights.txt and src/ai/weights.ts from nothing. Needs gcc, node, and Python 3.12 with numpy and
# scipy (`npm run setup python` puts those into .venv, which is used if it is there). Roughly ten minutes of CPU time.
# Every step can be interrupted and continued: finished items are kept in lab/out.
#
#   lab/run.sh            everything
#   lab/run.sh build      only the programs and their self-tests
#   lab/run.sh check      no warning, all tests and a short run of every program, with sanitizers (needs clang as well)
#   lab/run.sh coverage   how much of the C code the tests reach
#   lab/run.sh analyze    clang-tidy, cppcheck and the analyzer of gcc; the first two come with `npm run setup`
#   lab/run.sh tables     only the JSON files and docs/lab.md, from existing results
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/.venv/bin:$PATH" OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
threads=(--threads "${THREADS:-2}")
quietly=(nice -n 15)
out=lab/out
mkdir -p lab/bin "$out" data/lab

standard=(-std=gnu17)
# Every warning worth reading. gcc and clang both have to be silent; the last lines are what only one of them knows.
warnings=(-Wall -Wextra -Wpedantic -Wshadow -Wconversion -Wsign-conversion -Wdouble-promotion -Wfloat-equal -Wformat=2 -Wundef -Wvla
  -Wcast-qual -Wcast-align -Wwrite-strings -Wstrict-prototypes -Wmissing-prototypes -Wredundant-decls -Wnull-dereference -Wswitch-enum
  -Wunused-macros)
gcc_warnings=("${warnings[@]}" -Warith-conversion -Wlogical-op -Wduplicated-cond -Wduplicated-branches -Wjump-misses-init)
clang_warnings=("${warnings[@]}" -Wimplicit-int-conversion -Wshorten-64-to-32 -Wassign-enum -Wunreachable-code -Wthread-safety)
tests=(test_solver test_play test_unit)
programs=(evaldump gen exp sim bench_play lost-tricks hand pick handgame equal-suits hand-score last-jack defense)

# compile <folder> <compiler and flags>: all programs and tests, next to each other.
compile() {
  local folder=$1 p pids=()
  shift
  mkdir -p "$folder"
  for p in "${tests[@]}" "${programs[@]}"; do
    "$@" "${standard[@]}" -o "$folder/$p" "lab/$p.c" lab/play.c lab/eval.c lab/solver.c -lm -lpthread &
    pids+=($!)
  done
  for p in "${pids[@]}"; do wait "$p"; done
}

# self_test <folder> <endgames for the solver> <games for the players>
self_test() {
  "$1/test_unit" --weights lab/weights.txt
  "$1/test_solver" "$2"
  "$1/test_play" --weights lab/weights.txt --n "$3"
}

build() {
  compile lab/bin gcc -O3 -march=native "${gcc_warnings[@]}"
  self_test lab/bin 60000 60
}

# What CI runs: no warning from two compilers, the tests, and a short run of every program. Then the same with compilers that watch
# every access to memory, every shift, every value that was never set, and what the threads do to each other. All of them have to
# print the same numbers, with one thread and with four.
check() {
  local kind watched=(clang -g -O1 -fno-omit-frame-pointer -fno-sanitize-recover=all "${clang_warnings[@]}" -Werror)
  compile lab/bin/plain gcc -O2 "${gcc_warnings[@]}" -Werror
  compile lab/bin/address "${watched[@]}" -fsanitize=address,undefined
  compile lab/bin/memory "${watched[@]}" -fsanitize=memory -fsanitize-memory-track-origins
  compile lab/bin/thread "${watched[@]}" -fsanitize=thread
  self_test lab/bin/plain 20000 60
  self_test lab/bin/address 20000 60
  self_test lab/bin/memory 10000 30
  lab/bin/thread/test_unit
  lab/test_programs.sh lab/bin/plain lab/bin/said/plain 1
  for kind in address memory thread; do
    lab/test_programs.sh "lab/bin/$kind" "lab/bin/said/$kind" 4
    diff -r lab/bin/said/plain "lab/bin/said/$kind"
  done
  echo "ok: every program says the same in every build, with one thread and with four"
}

# How much of the C code the tests and the short runs reach. The thresholds stand just under what is reached today.
coverage() {
  local folder=$PWD/lab/bin/coverage
  rm -rf "$folder"
  compile "$folder" gcc -O0 --coverage -fprofile-update=atomic
  self_test "$folder" 2000 20
  lab/test_programs.sh "$folder" "$folder/said" 2
  gcovr --root . --filter lab/ --exclude 'lab/test_' --merge-mode-functions=merge-use-line-0 --print-summary \
    --fail-under-line 95 --fail-under-branch 85 "$folder"
}

# Reads the C code without running it. What is checked and what is not: lab/.clang-tidy.
analyze() {
  # cppcheck does not see that skip_similar reads the list "val" of the solver.
  cppcheck --std=c17 --language=c --enable=warning,style,performance,portability --suppress=missingIncludeSystem \
    --suppress=unreadVariable:lab/solver.c --error-exitcode=1 --quiet lab/*.c
  # The analyzer of gcc follows every path through a function: memory that is lost, files left open, values never set.
  local c
  for c in lab/*.c; do gcc "${standard[@]}" -O2 -fanalyzer -Werror -c -o /dev/null "$c"; done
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
  coverage) coverage ;;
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
    echo "usage: lab/run.sh [build|check|coverage|analyze|tables]"
    exit 1
    ;;
esac
