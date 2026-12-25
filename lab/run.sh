#!/usr/bin/env bash
# Rebuilds data/lab, lab/weights.txt and src/ai/weights.ts from nothing. Needs gcc, python3 with numpy and scipy, and
# node. Roughly ten minutes of CPU time. Every step can be interrupted and continued: finished items are kept in lab/out.
#
#   lab/run.sh            everything
#   lab/run.sh build      only the programs and their self-tests
#   lab/run.sh tables     only the JSON files and docs/lab.md, from existing results
set -euo pipefail
cd "$(dirname "$0")/.."
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
T=${THREADS:-2}
RUN="nice -n 15"
L=lab/out
mkdir -p lab/bin $L data/lab
CFLAGS="-O3 -march=native -Wall -Wno-maybe-uninitialized -Wno-unused-function -Wno-misleading-indentation"

build() {
  gcc $CFLAGS -o lab/bin/test_solver lab/test_solver.c lab/solver.c
  gcc $CFLAGS -o lab/bin/evaldump lab/evaldump.c lab/eval.c lab/solver.c -lm -lpthread
  for p in gen exp sim test_play bench_play lost-tricks hand pick handgame equal-suits; do
    gcc $CFLAGS -o lab/bin/$p lab/$p.c lab/play.c lab/eval.c lab/solver.c -lm -lpthread
  done
  lab/bin/test_solver 60000
  lab/bin/test_play --weights lab/weights.txt --n 60
}

# 1. Open-card deals give the evaluator its shape.
fit_open() {
  python3 lab/bootstrap.py $L/bootstrap.txt
  local k
  for k in "suit 60000 11 1.0" "grand 40000 14 1.0" "null 60000 12 0.5" "open 60000 13 0.5"; do
    set -- $k
    [ -f $L/r0_$1.bin ] || $RUN lab/bin/gen --threads $T --kind $1 --n $2 --seed $3 --temp 0.9 --accept $4 \
      --weights $L/bootstrap.txt --out $L/r0_$1.bin
  done
  python3 lab/fit.py --out lab/weights-open.txt suit=$L/r0_suit.bin grand=$L/r0_grand.bin null=$L/r0_null.bin open=$L/r0_open.bin
  cp lab/weights-open.txt $L/w0.txt
}

# 2. Hands of every strength, played out. They feed both the tables and the correction of the evaluator.
play_hands() {
  $RUN lab/bin/exp grands --threads $T --n 240 --seed 31 --weights $L/w0.txt --out $L/a_grands.csv
  $RUN lab/bin/exp weakgrands --threads $T --n 1000 --seed 33 --weights $L/w0.txt --out $L/a_weakgrands.csv
  $RUN lab/bin/exp hands --threads $T --n 260 --seed 32 --weights $L/w0.txt --out $L/a_hands.csv
  [ -f $L/p1_null.bin ] || $RUN lab/bin/gen --threads $T --kind null --play 1 --n 6000 --seed 23 --temp 0.6 --accept 0.7 \
    --weights $L/w0.txt --out $L/p1_null.bin
}

# 3. Maxims and auctions, with the weights they were published with.
experiments() {
  local x W=lab/weights-experiments.txt
  for x in "suitlead 1600 10900" "grandlead 300 8000" "drawing 300 3000" "cardlead 300 3000" "trumplead 300 3000" \
    "ten 300 3000" "void 300 3000" "leave 300 0"; do
    set -- $x
    $RUN lab/bin/exp $1 --threads $T --n $2 --open $3 --seed 41 --weights $W --out $L/x_$1.csv
  done
  # which cards the choices were, for the breakdown and for the fit
  lab/bin/exp suitlead --n 1600 --open 20000 --seed 41 --dry 1 --weights $W --out $L/h_suitlead.csv
  lab/bin/exp void --n 300 --open 3000 --seed 41 --dry 1 --weights $W --out $L/h_void.csv
  lab/bin/exp ten --n 300 --open 3000 --seed 41 --dry 1 --weights $W --out $L/h_ten.csv
  [ -f $L/sim_deals.csv ] || $RUN lab/bin/sim deals --threads $T --n 1200 --skats 60 --seed 51 --weights $W --out $L/sim_deals.csv
}

# 4. Played games set the level; then the final weights go to TypeScript.
fit_played() {
  python3 lab/refine.py --start $L/w0.txt --out lab/weights.txt \
    suit=$L/a_hands.csv,$L/x_void.csv,$L/x_ten.csv grand=$L/a_grands.csv,$L/a_weakgrands.csv null=$L/p1_null.bin
  lab/bin/evaldump lab/weights.txt 420 > data/lab/eval-fixture.json
  python3 lab/export_ts.py lab/weights.txt src/ai/weights.ts "Shape from open-card deals, level from played games, see docs/lab.md."
  [ -f $L/sim_tells.csv ] || $RUN lab/bin/sim tells --threads $T --n 12000 --skats 60 --seed 52 --weights lab/weights.txt --out $L/sim_tells.csv
}

tables() {
  [ -f $L/l_hands.bin ] || lab/bin/exp hands --n 9000 --noplay 1 --seed 91 --weights $L/w0.txt --out $L/l_hands.bin
  [ -f $L/l_grands.bin ] || lab/bin/exp grands --n 6000 --noplay 1 --seed 92 --weights $L/w0.txt --out $L/l_grands.bin
  python3 lab/handcount.py
  [ -f $L/lost_tricks.csv ] || $RUN lab/bin/lost-tricks --n 6000 --seed 7 --weights lab/weights.txt > $L/lost_tricks.csv
  python3 lab/lost_tricks.py $L/lost_tricks.csv
  (cd lab && python3 tables.py && python3 report.py)
}

case "${1:-all}" in
  build) build ;;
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
    echo "usage: lab/run.sh [build|tables]"; exit 1
    ;;
esac
