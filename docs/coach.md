# The coach

The simulation knows which card is best. The coach says why, in the words a club player would use. It looks at a
`View` (what one seat may know) and at the advice of the computer player, never at the hidden cards.

## What it gives

| call | returns |
| --- | --- |
| `situation(view, names?)` | three to six short facts: trumps out, points, fulls out, who is out of what, who plays next |
| `bidPlan(view, advice, next)` | what a bid of `next` rests on: the game, how far it carries, a dearer game, and whether the hand is thin |
| `explainBid(view, advice, names?)` | headline, hand count, value and chant, the "without" trap, the two-out-of-three line |
| `explainSkat(view, advice)` | pick up or hand game |
| `explainDeclare(view, advice, names?)` | the game, the two cards to put away, and why |
| `explainPlay(view, advice, names?)` | headline, up to four reasons, two to five thoughts in the first person |
| `reviewDeclare(view, chosen, advice)` | verdict on game and discard |
| `reviewPlay(view, card, advice, names?)` | verdict, what was better and why, `wasteful`, and in `broke` the rules it went against |
| `summarize(reviews, opened?)` | `counts` and a headline ("6 good, 3 wasteful, 1 mistake."), at most two habits to work on, each with the `level` that teaches it |

`names` is `['you', 'Renate', 'Jupp']`, by seat. The two opponents of a declarer are then called by name instead of "the
player on your left". A defender reads name and role in the facts, "Renate (the declarer) plays next", and only the role in
the advice, because the rules are about roles. A seat called "you" and an empty name fall back to left and right.

## How a note is made

1. `read.ts` turns the view into a `Pos`: suits, trumps out, who plays after me, points needed, and what is *certain*
   (`mustHold`, `canTake`, `after(card).sure`, `after(card).lost`).
2. Every rule is a `Maxim` with a function `look(pos)`. It answers `null` or a `Hit`: the cards it favors (`pro`), the cards it
   warns against (`con`), a weight, and the sentences `why`, `but`, `head`, `think`.
3. `consult(pos)` in `play.ts` asks all of them and sorts by weight. Two cards that do the same job are treated as one.
4. `play.ts` compares that with the simulation. A rule is only given as a reason if it favors the recommended card.

| file | content |
| --- | --- |
| `points.ts` `both.ts` `defense.ts` `declarer.ts` `null.ts` | the rules |
| `judge.ts` | what a card is worth to me later, which full is in danger, what my partner can probably beat |
| `layouts.ts` | near the end: the one hidden card on which the choice depends ("If your partner has ♣10 ...") |
| `outlook.ts` `odds.ts` | what becomes of this trick, exact odds |
| `bids.ts` `situation.ts` `summary.ts` `words.ts` | bidding and discards, facts, habits, wording |

Wording varies with the position, not at random: the same position always gets the same text.

`PlayOption.win` compares two cards; it counts layouts played with open cards. `PlayOption.chance`, if it is there, is the corrected
forecast for the table. Every sentence that says how likely the deal is to be won quotes `chance`; verdicts and "That costs about
9 wins in 100" keep to `win`.

## In the auction

The computer player bids on what the hand is worth on average over all 231 skats. That goes further than the cards in hand, and a
learner who copies it learns to bid 30 on a hand worth 20. So the note rests on a plan (`bidPlan`):

- `best` is the safest game that carries the number in question. A dearer one takes its place only if it wins 90% of the time or more and
  hardly less often. A Grand that misses its own count of five is chosen only if nothing else carries the number.
- `covers` is what `best` is worth with the ten cards. "Say 18, up to 20" never goes beyond it. Above that the note says what the bid
  would rest on: a dearer game ("A Grand would be worth 72, but it wins less often, about 82%.") or two cards nobody has seen.
- `thin`: no single game pays by itself, only the choice after the skat. Such a hand gets no limit but "Say 18, but do not fight for
  it", and above 18 "only if you dare". It is about one hand in five of those worth a bid. The bid brings 3 to 7 points on average, a
  sound one about 28, so passing is no mistake.

The count and the limit therefore always speak about the same game, and a note that calls its count too small names no limit.

## Verdicts

`lost` is the win chance given away compared with the best card. What chance alone can explain is taken off first,
`min(0.06, 0.3 / sqrt(samples))`.

| what is left | verdict |
| --- | --- |
| up to 1.5 wins in 100 | good |
| up to 7 | slip |
| up to 20 | mistake |
| more | blunder |

- A card that does the same job as the best one is always "best". Equal cards are never criticized.
- Points given away for nothing: if the game does not hang on it but seven points or more were lost, or two and a half against a warning
  with weight 0.5 or more, the verdict is "slip" and the review carries `wasteful: true`, with the points in `lostPoints`. Never when
  nothing is at stake any more, and not for a full that would have been caught later anyway.
- "Best" and "good" carry no criticism, and every other verdict names the better card first: the table shows three lines and cuts the rest.
- Without a simulation (`samples` 0) nothing is called a blunder and no numbers are quoted.
- If the card follows a rule and still loses clearly, that comes last: "Better was ♥8. ... Usually ♥10 would be right: ..."

## When no rule fits

The coach says so. In this order: nothing at stake, no difference, the usual card and why another one is better or as good here
(`exception`), only a few cards are wrong (`avoid`), more tricks (`better-odds`), more points (`cheaper`), and last
"No rule of thumb covers this" with the numbers.

## Where the chances in the texts come from

- "Both have to follow in 91% of the cases" is counted exactly (declarer only, nothing known about the hands but their size).
- "About one time in three" is a rough count over random layouts, corrected because nobody plays at random. `foeTakes` and
  `partnerTakes` say how. Said and true, over all recorded deals:

| rule | said | true | cases |
| --- | --- | --- | --- |
| `cheap-on-likely-lost` | 7% | 7% | 337 |
| `not-yet-safe` | 92% | 88% | 197 |
| `partner-will-take-it` | 85% | 74% | 137 |
| `trump-high-enough` | 22% | 22% | 105 |
| `lift-over` | 30% | 29% | 51 |
| `take-in-the-suit` | 4% | 6% | 49 |
| `likely-smear` | 20% | 7% | 30 |

  The corrections were fitted on the same deals, so expect a little less on others.

- A defender's ace in a fresh suit gets no number. Declarers empty the suits in which they miss the ace, and every count that was tried
  was far too hopeful.
- "It all depends on ♣10. If your partner has it, ..." was true for the real cards in 21 of 30 cases, hence the word "usually".
  "If not, nothing helps" was true in 39 of 40. The weaker "The choice matters above all if ..." promises less for that reason: when the
  condition held, the better card made the difference in 19 of 50 cases. If there are layouts in which the *other* card is the better one,
  more than a fifth as many as the good ones, the coach says nothing about hidden cards: that is a choice between two hopes.

## How good are the rules?

Two sets of recorded deals. The first number in each cell is from 100 deals in which the project's strong player advised, the second
from all 630 deals, most of them played by a copy of the lab's solver with 120 layouts per decision (400 mixed deals, 70 Grands,
60 Nulls). "Explained" is the share of positions where the choice matters and a rule names the best card or one that is as good.
The other columns look at the strongest rule alone: how often the best of its cards is the best or within 1.5 wins in 100, how often it
is worse by 5 or more, and what it costs compared with any legal card, in wins per 100.

| who | choices | explained | best or as good | clearly worse | cost of the rule / of any card |
| --- | --- | --- | --- | --- | --- |
| declarer leads | 281 / 1759 | 80% / 83% | 82% / 83% | 11% / 10% | 2.0 / 11.0 ; 1.7 / 8.5 |
| declarer plays second | 81 / 543 | 88% / 84% | 93% / 93% | 4% / 4% | 0.9 / 11.5 ; 1.0 / 12.0 |
| declarer plays last | 91 / 626 | 96% / 92% | 98% / 93% | 2% / 4% | 1.2 / 8.9 ; 0.9 / 10.7 |
| defender leads | 220 / 1510 | 70% / 64% | 70% / 61% | 17% / 20% | 2.3 / 6.2 ; 3.2 / 6.0 |
| defender plays second | 302 / 1812 | 79% / 77% | 87% / 87% | 9% / 7% | 1.4 / 4.7 ; 1.1 / 3.9 |
| defender plays last | 297 / 1808 | 90% / 89% | 96% / 95% | 2% / 3% | 0.3 / 5.0 ; 0.3 / 4.1 |
| declarer, Null | 24 / 303 | 100% / 98% | 100% / 98% | 0% / 2% | 0.0 / 25.0 ; 0.5 / 16.1 |
| defender, Null | 40 / 614 | 61% / 69% | 90% / 85% | 3% / 7% | 0.4 / 5.3 ; 1.8 / 4.4 |
| **everybody** | 1272 / 8058 | 82% / 80% | 87% / 85% | 8% / 8% | 1.4 / 7.2 ; 1.4 / 6.5 |

Rules with a weight of 0.7 or more: within 1.5 wins in 97% of 418 cases, worse by 5 or more in 2% (strong player).

**The weak spot is the defender's lead.** Over all deals the strongest rule still names a clearly worse card one time in five, and it
saves only two to three wins in 100 compared with an average card (four with the strong player). Part of that is the subject: at the
first lead nobody knows much, and the simulation judges every layout with open cards.

Some rules are taught at every table and find no support in these deals. They stay, because the learner will hear them. The warnings
have a weight below 0.5 and speak only if nothing better does; the leads stay in the middle, because nothing better is known for
those hands:

- warnings: a nine without a plan, a queen into the declarer, a suit the declarer is out of, "B on A, so not C", keeping ♣J
  for the end (leading it cost half as much as the average card, so the coach says it only if ♣J is the only jack);
- leads: strongest suit against a Grand without an ace, partner's suit back in Null: no better than an average card, or hardly;
- short to the friend and long to the foe help a little (3.8 against 6.5 and 4.1 against 5.6). The reverse, "never long to the friend",
  does not hold, so there is no such warning.

The other way round, the deals taught the coach three things: do not lead low from a suit whose ace you hold (`under-the-ace`), beat a
jack with a jack but do not spend one on a small trump (`second-hand-high`, `keep-jack`), and what a card costs on a lost trick (a trump
jack as much as eleven points, the guard of a ten eight, see `keepValue`). The exception to the first one is a fresh suit of five or more
in a suit game: there the low card did as well as the ace, or better (only 17 cases).

## The rules

`level` is the lesson that teaches the rule. The last column is measured over all recorded deals, in wins lost per 100: cards the rule
favors / cards it warns against / any legal card, and in brackets the number of positions. Low is good on the left, high in the middle.

### Points (`points.ts`)

| id | rule | level | saying | favored / warned against / any card (cases) |
| --- | --- | --- | --- | --- |
| `this-trick-decides` | Count. If this trick takes you over the line, take it. | kreuz | `gewonnen-verloren` | 0.0 / 17.4 / 9.9 (195) |
| `must-stop-them` | If letting the trick go loses the game, do not let it go. | kreuz |  | 1.2 / 12.8 / 6.4 (176) |
| `out-of-schneider` | When the game is lost, 31 points still save you a step. | kreuz | `schneider-leute` | 0.0 / - / 0.0 (20) |
| `keep-them-schneider` | When the game is won, keep the other side below 31 if it costs nothing. | kreuz |  | 0.0 / 0.0 / 0.0 (13) |

### Either side (`both.ts`)

| id | rule | level | saying | favored / warned against / any card (cases) |
| --- | --- | --- | --- | --- |
| `cash-winners` | When nobody can trump any more, cash the highest cards that are left. | kreuz |  | 0.4 / - / 6.0 (645) |
| `force-out-the-ace` | With king and ten, lead the king: it drives out the ace and makes the ten the highest. | ouvert |  | 4.2 / - / 6.9 (256) |
| `cheap-on-lost` | On a trick you cannot win, play the card that costs least. | karo |  | 0.2 / 4.9 / 2.7 (1475) |
| `enough-to-win` | If nobody can beat you any more, win with a card you do not need later. | kreuz |  | 1.9 / 12.1 / 10.3 (197) |
| `lowest-of-equals` | If the trick may still be trumped, play the lowest of your equal cards. | kreuz |  | 3.1 / 3.9 / 6.9 (62) |
| `bring-the-full-home` | Win with the full that would otherwise be caught. | kreuz |  | 1.0 / - / 9.3 (367) |
| `guard-the-ten` | Do not strip a ten of its small card while the ace is out. | kontra |  | - / 9.2 / 6.8 (248) |
| `clear-short-suit` | When you cannot follow, throw away the last card of a suit. | kontra |  | 2.8 / - / 6.4 (407) |
| `under-the-ace` | Do not lead low from a suit whose highest card is yours. | kreuz |  | - / 19.8 / 10.3 (956) |

### Defenders (`defense.ts`)

| id | rule | level | saying | favored / warned against / any card (cases) |
| --- | --- | --- | --- | --- |
| `grand-aces` | Against a Grand, lead your aces. | grand | `grand-aesse` | 5.7 / - / 7.8 (182) |
| `grand-strong-suit` | Against a Grand without an ace, lead your strongest suit to find your partner’s ace. | grand |  | 5.8 / - / 5.5 (70) |
| `short-to-friend` | When your partner plays next, lead your short suit. | kontra | `freunde-kurz` | 3.8 / - / 6.5 (100) |
| `long-to-foe` | When the declarer plays next, lead your long suit. | kontra | `freunde-kurz` | 4.1 / - / 5.6 (179) |
| `partner-can-trump` | Lead the suit your partner is out of, so that they can trump it. | ouvert |  | 3.6 / - / 9.4 (44) |
| `force-the-jacks` | Against a Grand, lead the suit the declarer is out of: every ruff costs a jack. | grand |  | 4.1 / - / 6.2 (75) |
| `low-from-length` | Against a Grand without an ace, a small card from your long suit asks your partner for theirs. | grand |  | 4.3 / - / 5.8 (93) |
| `partners-suit` | Without a better idea, bring your partner’s suit back. | kontra |  | 5.2 / - / 6.5 (97) |
| `pull-declarers-trumps` | If you hold the highest trumps at the end, pull the declarer’s and cash your fulls. | ouvert |  | 2.9 / - / 11.3 (8) |
| `boss-trump` | A trump that nobody can beat is worth leading: your partner smears on it. | ouvert |  | 1.6 / - / 4.8 (85) |
| `sharp-ten` | If only two fulls in one trick can still win, lead the ten and hope for your partner’s ace. | kontra |  | 9.2 / - / 2.7 (1) |
| `force-ruffs` | Make the declarer trump with your long suit while they play in the middle. | kontra |  | 8.7 / - / 12.5 (14) |
| `ace-early` | Cash the highest card of a side suit before the declarer gets rid of the suit. | kontra |  | 4.3 / 8.5 / 6.3 (292) |
| `make-them-pay` | Without ace or ten, lead the king or queen of a suit: beating it costs a full or a trump. | ouvert |  | 4.6 / - / 5.7 (252) |
| `quiet-lead` | If nothing calls for a certain suit, lead one in which you have no points to lose. | kontra |  | 4.7 / - / 6.3 (381) |
| `dead-suit` | Leave a suit once its ace and ten are gone and the declarer is out of it. | kontra | `ass-und-zehn` | 8.0 / 6.4 / 7.1 (7) |
| `abc` | If the declarer throws suit B on suit A, do not open suit C. | kontra |  | 5.2 / 6.5 / 7.1 (61) |
| `feed-a-void` | Do not lead a suit the declarer is out of while they play last. | kontra |  | - / 6.0 / 5.3 (108) |
| `no-trump-lead` | As a defender, do not lead trumps without a reason. | kontra |  | - / 9.6 / 6.6 (578) |
| `ten-small` | Do not lead from a ten whose ace is still out. | kontra |  | - / 10.3 / 6.4 (365) |
| `no-queen-in-the-middle` | Do not lead a queen when the declarer plays next. | kontra |  | - / 4.6 / 5.9 (186) |
| `idle-nine` | Do not open a suit with a nine because you cannot think of anything else. | kontra | `neun-aufmachen` | - / 4.5 / 5.8 (236) |
| `smear` | Put a full on every trick your partner is sure to win. | kontra | `gut-schmiert` | 1.4 / 7.0 / 4.9 (370) |
| `likely-smear` | Put points on your partner’s card if the declarer can hardly beat it. | kontra | `gut-schmiert` | 4.6 / - / 7.1 (30) |
| `not-yet-safe` | Do not put a full on a trick the declarer can still take. | kontra |  | 1.8 / 6.5 / 2.8 (197) |
| `partner-will-take-it` | If your partner can probably beat the declarer’s card, give points before they do. | ouvert | `gut-schmiert` | 1.9 / - / 3.7 (137) |
| `cheap-on-likely-lost` | If your partner can hardly beat the declarer’s card, give as little as possible. | kontra |  | 3.0 / 6.7 / 4.1 (337) |
| `take-it` | Last to play and able to win: take the trick if there is something in it. | karo | `einen-mitnehmen` | 1.7 / 19.9 / 11.6 (188) |
| `trump-in-the-middle` | Out of the suit the declarer led: trump it if there is something in it. | kontra |  | 6.5 / 33.5 / 18.5 (51) |
| `second-hand-high` | Second to play after the declarer: go high if you can take the trick. | kontra | `zweiter-mann` | 1.5 / 9.1 / 5.1 (152) |
| `lift-over` | If the declarer plays last, go higher than your partner so that the trick holds. | kontra | `zweiter-mann` | 3.5 / - / 10.1 (66) |
| `leave-partners-trick` | Do not trump a trick your partner already owns. | kontra |  | 3.1 / 9.4 / 4.6 (98) |
| `counter-suit` | In a Grand, your first discard asks for the other suit of the same color. | grand |  | 5.3 / - / 7.5 (88) |
| `keep-jack` | Do not spend a jack on a trick that is worth nothing. | kontra | `enten-fett` | 4.1 / 12.1 / 6.4 (72) |

### Declarer (`declarer.ts`)

| id | rule | level | saying | favored / warned against / any card (cases) |
| --- | --- | --- | --- | --- |
| `draw-trumps` | With the highest trumps in hand, draw trumps before anything else. | kreuz | `trumpf-seele` | 2.7 / - / 9.8 (445) |
| `draw-from-below` | With one jack or none, draw trumps with a cheap one. | kreuz | `trumpf-seele` | 3.9 / 18.9 / 8.8 (186) |
| `force-the-jack` | Use your next jack to force out the one that beats it. | kreuz |  | 2.8 / - / 8.1 (105) |
| `stop-drawing` | Stop drawing when they are out of trumps, or when only the boss is left. | kreuz |  | 3.1 / 9.9 / 4.7 (532) |
| `villages` | With four trumps or fewer, cash your side aces first. | kreuz | `doerfer` | 4.4 / - / 10.0 (607) |
| `run-the-long-suit` | In a Grand, run your long suit from the top. | grand |  | 2.2 / - / 12.1 (353) |
| `develop-a-suit` | With a ten or a long king but no ace, lead low, so that the ace comes out cheaply. | ouvert |  | 3.7 / - / 14.0 (76) |
| `give-up-a-loser` | Give up a loser while you still have trumps to come back. | kreuz |  | 6.5 / - / 10.6 (63) |
| `keep-the-old-man` | Keep ♣J for the end if it is your only jack. | kreuz | `der-alte` | - / 4.7 / 9.3 (86) |
| `no-full-into-a-jack` | Do not lead the trump ace or ten into a jack that is still out. | kreuz |  | - / 21.5 / 9.2 (416) |
| `throw-a-loser` | Let a thin trick go and throw a loser on it. | kreuz |  | 4.7 / - / 14.6 (136) |
| `trump-the-fat-one` | Trump the fat tricks, let the thin ones go. | kreuz | `einen-mitnehmen` | 2.7 / 29.6 / 15.9 (199) |
| `trump-high-enough` | With a defender still behind you, trump with a card you can afford and they can hardly beat. | kreuz |  | 2.8 / 7.5 / 14.3 (232) |
| `finesse` | Playing last with ace and king, take the trick with the king if the ten has not shown up. | kreuz |  | 0.1 / 18.8 / 6.7 (16) |
| `take-in-the-suit` | Take a side-suit trick while nobody has trumped it. | kreuz |  | 1.6 / 9.3 / 3.8 (172) |
| `take-the-trick` | Playing last, trump what is worth it. | kreuz |  | 6.3 / - / 11.5 (87) |

### Null (`null.ts`)

| id | rule | level | saying | favored / warned against / any card (cases) |
| --- | --- | --- | --- | --- |
| `null-lone-eight` | In Null, lead a lone eight to the very first trick. | grand | `acht-alleine` | 7.4 / - / 41.4 (7) |
| `null-lead-low` | In Null, lead a card that somebody has to beat. | grand |  | 19.0 / 62.4 / 24.1 (32) |
| `null-clear-the-hole` | In Null, get rid of a weak short suit while everybody still has cards in it. | grand |  | 6.5 / - / 27.8 (13) |
| `null-duck-high` | In Null, duck with the highest card that still stays under. | grand |  | 0.0 / 45.4 / 17.3 (136) |
| `null-throw-danger` | In Null, use every free discard to throw your most dangerous card. | grand |  | 0.2 / 34.6 / 9.2 (187) |
| `null-smallest-over` | In Null, if you have to go over, go over as little as possible. | grand |  | 0.0 / - / 0.0 (5) |
| `null-caught` | When the declarer’s card is on top of a Null, stay under it. | grand |  | 0.0 / 42.8 / 21.4 (6) |
| `null-keep-it-low` | Against Null, keep the trick low while the declarer still has to play. | grand |  | 0.5 / 3.6 / 1.8 (63) |
| `null-dump-high` | Against Null, once the declarer is safe in a trick, get rid of your high cards. | grand |  | 0.3 / 7.6 / 2.4 (85) |
| `null-open-hole` | Against an open Null, lead under the lowest card the declarer shows in a suit. | grand | `hosen-runter` | 1.0 / - / 14.4 (5) |
| `null-partner-is-out` | Against Null, lead the suit your partner is out of: they cannot rescue the declarer there. | grand |  | 0.3 / - / 10.3 (21) |
| `null-singleton` | Against Null, lead a singleton at once, unless it is the seven. | grand |  | 2.6 / - / 5.3 (113) |
| `null-attack-low` | Against Null, lead the smallest card of your shortest suit, unless you hold its seven. | grand |  | 4.1 / 7.0 / 5.5 (198) |
| `null-return` | Against Null, return the suit your partner attacked. | grand |  | 5.8 / - / 6.2 (72) |
| `null-discard` | Against Null, throw high cards of the suit you are attacking, so that you run out of it. | grand |  | 1.4 / - / 1.8 (107) |

## Limits

- The yardstick is a simulation that looks at open layouts. It undervalues moves that hide something and conventions such as the
  counter-suit, and nobody in it reads signals.
- Small numbers: rules with fewer than about 30 cases in the table are not tested, only plausible.
- About one criticism in sixteen gives no reason beyond "♣7 was stronger". That happens most often for a defender's lead in Null (15 of
  35 in the 100 deals) and against a Grand (27 of 225).
- Not covered: defenders leading trumps against a short declarer who lives on ruffs, which dud to throw as a signal, playing for
  Schneider beyond the count, squeezes and end plays.
- `reviewDeclare` compares choices the computer player did not list with a quick estimate, so its "costs about N wins" is rougher there.

## Checks, and how to add a rule

- `tests/coach.test.ts` has fixed positions.
- `tests/coach-selfplay.test.ts` plays deals and checks the form of every text: no holes, no dashes, no "he" or "she", no claim about where
  a hidden card is, nothing over 330 characters, equal cards never criticized, the better card named within the first 60 characters, no
  criticism behind "good", and everything the coach calls certain is true for the real cards.
- `tests/coach-claims.test.ts` checks the content. It holds a list of sentences ("Every side suit I hold has its ace", "your short suit,
  hearts", "up to 30") with the condition that makes each of them true, and compares every text of every rule with the position. Plain
  facts (points on the table, trumps still out, who plays last, who is out of what) are checked sentence by sentence. If you change a
  sentence or a condition, add a line there. Most entries stand for something that was once said when it was not true.

The long versions:

```text
COACH_DEALS=60 COACH_SAMPLES=6 npx vitest run tests/coach-selfplay.test.ts
COACH_CLAIMS=400 npx vitest run tests/coach-claims.test.ts
```

To add a rule: write a `Maxim` in the file it belongs to, give it an id, one sentence as `rule`, the lesson, and a saying id if players
have one, and put it into the list at the end of the file. `why` has to be true for every card in `pro`, `but` for every card in `con`. Leave
`con` empty unless ignoring the rule really costs something. Weights: 0.7 and more is common sense at any table, around 0.5 a good
habit, below 0.35 a hint.
