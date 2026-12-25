# The lab

Skat players live by rules of thumb. The lab deals the cards many thousand times and counts. It produces

- `src/ai/handEval.ts` + `src/ai/weights.ts`: the chance that the declarer wins with a given hand, used by the
  computer players for bidding, choosing a game and discarding;
- `data/lab/*.json`: the tables behind statements like "in our simulation ...". Every file has an `about` block (method,
  number of deals, date, caveat) and, except for `breakeven.json` and `evaluator.json`, plain sentences under `reading`;
- `src/content/odds.ts`: card odds that need no simulation, because they can be counted exactly.

The tables in this document are filled in from the JSON files by `lab/report.py`. "62 ± 3" is a win rate in per cent with its
standard error. A difference of less than two standard errors is called "no measurable difference". That does not prove it is zero.

## How it works

### 1. An open-card solver (`lab/solver.c`)

If everybody could see all cards, a deal would have one exact result. The solver finds it by alpha-beta search on bit
masks: suit games, Grand and Null, from the first card or from the middle of a trick, either the exact number of card
points or just "does the declarer reach X?". `lab/test_solver.c` compares it with a deliberately naive minimax that shares
only the translation of card numbers: 60,000 random endgames of two to five cards, all game types, all positions within a
trick, exact values, bounds and move lists. No difference.

Where exact answers are not needed, only the first few moves of the move ordering are searched while the hands are still long:

| "61 or not?" from the first card | positions searched, suit | same answer, suit | positions searched, Grand | same answer, Grand |
|---|---|---|---|---|
| exact | 9,900 | | 31,900 | |
| `WIDTH_WIDE` | 3,600 | 98 % | 3,900 | 97 % |
| `WIDTH_PLAY` | 350 | 94 % | 250 | 92 % |

(500 to 700 suit deals, 300 Grands.) The wrong answers go both ways. An exact answer takes about 2 ms in a suit game.

### 2. Players who cannot see through the cards (`lab/play.c`)

Open-card results are biased. The declarer knows where the missing ten sits, the defenders find every killing lead. So the main
numbers come from games that are *played*. Whoever has to play a card

1. deals the cards he cannot see 8 times (first trick) or 12 times, respecting every suit somebody has shown to be out of;
2. as a defender, prefers layouts that make sense: the declarer's twelve cards should be worth this game, and the two cards
   in the skat should be ones a sensible declarer puts away (both judged by the evaluator);
3. solves every layout with open cards (`WIDTH_PLAY`) and plays the card that wins in most of them. Ties go to the card that also does
   well if the target were nine points harder, then to habit (cheap cards first).

He is decent, but not human: he never bluffs, reads no signals from his partner's cards, and believes he will always guess
right later, because in each imagined layout he can see.

Played results are better for the declarer than open-card results: 76 % against 68 % in the suit games of the table below, 90 % against
81 % in Grand, 59 % against 43 % in Null. What the defenders do not know is worth more than what the declarer does not know.

### 3. The evaluator (`lab/fit.py`, `lab/refine.py`)

Input: the ten cards after discarding, the game, forehand or not, the points in the skat and, if known, the two cards put
away. Output: the chance to win. It is a logistic regression on table entries, so evaluating a hand is a dozen lookups (about 0.2 µs in
Node on the busy machine this was written on):

- **suit games**: number of trumps; which jacks; which cards of the trump suit; for each side suit the pattern (which of A 10
  K Q and how many duds), separately for 4, 5, 6, 7, 8, 9+ trumps; number of side cards that can be beaten; points in the skat;
  forehand;
- **Grand**: which jacks, with and without the lead; the pattern of each suit by number of jacks, plus an extra when on lead;
  losers; points in the skat; whether there is any ace at all;
- **Null** (closed and open): every suit has a risk that depends on the cards held in it, zero if you can always play under. The
  chance to win is exp(-sum of the risks): you have to survive every suit.

A card in the skat is out of the game, so what lies below it moves up: ace-king is as good as ace-ten once the ten is put away.

Fitting takes two steps, because played games are expensive and open-card results are cheap. The shape comes from open-card deals: 60,000 suit
games, 40,000 Grands, 60,000 each for Null and open Null. Then played games set the level: a new scale plus a handful of
terms (trumps, jacks, aces, points in the skat, the lead; in Grand also empty suits and "no ace"), and for Null the risk of each pattern. Open Null is not corrected, because
there the defenders do see the declarer's cards.

<!-- lab:evaluator -->
| model | played games | won % | log loss | log loss of a constant | area under the curve |
|---|---|---|---|---|---|
| suit games | 5067 | 73 | 0.315 | 0.583 | 0.916 |
| Grand | 9360 | 73 | 0.362 | 0.586 | 0.889 |
| Null | 6000 | 59 | 0.451 | 0.678 | 0.861 |

| predicted → observed %, by tenth | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| suit games | 9→7 | 31→34 | 51→54 | 69→69 | 82→79 | 92→90 | 97→97 | 100→100 | 100→100 | 100→100 |
| Grand | 14→14 | 34→36 | 54→55 | 68→66 | 79→77 | 88→87 | 94→94 | 98→98 | 99→100 | 100→100 |
| Null | 9→8 | 23→23 | 33→33 | 42→42 | 52→53 | 63→64 | 76→76 | 89→91 | 97→98 | 99→99 |

| auction games (seen by no fit) | games | predicted % | won % |
|---|---|---|---|
| all | 1189 | 77.2 | 78.0 ± 1.2 |
| suit games | 482 | 71.7 | 73.7 ± 2.0 |
| Grand | 650 | 82.0 | 82.0 ± 1.5 |
| Null | 28 | 51.6 | 57.1 ± 9.4 |
| open Null | 29 | 85.5 | 79.3 ± 7.5 |
<!-- /lab -->

### 4. Comparisons

A maxim says "do A rather than B". The lab takes one deal, forces A, plays it out, goes back, forces B and plays it out
again. Both results come from the same cards, so the noise is much smaller than in two separate samples. "Open cards" means that
everybody sees everything *after* the forced card. That is far cheaper and therefore more precise, but it answers a different question: a lead
whose point is to find out something, or to hide something, is worth nothing there.

### A correction after the first version

The first played Grands all had at least four jacks and aces together. For weaker hands the evaluator was guessing, and it guessed too high: three jacks, two tens and no ace
were said to win 73 % of their Grands and won 57 ± 1.4 %. `exp weakgrands` therefore plays 6,000 Grands with only three or four jacks and aces, and the fit got two more terms, empty suits and "no ace at all".
On hands without an ace the prediction is now right in every band (said 61 %, won 63 ± 2; said 77 %, won 79 ± 2). Suit games and Null did not change, and the tables below
moved by one point at most, within their standard errors, so they are shown as first published.

A second effect remains and belongs to whoever uses the evaluator to *choose*: the best of some fifty discards looks better than it is, because it owes part of its place to a lucky error. For the discard it likes best the
evaluator said 50 % and 40 % won, said 65 % and 54 % won; above 85 % it was right (4,200 Grands; 3,570 suit games show the same). `src/ai/bidding.ts` corrects for that. For a discard somebody else has made the
numbers hold as they are.

## Results

### What a hand is worth (`hands.json`)

Win rate of a suit game by what you hold *before* the skat. The declarer picks up, puts away the best two cards and plays the suit
he started from, whatever he found.

<!-- lab:hands_suit -->
| dealt trumps | no side ace | 1 ace | 2 aces | 3 aces | all hands | deals |
|---|---|---|---|---|---|---|
| 4 | 21 ± 1.8 | 36 ± 2.1 | 62 ± 2.1 | 79 ± 2.2 | 36 ± 1.2 | 1200 |
| 5 | 49 ± 2.4 | 66 ± 3.0 | 84 ± 2.7 | 94 ± 1.9 | 62 ± 1.7 | 763 |
| 6 | 81 ± 3.2 | 90 ± 2.1 | 98 ± 1.3 | 99 ± 0.9 | 86 ± 1.8 | 588 |
| 7 | 98 ± 0.9 | 99 ± 0.7 | 100 ± 0.7 | 100 ± 0.7 | 99 ± 0.6 | 583 |
| 8 | 100 ± 0.7 | 100 ± 0.7 | 100 ± 0.7 |  | 100 ± 0.2 | 440 |
| 9 | 100 ± 0.7 | 100 ± 0.7 |  |  | 100 ± 0.3 | 293 |
<!-- /lab -->

The same deals, sorted by the ten cards he actually played with:

<!-- lab:hands_after -->
| trumps after discarding | no side ace | 1 ace | 2 aces | 3 aces |
|---|---|---|---|---|
| 5 | 21 ± 3.0 | 50 ± 2.6 | 70 ± 3.4 | 85 ± 5.3 |
| 6 | 65 ± 3.2 | 82 ± 2.8 | 95 ± 2.5 | 99 ± 0.9 |
| 7 | 92 ± 3.2 | 100 ± 0.5 | 100 ± 0.6 | 100 ± 0.8 |
| 8 | 100 ± 0.7 | 100 ± 0.4 | 100 ± 0.5 |  |
| 9 | 100 ± 0.7 | 100 ± 0.5 |  |  |
<!-- /lab -->

Jacks, for 5, 6 and 7 dealt trumps:

<!-- lab:hands_jacks -->
| dealt trumps | ♣J and ♠J | ♣J, not ♠J | ♠J, not ♣J | neither |
|---|---|---|---|---|
| 5 | 79 ± 3.4 | 70 ± 3.1 | 56 ± 3.5 | 45 ± 3.6 |
| 6 | 95 ± 2.5 | 91 ± 3.5 | 80 ± 4.2 | 73 ± 4.7 |
| 7 | 100 ± 0.5 | 99 ± 0.7 | 97 ± 1.8 | 97 ± 2.2 |
<!-- /lab -->

Grand by dealt jacks and aces:

<!-- lab:hands_grand -->
| seat | jacks | no ace | 1 ace | 2 aces | 3 aces | 4 aces |
|---|---|---|---|---|---|---|
| forehand | 1 |  |  | 32 ± 2.1 | 69 ± 3.9 | 89 ± 2.6 |
| forehand | 2 |  | 49 ± 2.2 | 71 ± 3.9 | 88 ± 2.7 | 98 ± 1.2 |
| forehand | 3 | 56 ± 2.2 | 87 ± 2.9 | 97 ± 1.3 | 100 ± 0.8 | 100 ± 0.8 |
| forehand | 4 | 73 ± 3.5 | 94 ± 1.9 | 100 ± 0.8 | 100 ± 0.8 | 100 ± 0.8 |
| not on lead | 1 |  |  | 34 ± 2.1 | 62 ± 3.9 | 80 ± 3.3 |
| not on lead | 2 |  | 47 ± 2.2 | 66 ± 3.8 | 89 ± 2.5 | 98 ± 1.1 |
| not on lead | 3 | 53 ± 2.2 | 90 ± 2.6 | 97 ± 1.3 | 99 ± 0.8 | 100 ± 0.8 |
| not on lead | 4 | 81 ± 3.1 | 98 ± 1.4 | 100 ± 0.8 | 100 ± 0.8 | 100 ± 0.8 |
<!-- /lab -->

### Does the club count work? (`handcount.json`)

Yes, as a threshold. Hands with exactly 8½ points win a little less than the rule's 70 %, hands above it clearly more. Half points hardly move
the win rate.

<!-- lab:handcount -->
| suit count | win % | share of hands % | deals |
|---|---|---|---|
| 6 | 15 ± 3.6 | 7.6 | 75 |
| 6.5 | 21 ± 4.2 | 8.3 | 84 |
| 7 | 38 ± 3.4 | 11.7 | 154 |
| 7.5 | 39 ± 4.2 | 10.4 | 123 |
| 8 | 62 ± 3.7 | 12.1 | 221 |
| 8.5 | 61 ± 4.3 | 8.9 | 152 |
| 9 | 81 ± 3.7 | 8.3 | 221 |
| 9.5 | 84 ± 3.4 | 5.7 | 138 |
| 10 | 89 ± 3.4 | 4.6 | 223 |
| 10.5 | 96 ± 3.3 | 2.9 | 148 |
| 11 | 97 ± 2.8 | 2.1 | 227 |
| 11.5 | 95 ± 5.4 | 1.2 | 131 |
| ≥ 12 | 99 ± 1.9 | 1.6 | 1086 |

| from | win % | share of hands % |
|---|---|---|
| 7 | 64 ± 1.4 | 69.7 |
| 7.5 | 70 ± 1.5 | 58.0 |
| 8 | 76 ± 1.6 | 47.6 |
| 8.5 | 81 ± 1.6 | 35.4 |
| 9 | 88 ± 1.6 | 26.5 |
| 9.5 | 91 ± 1.5 | 18.2 |
| 10 | 94 ± 1.7 | 12.5 |

| Grand count | win % | share of hands % | deals |
|---|---|---|---|
| 5 | 72 ± 2.0 | 12.0 | 648 |
| 6 | 85 ± 1.7 | 4.5 | 874 |
| 7 | 96 ± 1.0 | 1.0 | 707 |
| 8 | 100 ± 0.2 | 0.1 | 499 |
| ≥ 9 | 100 ± 0.2 | 0.0 | 451 |
<!-- /lab -->

The Grand row with 5 points contains one group that was not played: hands with only three jacks and aces, which reach five points with ♣J and the
lead. The evaluator's estimate stands in for them (`partlyEstimated` in the file), with a guessed standard error of 5 points. `lab/run.sh`
plays them.

### What is a card worth? (`worth.json`)

The items of the club count, each with the weight that fits the simulation best.

<!-- lab:worth -->
| item | club count | simulation |
|---|---|---|
| each trump | 1 | 1.00 |
| trump ace, on top | 1 | 0.58 ± 0.11 |
| trump ten, on top | 1 | 0.50 ± 0.11 |
| each sure jack trick, on top | 1 | 0.52 ± 0.07 |
| each side ace | 1 | 0.80 ± 0.07 |
| ten next to the ace, on top | 1 | 0.44 ± 0.12 |
| king next to ace and ten, on top | 0.5 | -0.13 ± 0.26 |
| ten with king, no ace | 1 | 0.45 ± 0.14 |
| ten without ace and king | 0.5 | 0.17 ± 0.08 |
| king, queen and a small one | 0.5 | -0.27 ± 0.23 |
| each empty side suit | 0 | 0.13 ± 0.11 |
| forehand | 0.5 | 0.08 ± 0.10 |

A shorter count that follows from it (1 per trump, 1 per side ace, 1/2 each for the trump ace, the trump ten, a sure jack trick and a ten next to its ace or king): exactly 7 points win 64 ± 3.3 %, 7½ 80 ± 2.9 %, 7 and more 78 ± 1.6 %. It ranks hands about as well as the club count (0.79 against 0.78, measured on the deals it was fitted on). Our own fit, not a club rule.

On the scale of the simulation (every trump one point) a hand has even chances at 6.3 points and wins two times out of three at 6.9; around there one more point is worth roughly 30 percentage points. 3134 deals.
<!-- /lab -->

### Seats (`seats.json`)

<!-- lab:seats -->
| seat | win % | share of games % | share of lost games % |
|---|---|---|---|
| forehand | 76.3 ± 2.0 | 36.9 ± 1.4 | 39.7 ± 3.0 |
| middlehand | 78.9 ± 2.1 | 31.1 ± 1.3 | 29.8 ± 2.8 |
| rearhand | 78.9 ± 2.1 | 32.0 ± 1.4 | 30.5 ± 2.8 |

All games: 78.0 ± 1.2 % won; 0.9 % of the deals were passed in.

| game | win % | share of games % |
|---|---|---|
| diamonds | 82.1 ± 4.7 | 5.6 |
| hearts | 69.6 ± 5.2 | 6.6 |
| spades | 76.1 ± 4.0 | 9.5 |
| clubs | 71.3 ± 3.0 | 18.8 |
| grand | 82.0 ± 1.5 | 54.7 |
| null | 57.1 ± 9.4 | 2.4 |
| null open | 79.3 ± 7.5 | 2.4 |

| five or six dealt trumps, same mix of hands | forehand | middlehand | rearhand |
|---|---|---|---|
| played, win % | 63.7 ± 2.5 | 65.8 ± 2.3 | 71.7 ± 2.3 |

Lead with open cards: suit game +0.42 ± 0.03 log-odds (60,000 deals), grand +0.56 ± 0.03 log-odds (40,000 deals).
<!-- /lab -->

Two findings and one open question. The folklore that some 70 % of lost games are played from middlehand does not show: middlehand's share of the
losses is its share of the games. Forehand plays most often, because the listener gets the game when limits are equal. What the lead is
worth stays open: with open cards forehand gains about 10 points in a suit game, but played out it did worst with equal hands. The simulated
declarer picks his first card from only 8 imagined layouts, which probably costs him part of the advantage. Do not teach that the lead is worthless.

### Maxims (`sayings.json`)

<!-- lab:sayings -->
**suit-length** (defenders win %). Opening lead against a suit game: longest or shortest side suit? (Defender with a side suit of three or more and one of one or two cards; within the suit the simulated player picks the card.)

| method | deals | longest side suit | shortest side suit | difference | n | verdict |
|---|---|---|---|---|---|---|
| played | all | 33.6 | 32.6 | +1.1 ± 1.2 | 1600 | no measurable difference |
| played | declarer plays next (middlehand) | 35.0 | 32.8 | +2.2 ± 1.7 | 800 | no measurable difference |
| played | partner plays next, declarer last (rearhand) | 32.3 | 32.4 | -0.1 ± 1.7 | 800 | no measurable difference |
| open cards | all | 61.0 | 58.1 | +2.9 ± 0.3 | 10913 | first better |
| open cards | declarer plays next (middlehand) | 62.0 | 59.1 | +2.8 ± 0.4 | 5456 | first better |
| open cards | partner plays next, declarer last (rearhand) | 60.0 | 57.0 | +3.0 ± 0.4 | 5457 | first better |
| open cards | short suit holds a ten without the ace | 59.2 | 53.4 | +5.8 ± 0.6 | 2112 | first better |
| open cards | short suit holds no such ten | 61.4 | 59.2 | +2.2 ± 0.3 | 8801 | first better |

Long against short: +2.2 ± 1.7 points when the declarer plays next, -0.1 ± 1.7 points when partner does, played out. The pattern would fit the saying, but it is well within chance: no measurable difference between the seats. With open cards the long suit is better in both seats by about three points, more so when the short suit holds a bare or badly guarded ten.

**trump-lead** (defenders win %). Opening lead against a suit game: trump or a side suit?

| method | deals | trump | side suit | difference | n | verdict |
|---|---|---|---|---|---|---|
| played | all | 32.7 | 39.7 | -7.0 ± 2.5 | 300 | second better (weak evidence) |
| played | declarer plays next (middlehand) | 32.0 | 41.3 | -9.3 ± 3.6 | 150 | second better (weak evidence) |
| played | partner plays next, declarer last (rearhand) | 33.3 | 38.0 | -4.7 ± 3.5 | 150 | no measurable difference |
| played | declarer has 4 or 5 trumps | 43.0 | 55.6 | -12.7 ± 3.7 | 142 | second better |
| played | declarer has 6 trumps | 24.8 | 27.7 | -2.9 ± 3.7 | 137 | no measurable difference |
| played | leader holds 4 or more trumps | 57.3 | 62.2 | -4.9 ± 4.6 | 82 | no measurable difference |
| open cards | all | 52.5 | 65.4 | -12.9 ± 0.6 | 3000 | second better |
| open cards | declarer plays next (middlehand) | 54.9 | 66.5 | -11.7 ± 0.9 | 1500 | second better |
| open cards | partner plays next, declarer last (rearhand) | 50.1 | 64.3 | -14.1 ± 0.9 | 1500 | second better |
| open cards | declarer has 4 or 5 trumps | 64.2 | 75.1 | -10.9 ± 0.9 | 1342 | second better |
| open cards | declarer has 6 trumps | 43.4 | 57.5 | -14.1 ± 1.0 | 1434 | second better |
| open cards | declarer has 7 or more trumps | 40.6 | 58.0 | -17.4 ± 2.6 | 224 | second better |
| open cards | leader holds 4 or more trumps | 73.1 | 80.3 | -7.2 ± 1.0 | 725 | second better |

A trump lead costs the defenders: -7.0 ± 2.5 points against the best side suit when played out, -12.9 ± 0.6 points with open cards. Even against a declarer with only four or five trumps it is worse on average (-10.9 ± 0.9 points with open cards).

**card-lead** (defenders win %). Opening lead against a suit game by kind of card. Effect on the defenders' chance to win compared with a dud from a suit of three or more cards, on the same deals.

| lead | played: all | declarer next | declarer last | open cards: all | declarer next | declarer last |
|---|---|---|---|---|---|---|
| singleton (not an ace) | +12.2 ± 7.4 | +28.9 ± 10.7 | -4.0 ± 9.3 | +5.7 ± 0.8 | +6.0 ± 1.2 | +5.5 ± 1.2 |
| ace | +8.0 ± 5.4 | +16.2 ± 7.3 | +0.4 ± 7.8 | +4.9 ± 0.8 | +3.8 ± 1.1 | +5.9 ± 1.0 |
| king or queen | -0.6 ± 5.5 | +7.8 ± 7.1 | -9.7 ± 8.3 | +2.9 ± 0.6 | +2.5 ± 0.9 | +3.4 ± 0.8 |
| dud from three or more cards | 0 (reference) | 0 (reference) | 0 (reference) | 0 (reference) | 0 (reference) | 0 (reference) |
| dud from a doubleton | -9.6 ± 5.8 | +2.6 ± 8.2 | -22.3 ± 7.9 | -1.6 ± 0.8 | -1.3 ± 1.1 | -2.0 ± 1.1 |
| ten without the ace | +3.1 ± 6.8 | +7.1 ± 9.4 | +0.7 ± 9.7 | -3.2 ± 0.9 | -4.3 ± 1.3 | -2.1 ± 1.2 |

Compared with a dud from a long suit, with open cards: ace +4.9 ± 0.8 points, singleton +5.7 ± 0.8 points, king or queen +2.9 ± 0.6 points, dud from a doubleton -1.6 ± 0.8 points, ten without its ace -3.2 ± 0.9 points. So a singleton or an ace is the best opening and an unprotected ten the worst. The played deals point the same way for ace and singleton, but with standard errors of 5 to 7 points they prove nothing on their own. The test does not tell a nine from a seven or an eight: it backs the saying about the nine only in the sense that small cards are weak openings.

**draw-trumps** (declarer win %). Declarer in forehand with at least one side ace: trump first or a side ace first? (First card only, free play afterwards.)

| method | deals | trump | side ace | difference | n | verdict |
|---|---|---|---|---|---|---|
| played | all | 77.0 | 66.7 | +10.3 ± 2.5 | 300 | first better |
| played | 5 trumps | 64.0 | 55.0 | +9.0 ± 4.7 | 100 | no measurable difference |
| played | 6 trumps | 75.0 | 69.0 | +6.0 ± 4.5 | 100 | no measurable difference |
| played | 7 or more trumps | 92.0 | 76.0 | +16.0 ± 3.9 | 100 | first better |
| played | holds no black jack | 76.3 | 64.5 | +11.8 ± 4.5 | 93 | first better (weak evidence) |
| played | one side ace | 75.5 | 63.1 | +12.4 ± 3.0 | 233 | first better |
| played | two or three side aces | 82.1 | 79.1 | +3.0 ± 4.2 | 67 | no measurable difference |
| open cards | all | 61.0 | 56.9 | +4.1 ± 0.4 | 3000 | first better |
| open cards | 5 trumps | 37.9 | 36.0 | +1.9 ± 0.7 | 1000 | first better (weak evidence) |
| open cards | 6 trumps | 69.7 | 64.0 | +5.7 ± 0.8 | 1000 | first better |
| open cards | 7 or more trumps | 75.3 | 70.6 | +4.7 ± 0.8 | 1000 | first better |
| open cards | holds the two black jacks | 77.0 | 69.8 | +7.2 ± 1.6 | 265 | first better |
| open cards | holds no black jack | 47.9 | 43.8 | +4.1 ± 0.9 | 860 | first better |
| open cards | one side ace | 57.7 | 52.7 | +5.0 ± 0.5 | 2390 | first better |
| open cards | two or three side aces | 73.6 | 73.1 | +0.5 ± 0.8 | 610 | no measurable difference |

The saying holds. Trump first wins 10.3 ± 2.5 points more when played out and 4.1 ± 0.4 points more with open cards, and it is no worse with only five trumps (+1.9 ± 0.7 points). With two or three side aces the order makes no measurable difference (+0.5 ± 0.8 points).

**grand-aces** (defenders win %). Opening lead against a Grand by a defender who holds an ace: the ace or something else?

| method | deals | ace | another side card | difference | n | verdict |
|---|---|---|---|---|---|---|
| played | all | 29.3 | 27.7 | +1.7 ± 2.8 | 300 | no measurable difference |
| played | declarer plays next (middlehand) | 28.7 | 26.0 | +2.7 ± 3.8 | 150 | no measurable difference |
| played | partner plays next, declarer last (rearhand) | 30.0 | 29.3 | +0.7 ± 4.2 | 150 | no measurable difference |
| played | holds one ace | 28.0 | 27.5 | +0.5 ± 3.7 | 189 | no measurable difference |
| played | holds two or more aces | 31.5 | 27.9 | +3.6 ± 4.2 | 111 | no measurable difference |
| open cards | all | 56.5 | 64.3 | -7.8 ± 0.4 | 8000 | second better |
| open cards | declarer plays next (middlehand) | 57.4 | 65.1 | -7.7 ± 0.5 | 4000 | second better |
| open cards | partner plays next, declarer last (rearhand) | 55.7 | 63.5 | -7.9 ± 0.5 | 4000 | second better |
| open cards | holds one ace | 49.4 | 60.5 | -11.0 ± 0.5 | 5060 | second better |
| open cards | holds two or more aces | 68.7 | 71.0 | -2.2 ± 0.5 | 2940 | second better |

Played out, the ace against the best other card: +1.7 ± 2.8 points, no measurable difference. If everybody could see the cards, another lead would be better by 8 points, because the defenders would know where partner's strength lies. At the table they do not, and there the ace costs nothing measurable.

**leave-suit** (defenders win %). Defender on lead during the play, ace and ten of one of his suits are gone, he also has a suit where they are not: go on with the dead suit or switch?

| method | deals | go on | switch | difference | n | verdict |
|---|---|---|---|---|---|---|
| played | all | 31.7 | 36.3 | -4.7 ± 2.4 | 300 | no measurable difference |
| played | declarer known to be out of the suit | 26.1 | 30.4 | -4.3 ± 4.3 | 69 | no measurable difference |
| played | declarer not known to be out of it | 33.3 | 38.1 | -4.8 ± 2.9 | 231 | no measurable difference |
| played | trick 2 to 4 | 24.8 | 36.8 | -12.0 ± 4.2 | 117 | second better (weak evidence) |
| played | trick 5 or later | 36.1 | 36.1 | +0.0 ± 2.9 | 183 | no measurable difference |

Going on with the dead suit against switching: -4.7 ± 2.4 points for the defenders. That leans the way of the saying, but it stays just within two standard errors: no measurable difference. In tricks 2 to 4 the gap is -12.0 ± 4.2 points, later there is none; as one subgroup among four that is a hint, not a finding.

**void** (declarer win %). Discard in a suit game: both cards of a two-card side suit without the ace, or one card each from two suits that then keep at least one card? (The best discard of either kind.)

| method | deals | empty a suit | two single cards | difference | n | verdict |
|---|---|---|---|---|---|---|
| played | all | 65.0 | 60.0 | +5.0 ± 3.0 | 300 | no measurable difference |
| open cards | all | 38.6 | 23.7 | +14.9 ± 0.7 | 3000 | first better |

With open cards emptying a suit is clearly better than putting away two single cards (14.9 ± 0.7 points more wins). Played out the difference is +5.0 ± 3.0 points: no measurable difference at this number of deals.

**ten** (declarer win %). Discard in a suit game with a ten that is bare or has one small companion and no ace: ten into the skat or keep it? (The best discard of either kind.)

| method | deals | ten into the skat | keep the ten | difference | n | verdict |
|---|---|---|---|---|---|---|
| played | all | 68.3 | 60.0 | +8.3 ± 3.3 | 300 | first better (weak evidence) |
| played | bare ten | 69.4 | 62.9 | +6.5 ± 7.9 | 62 | no measurable difference |
| played | ten with one other card | 68.1 | 59.2 | +8.8 ± 3.6 | 238 | first better (weak evidence) |
| open cards | all | 38.9 | 20.7 | +18.3 ± 0.8 | 3000 | first better |
| open cards | bare ten | 52.1 | 18.9 | +33.2 ± 1.8 | 714 | first better |
| open cards | ten with one other card | 34.8 | 21.2 | +13.6 ± 0.9 | 2286 | first better |

The badly guarded ten belongs in the skat: 8.3 ± 3.3 points more wins than keeping it when played out, 18.3 ± 0.8 points more with open cards (bare ten +33.2 ± 1.8 points, ten with one other card +13.6 ± 0.9 points).
<!-- /lab -->

### One card of a defender (`defense.json`)

Suit games that people would play, 9,000 deals with open cards after the card in question. The first 1,000 were also played to the end after each choice; those columns are
there to show whether they point another way, and they are too few to prove anything.

`lab/defense.c` works differently from the comparisons above in one point. When two *groups* of cards are compared, "the best card of each group" with open cards
favors the larger group, because hindsight finds something in it. So here the player who has to lead, and who sees his own ten cards only, names the card he would
take from either group. Only then are the two judged, both on the real deal.

First cards. Each is compared with a small card from a side suit of three or more without the ace, on the same deals; the number is the difference in wins of a hundred for
the defenders.

<!-- lab:first_cards -->
| first card | open cards: he plays next | he plays last | played: he plays next | he plays last | n |
|---|---|---|---|---|---|
| single card | +2.5 ± 0.9 | +4.9 ± 0.9 | -4.4 ± 4.0 | +2.9 ± 3.6 | 2657 |
| king with the ten | -0.2 ± 1.0 | +0.5 ± 0.9 |  |  | 1447 |
| small from a long suit | 0 (reference) | 0 (reference) | 0 (reference) | 0 (reference) | 3841 |
| small with five or more and the ace | -0.6 ± 2.2 | -0.9 ± 2.3 |  |  | 370 |
| small from two | -2.0 ± 0.8 | -1.5 ± 0.9 | -5.6 ± 4.2 | -4.0 ± 2.8 | 2457 |
| king or queen | -1.9 ± 0.7 | -2.2 ± 0.7 | -6.6 ± 3.1 | -1.4 ± 2.6 | 3369 |
| ace from two | -6.9 ± 1.2 | -4.5 ± 1.3 |  |  | 1321 |
| small beside an ace or a ten | -7.1 ± 0.9 | -5.1 ± 0.9 | -5.5 ± 3.2 | -2.3 ± 3.0 | 3569 |
| ace from three or four | -7.9 ± 1.1 | -4.5 ± 1.0 | -5.9 ± 3.7 | +2.4 ± 3.7 | 2845 |
| ace from five or more | -7.1 ± 2.9 | -11.1 ± 2.7 |  |  | 370 |
| ten without the ace | -9.2 ± 0.9 | -9.6 ± 0.9 | -9.8 ± 3.2 | -3.4 ± 3.1 | 3254 |
| trump | -8.8 ± 0.8 | -11.1 ± 0.8 | -10.8 ± 2.9 | -6.8 ± 2.3 | 5887 |
<!-- /lab -->

A single card is the best lead from either seat, and that includes the single ace. Without one, a small card from the long suit is ahead of one from two cards by
two points if the declarer plays next; if he plays last, the short suit is no better. So of "short to the friend, long to the foe" the second half shows and the first does not. With king and ten the king is
the card, as good as a small one from a long suit. An ace with others beside it costs four to eight points, and it gets worse: with up to three cards of the suit in the
leader's hand the declarer had none of it in 48 % of first tricks, 69 % of second ones and 79 % after that. A trump and a ten without its ace are the worst first cards. The two exceptions people name for the trump
(four or more in the leader's hand, four or five in the declarer's) change nothing.

Later cards. Every deal counts once per question, at the first position that fits. For the first two questions each position is judged twice, with the two defenders
in each other's place, so that nothing differs but the seat of the declarer.

<!-- lab:defense -->
|  | first way | second way | open cards: difference | n | played: difference |
|---|---|---|---|---|---|
| **dead**: Side suit the declarer is out of, ace and ten gone: that suit again, or one he may still have? | 24 | 22 | +2.0 ± 0.5 | 3586 | +3.2 ± 1.6 |
| he plays next | 26 | 22 | +3.5 ± 0.7 | 1793 | +4.5 ± 2.3 |
| he plays last | 22 | 21 | +0.6 ± 0.6 | 1793 | +2.0 ± 2.2 |
| he plays last, partner out of the suit too | 23 | 21 | +1.8 ± 0.8 | 1142 | +0.0 ± 2.7 |
| he plays last, partner not known to be out | 20 | 22 | -1.5 ± 1.1 | 651 |  |
| he plays next, partner out of the suit too | 28 | 22 | +6.0 ± 0.9 | 1142 | +3.9 ± 2.6 |
| he plays next, partner not known to be out | 22 | 23 | -0.9 ± 1.0 | 651 |  |
| **void**: Any side suit the declarer is out of: that suit, or one he may still have? | 21 | 21 | -0.6 ± 0.2 | 14018 | -0.6 ± 0.9 |
| he plays next | 22 | 22 | -0.1 ± 0.3 | 7009 | +0.4 ± 1.3 |
| he plays last | 19 | 20 | -1.1 ± 0.3 | 7009 | -1.7 ± 1.2 |
| he plays last, partner out of the suit too | 22 | 20 | +1.3 ± 0.7 | 1439 | -3.8 ± 2.8 |
| he plays last, partner not known to be out | 19 | 20 | -1.8 ± 0.4 | 5570 | -1.1 ± 1.4 |
| he plays next, partner out of the suit too | 28 | 21 | +6.4 ± 0.8 | 1439 | +8.2 ± 2.8 |
| he plays next, partner not known to be out | 20 | 22 | -1.8 ± 0.4 | 5570 | -1.6 ± 1.5 |
| he plays next, 0 trumps in the leader's hand | 23 | 23 | +0.6 ± 0.7 | 1758 | +2.6 ± 2.4 |
| he plays next, 1 trumps in the leader's hand | 18 | 19 | -0.1 ± 0.6 | 1996 | -2.4 ± 2.6 |
| he plays next, 2 trumps in the leader's hand | 20 | 20 | +0.3 ± 0.6 | 1840 | +1.9 ± 2.6 |
| he plays next, 3 trumps in the leader's hand | 24 | 25 | -0.7 ± 1.0 | 1085 | -3.1 ± 3.6 |
| he plays next, 4 trumps in the leader's hand | 38 | 42 | -3.8 ± 1.8 | 292 |  |
| **ruff**: Side suit the partner is out of and the declarer is not known to be out of: that suit, or another? | 44 | 32 | +12.0 ± 1.1 | 1271 | +1.4 ± 3.5 |
| he plays next | 47 | 34 | +12.6 ± 1.5 | 626 |  |
| he plays last | 41 | 30 | +11.5 ± 1.6 | 645 |  |
| **return**: Side suit the partner has led, or one that nobody has touched? | 23 | 20 | +3.1 ± 0.6 | 2608 | -2.0 ± 2.3 |
| he plays next | 21 | 18 | +2.9 ± 0.9 | 1289 | -0.6 ± 3.2 |
| he plays last | 25 | 22 | +3.4 ± 0.9 | 1319 | -3.7 ± 3.2 |
| **third**: The declarer threw suit B on suit A: suit C, or something else? | 19 | 20 | -1.2 ± 0.5 | 3558 | -4.9 ± 1.5 |
| he plays next | 20 | 20 | -0.9 ± 0.7 | 1540 | -4.7 ± 2.5 |
| he plays last | 18 | 20 | -1.3 ± 0.6 | 2018 | -5.1 ± 2.0 |
| **ace**: Ace in a suit nobody has touched, or a card of another suit the declarer may still have? | 28 | 33 | -4.9 ± 0.4 | 6981 | -1.3 ± 1.6 |
| he plays next | 28 | 34 | -6.1 ± 0.6 | 3523 | -0.5 ± 2.2 |
| he plays last | 28 | 32 | -3.6 ± 0.6 | 3458 | -2.2 ± 2.4 |
| trick 1 | 34 | 39 | -4.9 ± 0.6 | 4011 | -2.2 ± 2.1 |
| trick 2 | 24 | 28 | -3.7 ± 0.8 | 1803 | +1.1 ± 3.3 |
| trick 3 or later | 16 | 22 | -6.6 ± 1.0 | 1167 | -1.5 ± 3.7 |
| ace alone | 42 | 36 | +5.3 ± 1.6 | 472 |  |
| 2 cards in the suit | 27 | 31 | -4.0 ± 0.8 | 2051 | -4.0 ± 2.9 |
| 3 cards in the suit | 28 | 34 | -5.6 ± 0.7 | 2601 | +1.4 ± 2.6 |
| 4 cards in the suit | 26 | 33 | -7.2 ± 1.0 | 1428 | -1.8 ± 3.7 |
| 5 cards in the suit | 28 | 37 | -8.4 ± 1.9 | 391 |  |
| the declarer really is out of the suit | 19 | 27 | -7.9 ± 0.5 | 4457 | -3.6 ± 1.9 |
| the declarer still has some | 44 | 44 | +0.4 ± 0.7 | 2524 | +2.2 ± 2.8 |
| **ace-low**: Suit with the ace: a small card, or the ace? | 30 | 28 | +2.6 ± 0.5 | 5889 | +0.0 ± 1.7 |
| he plays next | 31 | 28 | +2.8 ± 0.7 | 2958 | +1.7 ± 2.3 |
| he plays last | 30 | 28 | +2.3 ± 0.7 | 2931 | -1.9 ± 2.5 |
| 2 cards in the suit | 23 | 24 | -0.9 ± 1.0 | 776 |  |
| 3 cards in the suit | 28 | 26 | +1.4 ± 0.7 | 2382 | +1.2 ± 2.8 |
| 4 cards in the suit | 33 | 30 | +3.6 ± 0.9 | 2060 | +0.8 ± 2.7 |
| 5 cards in the suit | 40 | 33 | +7.0 ± 1.7 | 604 |  |
| **picture**: Suit without the ace, with a king or queen and small cards: the picture, or a small one? | 29 | 29 | -0.3 ± 0.3 | 7058 | +1.7 ± 1.3 |
| king with the ten | 37 | 34 | +2.9 ± 0.7 | 1587 | +4.1 ± 3.3 |
| king with the ten, he plays next | 38 | 34 | +3.1 ± 1.1 | 767 |  |
| king with the ten, he plays last | 36 | 33 | +2.7 ± 0.9 | 820 |  |
| king without the ten | 26 | 27 | -1.4 ± 0.4 | 2791 | +2.0 ± 2.2 |
| queen | 28 | 29 | -1.0 ± 0.4 | 2680 | +0.0 ± 1.9 |
| queen, he plays next | 30 | 31 | -1.3 ± 0.5 | 1348 | +0.0 ± 2.7 |
| queen, he plays last | 26 | 27 | -0.8 ± 0.5 | 1332 | +0.0 ± 2.7 |
| **quiet**: Small card from a suit of nothing but small cards, or from a suit with something to lose? | 30 | 26 | +3.2 ± 0.4 | 4785 | +1.5 ± 1.8 |
| he plays next | 30 | 26 | +3.0 ± 0.6 | 2346 | +3.2 ± 2.6 |
| he plays last | 30 | 26 | +3.4 ± 0.6 | 2439 | +0.0 ± 2.5 |
| single card | 33 | 29 | +4.3 ± 0.6 | 2728 | +3.8 ± 2.4 |
| two or three cards | 25 | 23 | +1.8 ± 0.7 | 2057 | -1.9 ± 2.8 |
| **ten-small**: The small card beside a ten whose ace is out, or another suit? | 22 | 27 | -5.8 ± 0.7 | 2111 | -0.4 ± 2.7 |
| he plays next | 22 | 27 | -5.6 ± 1.1 | 1037 | -3.8 ± 3.5 |
| he plays last | 22 | 28 | -6.1 ± 1.0 | 1074 | +2.3 ± 4.0 |
| **boss-ten**: Trick that is safe: a ten whose ace is gone, or a smaller card? | 38 | 34 | +3.9 ± 0.9 | 1248 |  |
| the declarer led that suit | 45 | 48 | -2.6 ± 2.2 | 269 |  |
| the partner led that suit | 30 | 24 | +6.3 ± 2.3 | 175 |  |
| the declarer is out of the suit | 36 | 30 | +5.5 ± 1.2 | 440 |  |
| he may still have some | 41 | 35 | +5.8 ± 1.7 | 364 |  |
| **bare-ten**: Trick that is safe: a bare ten whose ace is out, or a smaller card? | 36 | 28 | +7.0 ± 1.9 | 172 |  |
| **ten-or-ace**: Trick that is safe: a bare ten whose ace is out, or an ace? | 40 | 32 | +7.4 ± 3.8 | 68 |  |
| **lone-ace**: Trick that is safe: an ace without its ten, or a smaller card? | 37 | 33 | +4.0 ± 0.7 | 3151 |  |
| the declarer is out of the suit | 39 | 30 | +9.9 ± 0.8 | 1468 |  |
| he may still have some | 35 | 36 | -1.2 ± 1.0 | 1683 |  |
| **guard**: His trick, you cannot follow: the small card beside an ace or ten that can still be caught, or another one? | 13 | 15 | -1.8 ± 0.7 | 664 |  |
| beside the ace, the ten is out | 16 | 17 | -1.6 ± 0.9 | 365 |  |
| beside the ten, the ace is out | 11 | 13 | -2.0 ± 1.1 | 299 |  |
| **clear**: His trick, you cannot follow: the last small card of a suit, or one from a longer suit? | 14 | 12 | +1.8 ± 0.7 | 382 |  |
| **over**: He led a side suit, you play second and can beat him: do it, or not? | 35 | 30 | +5.5 ± 0.9 | 1358 |  |
| **enough**: Second seat, more than one card beats him: a lower one, or the highest of the suit? | 41 | 34 | +6.8 ± 1.1 | 1305 |  |
| the highest is the ace | 40 | 32 | +8.3 ± 1.3 | 1104 |  |
| **with-points**: Second seat, a picture and a small card both beat him: the picture, or the small one? | 33 | 29 | +3.4 ± 0.8 | 772 |  |
| **jack**: He led a small card, you have none of the suit: a jack on it, or leave it to the partner? | 17 | 46 | -29.3 ± 2.0 | 564 |  |
| **advance**: He leads, you have none of the suit, the partner still plays: a full in advance, or a small card? | 29 | 28 | +1.3 ± 1.0 | 1168 |  |
| he led a small card | 42 | 35 | +7.5 ± 1.4 | 577 |  |
| he led a picture | 20 | 20 | +0.4 ± 1.8 | 279 |  |
| he led an ace or a ten | 14 | 23 | -9.3 ± 1.8 | 312 |  |
| **not-yet**: The partner leads, the declarer plays last: a full already now, or something smaller? | 17 | 20 | -2.9 ± 0.6 | 2492 |  |
| the partner's card is the highest of its suit | 31 | 27 | +3.9 ± 1.5 | 563 |  |
| it is not | 13 | 18 | -4.9 ± 0.6 | 1929 |  |
<!-- /lab -->

- **A suit he is out of** (`void`). Where he sits matters, and so does the partner. He plays last: going on costs one point. He plays next: it costs two if the partner may still have to follow, and brings six
  if the partner is out of the suit too. Once ace and ten of the suit are gone (`dead`), going on does two to four points better from
  either seat, and the gap between the seats stays: no difference if he plays last, three to four points ahead if he plays next.
- **The partner's trump** (`ruff`) is worth more than anything else a defender can lead later, twelve points; the partner's suit (`return`) three.
- **Second seat.** Beating his card is right (`over`), and the lower of two cards that do it is better than the ace (`enough`). With none of the suit, a jack on a small card is the most expensive habit in this
  table, 29 points; a full in advance brings seven or eight if he led a small card, and costs nine if he led an ace or a ten (`jack`, `advance`).
- **A trick that is ours.** The ace of a suit he is out of goes on it (`lone-ace`). A ten whose ace is gone does too, unless he has led the suit himself (`boss-ten`).

**Why the ace looks different under `card-lead`.** That test was run with the earlier weights (see "Checks" below), and its declarers were much weaker: on 1,500 deals
with open cards the defenders won 57 of 100 after a small card from a long suit, and with the present weights 37. The same `exp cardlead` says +4.7 for the ace
with the earlier weights and -5.5 with the present ones, -3.9 and -8.2 for the ten without its ace, +5.8 and +4.4 for the single card. For the first card of a defender, use the
table here.

### How many tricks may the declarer lose? (`lost-tricks.json`)

6,000 suit games on hands with a club count of 8 or more, chosen by the count and played to the last card by three players who do not see each
other's cards.

<!-- lab:losttricks -->
| tricks lost | games | won % |
|---|---|---|
| 1 | 80 | 100 ± 0.0 |
| 2 | 484 | 100 ± 0.0 |
| 3 | 1395 | 100 ± 0.1 |
| 4 | 1757 | 96 ± 0.5 |
| 5 | 1357 | 79 ± 1.1 |
| 6 | 611 | 48 ± 2.0 |
| 7 | 244 | 12 ± 2.1 |
| 8 | 62 | 0 ± 0.0 |
<!-- /lab -->

A lost trick is worth 9.9 points on average, a won one 11.9: the declarer picks which tricks he gives away. "Ten points for every loser" is therefore a
good first estimate, and five losers are the most a plan can carry. The table shows results, not decisions: hands that lose six tricks are also weaker.

### Break-even (`breakeven.json`)

Win chance in per cent from which taking the game beats passing. Exact.

<!-- lab:breakeven -->
| value | pub | tournament, 3 players | tournament, 4 players | own column only |
|---|---|---|---|---|
| 18 | 66.7 | 64.9 | 63.0 | 55.8 |
| 24 | 66.7 | 65.1 | 63.4 | 57.0 |
| 36 | 66.7 | 65.3 | 63.9 | 58.7 |
| 48 | 66.7 | 65.5 | 64.2 | 59.8 |
| 60 | 66.7 | 65.6 | 64.5 | 60.7 |
| 72 | 66.7 | 65.7 | 64.7 | 61.4 |
<!-- /lab -->

### When does a Kontra pay? (`kontra.json`)

16,000 deals with an auction, played to the last card by the players described above and sorted by what one defender held. If the declarer wins
less than two in three, doubling pays; "earns" is what it adds per deal for the defenders as long as nobody plays differently because of it.

<!-- lab:kontra -->
| game | a defender holds | cases | declarer wins % | a Kontra earns |
|---|---|---|---|---|
| suit game | 0 trumps | 164 | 58 ± 3.8 | +4 |
| suit game | 1 trump | 1566 | 73 ± 1.1 | -6 |
| suit game | 2 trumps | 4490 | 84 ± 0.5 | -16 |
| suit game | 3 trumps | 4607 | 85 ± 0.5 | -16 |
| suit game | 4 trumps | 1896 | 61 ± 1.1 | +4 |
| suit game | 5 or more trumps | 245 | 31 ± 2.9 | +32 |
| Grand | 0 jacks | 6240 | 87 ± 0.4 | -48 |
| Grand | 1 jack | 7765 | 91 ± 0.3 | -45 |
| Grand | 2 jacks | 2141 | 67 ± 1.0 | -2 |
| Grand | 2 jacks, no ace | 932 | 76 ± 1.4 | -16 |
| Grand | 2 jacks and an ace | 965 | 65 ± 1.5 | +1 |
| Grand | 2 jacks and two or more aces | 244 | 43 ± 3.2 | +38 |
| Null, closed | no seven or eight | 69 | 75 ± 5.2 | -6 |
| Null, closed | 1 or 2 sevens and eights | 520 | 49 ± 2.2 | +12 |
| Null, closed | 3 or more sevens and eights | 187 | 42 ± 3.6 | +17 |
<!-- /lab -->

In suit games the number of trumps decides. With four of them the declarer is just below the line, with five far below. A single trump is
better news than two or three: then the partner has the others. The kind of trumps matters less: four trumps with at most one, with two, and
with three or more top ones (jacks, ace, ten) leave him 70, 63 and 57 %. Side aces hardly count before the third. Against a Grand two jacks are not enough by themselves, two jacks and two aces are. A closed Null at this level fails so often
that doubling pays unless one has no low card at all.

The auction tells almost as much. Grands played for 18 were won 95.6 ± 0.3 % of the time, for 20 to 24 83.1 ± 0.8, for 27 to 46 76.6 ± 1.1, and for 48 or more 63.8 ± 1.8: there a
Kontra breaks even with any hand. In suit games it makes less difference (82.6 ± 0.7 for 18, 72.9 ± 0.9 for 20 to 24). The numbers are in the file under `byBid`.

Hand games, open Nulls and overbid games are left out. Nobody in these deals played a Grand without a jack, so nothing is known about a
defender with all four. The computer players use a finer version of this table, see docs/ai.md.

### What a bid gives away (`bidding-tells.json`)

<!-- lab:tells -->
| stops at | hands | % of hands | best suit ♦ | ♥ | ♠ | ♣ | would play Grand | would play Null |
|---|---|---|---|---|---|---|---|---|
| passes | 5647 | 47.1 | 24 | 25 | 25 | 26 | - | - |
| 18 | 424 | 3.5 | 84 | 8 | 6 | 3 | 2 | 7 |
| 20 | 496 | 4.1 | 12 | 78 | 4 | 5 | 7 | 4 |
| 22 | 597 | 5.0 | 13 | 13 | 72 | 2 | 13 | 6 |
| 23 | 614 | 5.1 | 28 | 24 | 24 | 24 | 8 | 74 |
| 24 | 587 | 4.9 | 9 | 9 | 10 | 72 | 17 | 1 |
| 27 | 154 | 1.3 | 76 | 8 | 8 | 8 | 7 | 3 |
| 30 | 215 | 1.8 | 14 | 78 | 3 | 4 | 6 | 2 |
| 33 | 225 | 1.9 | 9 | 8 | 76 | 8 | 14 | 2 |
| 36 | 330 | 2.8 | 27 | 7 | 8 | 58 | 16 | 2 |
| 40 | 50 | 0.4 | 8 | 82 | 8 | 2 | 16 | 8 |
| 44 | 51 | 0.4 | 8 | 6 | 86 | 0 | 12 | 6 |
| 46 | 289 | 2.4 | 26 | 27 | 27 | 20 | 22 | 75 |
| 48 | 1470 | 12.2 | 24 | 26 | 23 | 27 | 95 | 0 |
| 72 | 530 | 4.4 | 23 | 24 | 26 | 27 | 100 | 0 |
| 96 | 200 | 1.7 | 28 | 24 | 26 | 23 | 100 | 0 |
| 120 | 74 | 0.6 | 23 | 24 | 22 | 31 | 100 | 0 |
<!-- /lab -->

## Checks, and what went wrong once

- **C and TypeScript agree.** `tests/lab-eval.test.ts` compares `handEval.ts` with 420 hands evaluated in C.
- **The evaluator was wrong about bad discards, and the comparison runs caught it.** The first correction by played games adjusted every
  table entry. It looked best in cross-validation, but all played hands had the *best* discard. On the discard experiments it promised 75 % for
  "two single cards" where 60 % were won. The present version changes only a few terms. Fitted without those deals it predicted 63 and 56 % for the two
  discards, against 65 and 60 % won; they are now part of the fit. The auction table above is the check on games no fit has seen.
- **That earlier version was in use while the maxims and the auction were run.** It chose the declarers' hands and discards and told the defenders what
  to expect. The comparisons are within the same deal, so they are fair, and the tested discards gave away no more than 4 points against
  the best of their kind under the final version. The auction players bid too boldly: they expected 84 % and won 78 %. Compare their seats, not their level.
  The file is kept as `lab/weights-experiments.txt`. `bidding-tells.json` uses the final version.

## What to keep in mind

- **Levels are softer than differences.** Absolute win rates depend on how well the simulated players declare and defend. How much more thinking on either
  side would shift them has not been measured; `exp strength` is written for that.
- The simulated defenders do not signal and draw no conclusions from their partner's choice of cards. Conventions whose whole point is to
  tell partner something cannot show up here.
- In the hand tables the declarer never changes the suit after seeing the skat and never plays a hand game. The auction simulation chooses
  freely, but also without hand games.
- Schneider is not counted. The tables ask only "61 or not".
- The played maxim tests are small (300 deals each, 1,600 for long against short). They can show effects of about six points or more.

## Reproduce

```text
lab/run.sh            # everything, roughly ten minutes of CPU time
lab/run.sh build      # compile and run the self-tests
lab/run.sh tables     # JSON files and the tables in this document from finished runs in lab/out
```

Needs gcc, python3 with numpy and scipy, and node. Raw results go to `lab/out` (not in the repository); interrupted runs continue where they
stopped. Seeds are fixed. The published results come from these steps run one by one; the script has not yet been run from start to end in one go. Expect
the same results within the standard errors, not digit for digit: the tie-break of the players was still being tuned while the first of
these runs (Grand, Null, a part of the suit hands) were made.

| File | What it is |
|---|---|
| `skat.h`, `common.h` | cards as bits, random numbers, threads |
| `solver.c`, `test_solver.c` | open-card solver and its test |
| `eval.h`, `eval.c`, `evaldump.c` | the evaluator in C; `evaldump` writes the fixture that keeps `handEval.ts` in step |
| `play.c`, `test_play.c`, `bench_play.c` | sampling players; `test_play --show 3` prints games |
| `gen.c` | random declarer hands with their result, for fitting |
| `exp.c`, `sim.c` | the experiments; whole deals with an auction |
| `hand.c`, `pick.c`, `handgame.c`, `equal-suits.c`, `lesson-hands.sh` | the example hands of lesson 3: every discard, every suit, picking up against a hand game |
| `hand-score.c`, `last-jack.c`, `lesson-grand.sh` | the example hands of lesson 6: one hand as suit game, Grand and Null with its average score, Nulls with one hole, keeping the last jack of a Grand |
| `lesson-kontra.sh` | the hands of lesson 8 on which somebody may say Kontra or Re: `sim kontra --ten` deals one hand of a defender again and again, `hand` with `TRUMPS=4` puts the trumps on one side |
| `ramsch-lesson.ts`, `ramsch-hands.ts` | the numbers of lesson 8: how a Ramsch goes, what each maxim is worth, two hands, the price of passing, when a jack may go on a cheap trick. They run the players of `src/ai/ramschPlay.ts` with Node, without the C programs |
| `defense.c`, `defense.py` | lesson 5: first cards of a defender by seat, and twenty-two questions about later ones |
| `lost-tricks.c`, `lost_tricks.py` | games on normal hands, counted by the number of tricks the declarer lost |
| `bootstrap.py`, `fit.py`, `refine.py`, `export_ts.py` | starting weights, fit on open cards, correction by played games, `weights.ts` |
| `fit_defense.py`, `scripts/lab-kontra.ts` | the deals of `sim kontra` as weights for the computer players (`defenseWeights.ts`) and as tables (`kontra.json`) |
| `tables.py`, `sayings.py`, `worth.py`, `report.py` | JSON files and the tables in this document |
| `weights.txt` | the final weights; `weights-open.txt` before the correction, `weights-experiments.txt` as used in the comparison runs |
