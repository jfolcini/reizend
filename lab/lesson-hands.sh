#!/usr/bin/env bash
# The single hands quoted in lesson 3 (src/lessons/pik.tsx, src/content/games/pik.ts), played out by the three simulated players.
# Prints win rates; the numbers in the lesson are rounded from these. Run lab/run.sh build first. About fifteen minutes on one core.
#
#   pick  ten cards, game, who leads (0 declarer, 1 left, 2 right), deals, seed      picking up against a hand game
#   hand disc  twelve cards, game, who leads, deals, seed                            every pair in ONLY on the same deals
set -euo pipefail
cd "$(dirname "$0")/.."
export PLAYED=1 TOP=20
pick() { nice -n 15 lab/bin/pick "$@"; }
disc() { ONLY="$5" nice -n 15 lab/bin/hand disc "$1" "$2" "$3" "$4" 33; }

echo "== would you play this alone? (hero)"
export NOHAND=1
pick HJ,SA,SQ,CK,CQ,C7,HK,H9,D10,D8 C 1 300 6
pick CJ,SJ,HJ,DK,D8,S9,S7,HQ,H8,C9 S 1 300 6
pick CJ,SA,SK,S9,S7,HA,H8,CA,C9,D8 S 0 300 6
pick DJ,C10,CK,CQ,C9,C8,C7,SA,S10,H7 C 1 400 5

echo "== two suits of equal length"
pick CJ,HJ,CK,CQ,C9,C8,C7,DA,D10,D8 C 1 120 33
pick CJ,HJ,CK,CQ,C9,C8,C7,DA,D10,D8 D 1 240 33
pick CJ,DJ,CK,C9,C8,SA,HK,DA,D10,DK C 1 300 6
pick CJ,DJ,CK,C9,C8,SA,HK,DA,D10,DK D 1 300 6
nice -n 15 lab/bin/equal-suits 700 5 0

echo "== no, one or two useful cards in the skat"
USE="SJ,HJ,DJ,SA,SK,S7,CA,HA,DA" pick CJ,S10,SQ,S9,S8,C10,HK,DK,DQ,D7 S 1 900 5
unset NOHAND

echo "== look or leave it closed"
pick CJ,SJ,SA,SK,S9,S7,HA,H8,D9,C8 S 0 400 5
pick CJ,HJ,SK,S9,S8,S7,CA,C8,H10,D10 S 1 300 5
pick CJ,SJ,SK,S9,S7,CA,C8,H10,D10,D7 S 1 300 5
pick CJ,SJ,SQ,S9,S8,S7,CA,C7,H10,D10 S 1 300 5
pick CJ,HJ,SA,SK,S9,S7,HA,H8,C10,D10 S 1 300 5
pick CJ,SJ,SK,SQ,S9,S7,HA,C10,D10,D8 S 1 300 5
pick SJ,HJ,SA,S10,S9,S7,HA,H8,D10,C9 S 1 300 5
nice -n 15 lab/bin/handgame 2250 7

echo "== which two cards go"
disc SJ,HJ,S10,SQ,S8,S7,CA,C9,H10,H9,H7,D10 S 1 200 "H10,D10;C9,D10;H7,D10;H9,H7;C9,H7;C9,H10;H10,H7;CA,D10;CA,C9;CA,H10"
disc DJ,CA,C10,CK,C9,C7,S10,SQ,H9,H7,DA,D10 C 0 200 "S10,SQ;S10,H7;H9,H7;SQ,H7;S10,D10;SQ,D10;H7,D10;DA,D10"
disc HJ,DJ,HA,H10,HK,H7,CK,CQ,C8,C7,S10,S9 H 2 200 "CK,S10;CK,CQ;C7,S10;S10,S9;CQ,S10;CK,S9;CQ,S9;CK,C7;CQ,C7;C8,C7;C7,S9"
disc SJ,HJ,SA,SK,S9,S7,CA,C7,HQ,H8,DQ,D9 S 1 200 "HQ,DQ;DQ,D9;HQ,H8;H8,D9;HQ,D9;H8,DQ;C7,HQ;C7,DQ;C7,H8;C7,D9;CA,C7"
disc SJ,DJ,S10,SQ,S9,S8,S7,CA,C8,HQ,H9,DK S 0 200 "H9,DK;HQ,DK;HQ,H9;C8,DK;C8,H9;C8,HQ;S8,S7;CA,C8"
disc CJ,HJ,CK,CQ,C9,C8,C7,DA,D10,D8,SA,H8 C 1 200 "H8,D8;H8,D10;D10,D8;DA,H8;SA,H8;DA,D8;DA,D10;SA,D8"

echo "== the annotated game: skat put away in a deal that fits the auction"
AUCTION=1 ONLY="CQ,D10;H9,H8;HQ,D10;H7,D10" nice -n 15 lab/bin/hand disc CJ,HJ,SA,S10,SK,S9,HQ,H9,H8,H7,CQ,D10 S 1 1000 99
