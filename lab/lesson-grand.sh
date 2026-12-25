#!/usr/bin/env bash
# The single hands quoted in lesson 6 (src/lessons/grand.tsx; ThreeReadings, RuleOfFive, HoleCost and NullDiscard in src/ui/widgets),
# played out by the three simulated players. Prints win rates; the numbers in the lesson are rounded from these. Run lab/run.sh build
# first. About fifteen minutes on one core. Lesson 7 needs no runs of its own: its numbers come from data/lab or are computed in
# tests/lessons-ouvert.test.ts.
#
#   hand-score         ten cards, game, who leads (0 declarer, 1 left, 2 right), deals, seed    win rate and average on the score sheet
#   hand open | play   ten cards, skat, game, who leads, deals, seed                            everybody sees all cards | nobody does
#   last-jack          ten cards, skat, deals, seed                                             keep the small jack, or lead it
set -euo pipefail
cd "$(dirname "$0")/.."
# These two belong to this script only, so they are compiled here.
for p in hand-score last-jack; do
  gcc -O3 -march=native -o "lab/bin/$p" "lab/$p.c" lab/play.c lab/eval.c lab/solver.c -lm -lpthread
done
score() { LAYOUTS=8 nice -n 15 lab/bin/hand-score "$1" "$2" "$3" 1000 2024; }
hole() { # the skat is SK HA; the lesson prints what is lost, on average over both seats
  for leader in 1 2; do
    nice -n 15 lab/bin/hand open "$1" SK,HA N $leader 4000 6
    LAYOUTS=12 nice -n 15 lab/bin/hand play "$1" SK,HA N $leader 2000 6
  done
}

echo "== one hand, three readings: suit game, Grand, Null, always in forehand"
for hand in "CJ,HJ,SA,S10,SK,S9,S7,HA,H8,D8 S" "HJ,DJ,H10,H9,H8,H7,D8,D7,S7,C9 H" "SJ,DJ,C10,CQ,C9,C8,C7,HA,H9,D10 C"; do
  read -r ten suit <<< "$hand"
  for game in "$suit" G N; do score "$ten" "$game" 0; done
done

echo "== the rule of five: with the lead, and with each of the others leading"
for ten in CJ,HJ,SA,S10,SK,S8,S7,HA,H9,D10 CJ,SJ,DJ,SK,SQ,H10,H9,DK,D8,C7 CJ,SA,S10,SK,SQ,S8,HA,H10,DA,C7 CJ,HJ,CK,C9,SA,S8,S7,HK,H9,D9; do
  for leader in 0 1 2; do score $ten G $leader; done
done

echo "== Null with one hole: lone 8, 7 10, 7 J, lone 9, lone 10"
hole S8,HJ,H9,H7,C10,C8,C7,DJ,D8,D7
hole S10,S7,HJ,H9,H7,C10,C8,C7,D8,D7
hole SJ,S7,HJ,H9,H7,C10,C8,C7,D8,D7
hole S9,HJ,H9,H7,C10,C8,C7,DJ,D8,D7
hole S10,HJ,H9,H7,C10,C8,C7,DJ,D8,D7

echo "== your last jack: the hand of the annotated Grand"
nice -n 15 lab/bin/last-jack CJ,DJ,SA,S10,SK,S9,HA,H8,H7,C9 D10,D9 500 11

echo "== what goes into the skat before a Null: every pair that leaves one hole at most (NullDiscard)"
away() { # ten cards, the two that were put away; the lesson prints what is lost, on average over both seats
  for leader in 1 2; do LAYOUTS=12 nice -n 15 lab/bin/hand play "$1" "$2" N $leader 1500 6; done
}
away CA,CK,C10,C9,C7,H8,H7,DJ,D8,D7 S9,HQ
away CK,C10,C9,C7,HQ,H8,H7,DJ,D8,D7 CA,S9
away CK,C10,C9,C7,S9,H8,H7,DJ,D8,D7 CA,HQ
away CJ,C10,C8,C7,SA,S9,S8,S7,H9,H7 HK,D10
away CJ,C10,C8,C7,S9,S8,S7,HK,H9,H7 SA,D10
away CJ,C10,C8,C7,S9,S8,S7,H9,H7,D10 SA,HK
away C10,C7,S10,S8,S7,H9,H8,H7,D8,D7 CQ,DK
away C7,S10,S8,S7,H9,H8,H7,DK,D8,D7 CQ,C10
away CQ,C7,S10,S8,S7,H9,H8,H7,D8,D7 C10,DK
