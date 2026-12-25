#!/usr/bin/env bash
# The single hands of lesson 8 about Kontra and Re (SAID in src/lessons/ramsch.tsx). Prints how often the declarer wins; the numbers in
# the lesson are rounded from these. Run lab/run.sh build first. About ten minutes on one core.
#
#   sim kontra --ten   one defender holds these ten cards; only the deals count in which somebody else gets the bid and plays this game
#   hand play          the declarer holds these ten cards, two are in the skat; TRUMPS: one defender holds at least so many of the others
set -euo pipefail
cd "$(dirname "$0")/.."
seen=$(mktemp)
trap 'rm -f "$seen"' EXIT

defender() { # what it is, ten cards, game, deals
  nice -n 15 lab/bin/sim kontra --threads 1 --n "$4" --skats 60 --seed 81 --ten "$2" --game "$3" --out "$seen" 2> /dev/null
  # field 8: won, field 9: overbid, lost whatever happens
  awk -F, -v what="$1" -v hand="$2 against $3" '
    $9 == 0 { n++; won += $8 }
    END { p = won / n; printf "%-40s %-34s %5.1f +- %.1f  (%d deals)\n", what, hand, 100 * p, 100 * sqrt(p * (1 - p) / n), n }' "$seen"
}
declarer() { # ten cards, skat
  for trumps in 0 4; do
    echo -n "one defender has $trumps trumps or more: "
    TRUMPS=$trumps nice -n 15 lab/bin/hand play "$1" "$2" H 0 1000 7
  done
}

echo "== Kontra: ten cards of a defender"
defender "♣J, three trumps, two aces" CJ,HK,H8,SA,S10,DA,D9,D7,C9,C8 H 12000
defender "five trumps, no ace" SJ,H10,H9,H8,H7,SQ,S8,D9,CQ,C8 H 150000
defender "four trumps, every suit" SJ,HA,H9,H8,SK,S9,DQ,D8,C10,C8 H 12000
defender "four trumps, no diamond" SJ,HA,H9,H8,SK,SQ,S9,S7,C10,C8 H 30000
defender "Grand, three aces and no jack" CA,C9,SA,SK,S8,DA,D9,D7,H9,H8 G 4000
defender "Grand, two jacks and two aces" SJ,HJ,SA,SK,S8,DA,D10,C9,C8,H7 G 8000

echo "== Re: ten cards of the declarer"
declarer CJ,SJ,HA,H10,H9,H8,SA,SK,DA,C9 D7,C8
declarer SJ,HJ,HA,HK,H9,H8,SA,SK,D10,D7 C8,C9
