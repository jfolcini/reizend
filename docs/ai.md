# The computer players

Three strengths behind one interface (`src/ai/types.ts`), created with `createAi()`:

| | bids and discards | plays cards by | thinks per card |
|---|---|---|---|
| **beginner** (`simple.ts`) | club hand count | rules of thumb, no search | nothing noticeable |
| **club** | the evaluator, in a changing mood (±12 %) | up to 10 sampled layouts, and in 15 % of the cases a second-best card | a few hundredths of a second |
| **master** | the evaluator, best options checked with the solver | up to 90 sampled layouts | up to 0.9 s |

At a table with the rules of the pub (docs/knowledge.md) they also say Kontra and Re and play a Ramsch:

| | says Kontra | says Re | plays a Ramsch by | hands on in a Schieberamsch |
|---|---|---|---|---|
| **beginner** | on four high cards: jacks, trump ace and ten, other aces | on a hand that looks certain | rules of thumb | the two highest cards |
| **club** | if own cards and auction leave the declarer less than 50 % | above 75 %, 10 layouts counted | 12 layouts, and in 15 % of the cases a card that is a little worse | the best of all pairs in 12 layouts |
| **master** | the same | the same with 80 layouts | up to 1,500 layouts | the best of all pairs in up to 1,500 layouts |

## What a player may know

Only the `View` of their own seat: own cards, the auction, the cards played, the skat if they put it away, open cards in an open
game. Who is out of which suit comes from `knowledge(view)`, the same function that feeds the tracker and the coach. The one method that
sees all cards is `openValues(state)`, for the review after the deal.

## How it works

### 1. Open-card solver (`solver.ts`)

Finds the exact result if everybody saw everything. It answers "can the declarer still get X points?", from the first card or from the
middle of a trick, for suit games, Grand and Null. The file header lists what makes it fast; the biggest single gain (3.4 times fewer
positions) is that positions are remembered by *shape*: who holds the first, second, third … card of each suit. Two positions of one shape
allow the same play, and their values differ by no more than the points of their cards.

`order.ts` says which card to try first. It is fitted on 200,000 decisions from real searches (a logistic model: which of these cards settles the question?). The fitting script is not in the repository. A bad table would make
the solver slower, never wrong.

**Checked** against a separate brute-force player that shares no code with it: values, bounds and every single legal card, in 7,600
random endings of one to six cards during development and about 3,100 in `tests/ai-solver.test.ts`. No difference.

### 2. Where are the cards? (`layouts.ts`)

Deals the unseen cards at random so that known voids and hand sizes fit (if there are few possibilities, it lists all of them), then weighs each layout
by how well it explains what has happened:

- the declarer holds a hand worth declaring, and worth what was bid;
- the two cards in the skat are ones the evaluator would put away; a trump there is next to impossible;
- somebody who passed does not have a hand to bid on, somebody who bid has one;
- people do not give points to the other side when they had a cheaper card, and do not let a fat trick go when they could have taken it as the last player.

The sizes of these factors were fitted by maximum likelihood: which weights make the cards people *really* held most likely among all
layouts? 1,607 positions from 228 deals of self-play, a quarter of the deals held back. The fit was then rounded and softened, because people err more than our players. Held-out
gain over blind dealing: 2.06 nats per position, against 1.65 for the first weights set by hand.

### 3. Which card? (`play.ts`, `conventions.ts`)

Every layout is solved for every legal card. Cards are ranked by the share of layouts in which they reach the goal, then by Schneider and points, then by
habit. The goal is normally 61, but 90 after an announced Schneider or a bid that only Schneider can still cover, and every trick for Schwarz. In Null it is "no trick".

*Habit* is a small bonus in points of win chance for the card the table expects: short to the friend and long to the foe, no trump into the declarer, fulls on
the partner's trick, an ace against a Grand, the singleton against a Null. It counts more when few layouts were solved. With numbers this close the
normal card is the better teacher.

What we learned about habits by playing the same contracts with and without them (standard errors after ±):

- For **defenders** they cost nothing: 0.3 ± 0.8 card points, 137 contracts.
- For the **declarer** our first, stronger set cost 1.6 ± 0.5 points per game. The present, weaker set shows no loss (+0.8 ± 0.8, 79 contracts).
- Asking for three goals at once (52, 61, 70 points) instead of one brought nothing measurable (0.4 ± 0.6) and was dropped.

### 4. Bidding, skat, discard (`bidding.ts`)

Everything rests on the lab's evaluator (docs/lab.md): the chance to win a game with ten given cards.

- **Bid**: for each of the 231 possible skats the best game and discard. The limit is the highest number at which the average score is still above zero. An overbid
  hand is charged with what it would cost, so "without" bids that collapse when a jack turns up are priced in. Each opponent who has bid costs a quarter of a point in log-odds.
- **Skat**: the same average against playing without looking. A hand game must keep at least half of the extra step in value it earns.
- **Discard and game**: all 66 pairs times seven kinds of game; the best six are checked against 30 sampled layouts with the solver.

Scores are pub scores (a lost game counts double), so a game pays from 2 in 3 upwards. Two corrections keep the chances honest:

- **The best of fifty discards looks better than it is**, because it owes part of its place to a lucky error of the evaluator. Said 50 %, won 40; said 65 %, won 54; from 85 % on it was right
  (4,200 played Grands, 3,570 suit games, both the same). The player corrects for it. For a discard somebody else has made, the evaluator holds as it is.
- **Open cards make the declarer look worse than he is** (81 against 90 % in Grand), so the solver's check is moved to the level of played games before it counts.

### 5. Worker (`worker.ts`, `client.ts`)

In the browser the player runs in a worker started from a blob. If that cannot start, does not answer within eight seconds or dies, the same code continues in the page in slices of 14 ms, beginning with the requests
still open. A player's move goes before waiting hints and cuts a running hint short. `hurry()` does the same on request.

### 6. Kontra and Re (`defense.ts`, `kontra.ts`)

**A defender** looks at the own ten cards (number of trumps, top trumps, aces, tens, empty suits; against a Grand also a sure jack trick with two aces behind it) and
at the auction: what the partner has said, and what the game is played for. The weights are fitted on 14,987 simulated games (`lab/fit_defense.py`, docs/lab.md). The
auction says little in suit games and a lot in Grands (gain per game, cross-validated: 9 ± 2 and 63 ± 5 thousandths of a nat): played for 18 they were won 96 times out of 100, for 48 and more 64 times.
Counting imagined deals with open cards on top of the hand added nothing (log loss in suit games 0.446 from the hand, 0.464 from counting, 0.448 from both; 1,338 games
between our players), so the answer comes at once, with `samples: 0`.

The number is in the terms of the lab. On average our own players agree with it (1,289 games: said 85 %, won 85 %). At club level their slips level things out: where it says
46 % the declarer won 59 ± 5, where it says 97 % he won 93 ± 1.

A single hand can still be off by some points. With ♠J ♥J ♠A ♠K ♠8 ♦A ♦10 ♣9 ♣8 ♥7 against a Grand at 48 it says 46 %; dealt again and again around exactly these cards the lab gives 36 ± 2.

**The declarer** does better with both: the evaluator's opinion of the hand and the share of plausible layouts that win with open cards. Then a Kontra takes 1.4 off
the log-odds in a suit game, 1.0 in a Grand and 0.3 in a Null, where nearly everybody should say it. That is what it is worth in the games of the lab if defenders say it as ours do.

**Where the lines are.** A doubled game breaks even at two in three. In the lab a Kontra below 50 % comes up in 7 % of suit games and 5 % of Grands and earns 22 ± 2.2 and 31 ± 4.4 points. Between 50 and
55 % it would still earn 10 and 19, between 55 and 60 % 2 and 10, all before the declarer has answered or used what he has learned, which costs another five to fifteen. Hence 50 %. Re from 75 %: in 336 games
in which a Kontra came into question the declarer said it 76 times and won 89 ± 4 %. Where he saw 65 to 75 % and kept silent, he won 64 ± 8 %.

**Everybody listens** (`doubling` in `layouts.ts`). Whoever has said Kontra holds the cards for it, whoever could have said it and has played on does not. The line is soft,
because people are not of one mind: at 40 % seven in ten speak, at 60 % still one in five.

Two numbers are assumptions. A Grand against four jacks never came up in the simulation; its weight says "clearly double". Hand games were not simulated either and are
judged like the others. At our table that fits for Grands (79 games: said 94 %, won 94 ± 3 %); for suit games from the hand there are only nine cases.

### 7. Ramsch (`ramschPlay.ts`, `ramschPolicy.ts`, `ramschTable.ts`)

Three players, each for themselves, so the solver is no help. The player deals the hidden cards in many ways, tries every card in each of them, and lets a **fast player** finish the
deal for all three. That one looks at its own hand, at what is still out and at the points, never at the other hands. Its taste is a sum of table entries, fitted on 56,000 choices of
the sampling player in two rounds; they made the whole player better by 4.0 ± 1.3 and 3.0 ± 1.2 points per deal.

- **What counts** is the own score minus the average of the two others, because that is how a pub evening is settled. Compared with playing for the own score alone this made
  no measurable difference in that measure (+1.4 ± 1.1 points per deal) and helped even on the own sheet (+3.4 ± 1.5, 300 deals).
- **Reading the play.** Each layout is weighed by how likely the fast player would have made the choices seen so far. That did not make the player measurably stronger (+0.8 ± 1.3),
  but much more honest: it used to say 75 % where 66 % came true. A shift in log-odds removes the rest.
- **The last three cards** are searched to the end in every possible layout. 100 % and 0 % are only said if no play can change it, and a certain card goes first unless another is worth three points more.

What was tried and dropped: last tricks in which everybody sees everything and plays for themselves (3.5 ± 1.8 points worse), simulated players who see all hands (30 layouts with them lost
3.7 ± 1.7 points against 100 without), a search tree instead of equal numbers per card (−0.7 ± 2.2 at equal effort).

### 8. The push (`ramschPush.ts`)

Every pair without a jack is tried in the same imagined deals. The players behind exchange cards by a table: what a suit is worth that is left like this, and what a card does to the next player. An empty suit is worth
most by far, 24 points where no other holding gets more than 14. Measured by playing out, a random pair loses 44 points against the best one, the table alone 9. "Look or not" compares both ways in the same deals, with
the doubling. Forehand hands the skat on unseen in about one deal out of four.

## Measured

All on the development machine (a shared cloud server, two cores at 2.3 GHz, other jobs running). ± is one standard error.

### Speed

| solver, first card, 100 deals each | mean | median | 95 % |
|---|---|---|---|
| suit game, exact value | 16.7 ms | 10.9 ms | 55 ms |
| suit game, "61 or not?" | 2.0 ms | 0.8 ms | 10 ms |
| suit game, "61 or not?" for every card | 5.7 ms | 1.2 ms | 27 ms |
| Grand, exact value | 9.7 ms | 5.4 ms | 38 ms |
| Grand, "61 or not?" | 1.0 ms | 0.2 ms | 5 ms |
| Null | 0.1 ms | 0.02 ms | 1 ms |

| decision | club, mean / slowest | master, mean / slowest | master on a device five times slower (simulated) |
|---|---|---|---|
| one bid | 4 / 6 ms | 3 / 7 ms | 16 / 39 ms |
| game and discard | 0.3 / 0.6 ms | 190 / 430 ms | 0.58 / 0.78 s |
| a card in tricks 1 to 3 | 17 / 140 ms | 110 / 940 ms | 0.32 / 0.95 s |
| a card later | 1 / 11 ms | 4 / 95 ms | 0.02 / 0.48 s |

### Results in self-play

300 deals, three masters with 30 layouts per card: 9.7 % passed in, declarers won **81.9 ± 2.3 %** of 271 games.

| game | share | won | expected before the first card |
|---|---|---|---|
| suit games | 50 % | 76 ± 4 % | 76 % |
| Grand | 43 % | 89 ± 3 % | 90 % |
| Null | 7 % | 80 ± 9 % | 66 % |

(Expected: without hand games.) Expected and actual results agree in every band: said 60 to 70 %, won 71 ± 13; 70 to 80 %: 72 ± 9; 80 to 90 %: 82 ± 5; over 90 %: 97 ± 2. By seat: forehand
79 ± 4 %, middlehand 81 ± 4 %, rearhand 86 ± 4 %, too close together to say that one is better.

### Strength

Duplicate matches: every deal is played six times, so that each strength holds each hand once alone against two of the other. Score per deal of one seat, tournament sheet:

| match | difference | deals |
|---|---|---|
| club against beginner | +17.3 ± 2.6 | 130, at most 20 layouts per card |
| master against club | +4.2 ± 2.4 | 60, full 90 layouts |
| the same with the master held to 20 layouts | -1.1 ± 2.5 | 90, before the correction of the Grands |

So searching at all is a big step. Searching nine times as many layouts, checking the discard with the solver and never slipping is a small one: the master is probably better than the club player, but 60 deals do not
prove it. With 20 layouts there is no visible difference.

### In a Ramsch

Deals on which three club players pass, about one in eleven. Points per deal and seat against the average of the two others:

| match | plain | Schieberamsch |
|---|---|---|
| club against beginner | +13.4 ± 1.9 (150 deals) | +40.5 ± 3.7 (100 deals) |
| master against club | +7.8 ± 1.8 (120 deals) | not measured |

More layouts keep helping for a while: 600 against 60 brought 7.6 ± 1.7 points (200 deals). Judged card by card, 12 layouts give away 1.9 points
each time, 60 layouts 0.8, 600 0.1 and 1,500 0.05 (400 positions).

| decision (CPU time, 16 deals) | club, mean / slowest | master, mean / slowest |
|---|---|---|
| a card in tricks 1 to 3 | 2 / 46 ms | 40 / 115 ms |
| a card later | 1 / 8 ms | 20 / 110 ms |
| look or hand on | 0.4 / 3 ms | 23 / 44 ms |
| two cards to hand on | 4 / 8 ms | 130 / 150 ms |

### Does Kontra pay?

188 games in which a club player would say it, each played twice by the same three: once in silence, once with everybody knowing.

- The declarer won 46 % in silence and 50 % after the word (+4.3 ± 2.9).
- A Kontra earned the defenders 17.7 ± 3.7 points if nobody drew any conclusions, 9.5 ± 5.7 if everybody did, and 2.2 ± 6.7 once the declarer had said Re in 18 % of the games.

So among our own club players a Kontra pays as long as nobody makes use of it. What is left after the declarer's answer is too little to measure with so few games. (They were played
with an earlier judgment that did not listen to the auction; the present one has sorted them.)

A defender answers within a millisecond. Before a Re the club player takes 40 ms on average (slowest 140) and the master at most 350.

## Why so many Grands?

Club players declare a Grand in perhaps a quarter to a third of their games. Our players do it in 43 %. Part of that was a mistake, and it is corrected: hands without an ace were overrated. With three jacks, two tens and
no ace the player expected to win 73 % of its Grands and bid up to 48; the lab's players won 57 ± 1.4 % with that hand (1,200 games). Now it says 58 %, stops at 24, and turns to a Grand only when the skat helps, in about one
deal out of five. The evaluator had never seen such weak hands; it has now been fitted on 6,000 more played Grands (docs/lab.md).

The rest is a real edge, as far as we can measure it. The share hardly moved after the correction, because weak suit games were dropped as well.

- Grands are won as often as expected: 89 ± 3 % against 90 %.
- The same twelve cards played as Grand and as the best suit game: Grand scored 28 ± 9 points more per deal in pub scoring, 25 ± 16 more in tournament scoring (48 deals, before the correction).
- Tournament scoring, which rewards safe games, changes the share only from 47 to 42 % (400 deals, estimates only).
- There is a hand with five or more points by the rule of five, which the course itself teaches, in about every second deal (0.53 per deal, 400 deals). Three in four of our Grands come from such
  hands, nearly all the others from hands with four points that found something in the skat.

The caveat is "against these defenders": ours do not signal to each other, and good human partners do, above all against a Grand. Expect the edge to be smaller at a real table.

## What it cannot do

- **It believes it will always see the cards.** Each layout is solved with open cards. So the player thinks it will guess every finesse right later, never plays a card just to find something out, never
  bluffs, and does not value hiding its own strength.
- **As a forecast, `win` is too kind to the defenders**, because with open cards they find every killing lead. Early in a suit game a defender's count of 50 % for the declarer meant that he won 76 % of the
  time, in a Grand 90 %. `chance` corrects this with one measured shift per case (log-odds at the first trick, fading out towards the last): defenders +1.3 in suit games and +2.8 in Grand, declarers 0 and +1.4.
  Cross-validated over 224 deals it improves the forecast in the three corrected cases (gain per deal 0.065 ± 0.024, 0.141 ± 0.025, 0.030 ± 0.011 nats). Show `chance`; compare cards with `win`.
- **It sends no signals and reads none**, except for the few inferences listed above. Conventions such as the counter-suit discard in Grand mean nothing to it.
- **Defenders still misplace some cards.** Compared with the real hands in recorded deals, they underrate how often the declarer is void when a suit is led for the first time in a Grand (they say 63 %, true is 81 %, but only 43
  cases), and overrate how often he can overtrump a defender's trump on a side suit (37 % against 19 %, 98 cases). The fitted weights halved the first error and hardly touched the second.
- **Its idea of a sensible opponent is itself.** The weights come from self-play. Against somebody who bids or discards very differently its picture of the hidden cards is worse than it thinks.
- **In a Ramsch it plans nothing.** It takes the card with the best average, so a march comes out of good cards and not out of a decision, except in the last three tricks. It takes the
  others for people of average taste, and it does not know that they may gang up on whoever is about to march.
- **Rare announcements are missing.** It understands announced Schneider and Schwarz and open suit games as a goal, but never announces them itself.

## Reproducing the numbers

```text
node scripts/bench-solver.ts 100               speed of the solver
node scripts/bench-ai.ts time 14               time per decision (add 5 for "five times slower")
node scripts/bench-ai.ts self 300 master 30    self-play: win rates, calibration
node scripts/bench-ai.ts duel club beginner 130 20   duplicate match, at most 20 layouts per card
node scripts/bench-ai.ts ramsch master club 120 push   the same in deals that nobody wants to play (plain or push)
node scripts/bench-ai.ts kontra 200 club       what Kontra and Re bring, each game played with and without
lab/run.sh tables                              the deals behind the weights of a defender (docs/lab.md)
```

The habit, Grand, inference and Ramsch experiments and the fit of `ramschTaste.ts` were run with throw-away scripts on the same code; their sample sizes are
given above.
