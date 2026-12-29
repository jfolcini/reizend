#!/usr/bin/env bash
# Runs every program of the lab for a moment and writes what it says to a folder: one file per run, lines in order, without the
# times. Whoever runs it twice, with other compilers or with more threads, has to get the same files; lab/run.sh check does that.
#
#   lab/test_programs.sh <folder of the programs> <folder for the output> <threads>
set -euo pipefail
bin=$(realpath "$1")
mkdir -p "$2"
out=$(realpath "$2")
threads=(--threads "$3")
cd "$(dirname "$0")/.."
rm -f "${out:?}"/*

# run <name> <program and arguments>: the program has to succeed and to print something.
run() {
  local name=$1 program=$2
  shift 2
  if ! timeout 120 "$bin/$program" "$@" > "$out/$name.raw" 2> "$out/$name.err"; then
    echo "$program $* failed:" >&2
    cat "$out/$name.err" >&2
    return 1
  fi
  [ -s "$out/$name.raw" ] || {
    echo "$program $* printed nothing" >&2
    return 1
  }
  # Threads finish in any order, and no two runs take the same time.
  sed -E 's/, [0-9.]+ (ms|s)( CPU per game| each)?\b//' "$out/$name.raw" | LC_ALL=C sort > "$out/$name.txt"
  rm "$out/$name.raw" "$out/$name.err"
}

# refuses <program and arguments>: a wrong command line ends with an error, not with a result.
refuses() {
  local program=$1 code=0
  shift
  timeout 120 "$bin/$program" "$@" > /dev/null 2>&1 || code=$?
  [ "$code" -eq 1 ] || {
    echo "$program $* ended with $code instead of 1" >&2
    return 1
  }
}

run evaldump evaldump lab/weights.txt 40

# gen prints nothing; its games are the input of bench_play.
for kind in suit grand null open; do
  "$bin/gen" "${threads[@]}" --kind "$kind" --n 40 --seed 3 --out "$out/gen_$kind.bin" 2> /dev/null
done
"$bin/gen" "${threads[@]}" --kind suit --play 1 --n 4 --seed 3 --out "$out/gen_play.bin" 2> /dev/null
run bench_play bench_play "${threads[@]}" --in "$out/gen_suit.bin" --n 6

for name in hands grands weakgrands leave strength; do run "exp_$name" exp "$name" "${threads[@]}" --n 1 --seed 5; done
for name in suitlead trumplead cardlead drawing grandlead void ten seats; do
  run "exp_$name" exp "$name" "${threads[@]}" --n 2 --open 8 --seed 5
done
run exp_dry exp suitlead "${threads[@]}" --n 3 --open 3 --dry 1
"$bin/exp" hands "${threads[@]}" --n 4 --noplay 1 --out "$out/exp_noplay.bin" 2> /dev/null
# Records of 16 bytes, in the order in which the threads finished.
od -An -v -tx1 -w16 "$out/exp_noplay.bin" | sort > "$out/exp_noplay.txt"
rm "$out/exp_noplay.bin"

# An interrupted run goes on where it stopped, and in the end nothing is missing and nothing is there twice.
"$bin/exp" suitlead "${threads[@]}" --n 4 --open 8 --seed 5 --out "$out/exp_whole.txt" 2> /dev/null
head -n 5 "$out/exp_whole.txt" > "$out/exp_resumed.txt"
"$bin/exp" suitlead "${threads[@]}" --n 4 --open 8 --seed 5 --out "$out/exp_resumed.txt" 2> /dev/null
for file in whole resumed; do LC_ALL=C sort -o "$out/exp_$file.txt" "$out/exp_$file.txt"; done
diff "$out/exp_whole.txt" "$out/exp_resumed.txt"

run sim_deals sim deals "${threads[@]}" --n 12 --skats 10
run sim_one_hand sim deals "${threads[@]}" --n 12 --skats 10 --ten HJ,H9,S8,S7,DA,DK,D8,C9,C8,CQ --game H
run sim_kontra sim kontra "${threads[@]}" --n 4 --skats 10
run sim_tells sim tells "${threads[@]}" --n 40 --skats 10

run lost-tricks lost-tricks --n 12
run defense defense --n 12 --played 3
run equal-suits equal-suits 4 1 show
run handgame handgame 9 1

ten=CJ,HJ,SA,S10,SK,S9,S7,HA,H8,D8
run hand_open hand open "$ten" C7,D7 S 0 6
run hand_play hand play "$ten" C7,D7 S 1 3
run hand_disc hand disc "$ten,C7,D7" S 2 2
AUCTION=1 PLAYED=1 ONLY="C7,D7;H8,D8" run hand_auction hand disc "$ten,C7,D7" S 1 2
TRUMPS=4 LAYOUTS=4 run hand_trumps hand play "$ten" C7,D7 S 1 2
run hand-score hand-score "$ten" G 0 3
run pick pick "$ten" S 0 6
PLAYED=1 USE=SJ,DJ run pick_played pick "$ten" S 0 4
run last-jack last-jack CJ,DJ,SA,S10,SK,S9,HA,H8,H7,C9 D10,D9 6

refuses evaldump
refuses gen --weights /nowhere
refuses gen --n 1 --out /nowhere/file
refuses bench_play --in /nowhere
refuses exp
refuses exp nonsense
refuses sim
refuses sim deals --weights /nowhere
refuses lost-tricks --weights /nowhere
refuses defense --weights /nowhere
refuses equal-suits
refuses handgame 10 1
refuses hand open
refuses hand open "$ten" C7,XX S 0 1
TRUMPS=5 refuses hand open "$ten" C7,D7 S 0 1
refuses hand-score "$ten" X 0 1
refuses pick "$ten"
refuses last-jack "$ten" C7,D7,D9 1
