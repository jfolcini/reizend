# The coach

The simulation knows which card is best. The coach says why, in the words a club player would use. It looks at a
`View` (what one seat may know) and at the advice of the computer player, never at the hidden cards.

## What it gives

| call | returns |
| --- | --- |
| `situation(view, names?, game?)` | three to six short facts: trumps out, points, fulls out, who is out of what, whose turn it is, and what a *Kontra* tells. `game` is the one the learner has picked while naming it: for a Null the facts are what can be caught, no points and no long suit |
| `bidPlan(view, advice, next)` | what a bid of `next` rests on: the game, how far it carries, a game that is worth more, whether the hand is thin, and what goes further from the hand or with open cards |
| `explainBid(view, advice, names?)` | headline, hand count, value and chant, the "without" trap, the two-out-of-three line |
| `explainSkat(view, advice)` | pick up or hand game |
| `explainDeclare(view, advice, names?)` | the game, the two cards to put away, and why |
| `explainPlay(view, advice, names?)` | headline, up to four reasons, two to five thoughts in the first person. Also for a Ramsch |
| `explainPush(view, advice, names?)` | a *Schieberamsch*: look at the skat or hand it on unseen, and which two cards go |
| `explainKontra(view, advice, names?)` | *Kontra* for a defender, *Re* for the declarer |
| `reviewDeclare(view, chosen, advice)` | verdict on game, announcement and discard, each judged on its own |
| `reviewPlay(view, card, advice, names?)` | verdict, what was better and why, `wasteful`, and in `broke` the rule it went against |
| `reviewPush`, `reviewKontra` | the same for a push, and for having said the word or not |
| `settle(view, advice)` | the advice with the card in front that a rule speaks for, if the simulation cannot tell it from its own favorite |
| `summarize(reviews, opened?)` | `counts` and a headline ("6 good, 3 wasteful, 1 mistake."), at most two habits to work on, each with the `level` that teaches it |

`names` is `['you', 'Renate', 'Jupp']`, by seat. The two opponents of a declarer are then called by name instead of "the
player on your left". A defender reads name and role in the facts, "Renate (the declarer) plays next", and only the role in
the advice, because the rules are about roles. A seat called "you" and an empty name fall back to left and right.

A `MoveReview` has its `text`, and the same in `parts`: `opening` ("Better was ♥8."), `why` and `price` ("♥K costs about 9 wins in 100.").
Screens that already show the better card leave the opening out. The price always names the card that costs, because the sentence before
it speaks about the other one.

## How a note is made

1. `read.ts` turns the view into a `Pos`: suits, trumps out, who plays after me, points needed, and what is *certain*
   (`mustHold`, `canTake`, `after(card).sure`, `after(card).lost`). `ramschRead.ts` does the same for a Ramsch.
2. Every rule is a `Maxim` with a function `look(pos)`. It answers `null` or a `Hit`: the cards it favors (`pro`), the cards it
   warns against (`con`), a weight, and the sentences `why`, `but`, `head`, `think`. `also` names cards that do what the rule says without
   being its first choice: whoever plays one of them has not missed the rule.
3. `consult(pos)` in `play.ts` asks all of them and sorts by weight. Two cards that do the same job are treated as one.
4. `settle` decides close calls. If a card that a rule speaks for is within the noise of the simulation, it goes in front. The number shown at
   the bars and the number in the text are the same, and nothing is called "better" when they are equal.
5. The note compares that with the simulation. A rule is only given as a reason if it favors the recommended card, and a review names one
   rule at most: the one that speaks against the card that was played.

| file | content |
| --- | --- |
| `points.ts` `both.ts` `defenseLead.ts` `defenseFollow.ts` `declarer.ts` `null.ts` | the rules of the normal games |
| `ramschRules.ts` `ramschContrast.ts` `push.ts` | the rules of a Ramsch, what two of its cards differ in, and the exchange of cards |
| `judge.ts` | what a card is worth to me later, which full is in danger, what my partner can probably beat |
| `layouts.ts` | near the end: the one hidden card on which the choice depends ("If your partner has ♣10 ...") |
| `compare.ts` `fallback.ts` `outlook.ts` `odds.ts` | what two cards differ in, what to say without a rule, what becomes of this trick, exact odds |
| `auction.ts` `skat.ts` `declare.ts` `discard.ts` `hands.ts` | bidding, hand game or skat, the game and the two cards |
| `kontra.ts` `kontraOdds.ts` | *Kontra* and *Re*, with the numbers from the lab |
| `play.ts` `review.ts` `ramsch.ts` `reasons.ts` `numbers.ts` | notes and reviews for a card |
| `situation.ts` `summary.ts` `words.ts` `ramschWords.ts` | facts, habits, wording |

Wording varies with the position, not at random: the same position always gets the same text.

`PlayOption.win` compares two cards; it counts layouts played with open cards. `PlayOption.chance`, if it is there, is the corrected
forecast for the table. Every sentence that says how likely the deal is to be won quotes `chance`, and so does the price of a card. Verdicts
keep to `win`.

## In the auction

The computer player bids on what the hand is worth on average over all 231 skats. That goes further than the cards in hand, and a
learner who copies it learns to bid 30 on a hand worth 20. So the note rests on a plan (`bidPlan`):

- `best` is the safest game that carries the number in question. A more expensive one takes its place only if it wins 90% of the time or more
  and hardly less often. A Grand that misses its own count of five is chosen only if nothing else carries the number.
- `covers` is what `best` is worth with the ten cards. "Say 18, up to 20" never goes beyond it. Above that the note says what the bid
  would rest on: another game ("A Grand would be worth 72, but it wins less often, about 82%.") or two cards nobody has seen.
- `thin`: no single game pays by itself, only the choice after the skat. Such a hand gets no limit but "Say 18, but do not fight for
  it", and above 18 "only if you dare". It is about one hand in five of those worth a bid. The bid brings 3 to 7 points on average, a
  sound one about 28, so passing is no mistake.
- `byHand` and `further`: from a certain number on the cards may be worth playing only without the skat, because that is a step more. Then
  the note says "Say 24, the end with the skat", and at 27 "Say 27, if you are ready to play from the hand". For a Null with a hole the
  step is open cards.

The count and the limit therefore always speak about the same game, and a note that calls its count too small names no limit. Going through
all numbers with 120 hands, no note said "no further" at one number and "say it" at the next.

What the computer player does about hand games and open Nulls follows from two measurements (`src/ai/bidding.ts`):

- Hands that are worth more from the hand than with the skat were played out 160 times: they were said to win 80% and won 71 ± 4. The estimate
  is therefore pulled down before it is shown, and such a game is bid for from 70% on.
- An open Null with a hole in it is chosen before a hidden one only if it brings eight points more on average. That is what the uncertainty of
  the estimate amounts to. Where there is a hole, the note puts both numbers side by side.
- Both changes together were played against the bidding of before, club players on all seats, every deal six times with the same cards: 0.24 ± 0.14 points
  per deal and seat better in 600 deals. Only 13 of them ended in another game, so that says "no worse" and not more.

## *Kontra* and *Re*

The note argues with the number of trumps and not with their strength, because that is what the lab found (`data/lab/kontra.json`, about 15,000
deals between simulated players; levels 5 and 8 show the same numbers). Of 100 suit games the declarer won, by what one defender held:

| holding | won by the declarer |
| --- | --- |
| two or three trumps | 84 |
| four trumps, no empty suit | 62 |
| four trumps and an empty suit | 52 |
| five trumps or more | 31 |

Doubling breaks even at 67. With four trumps one sure trump trick or two made no difference (59 and 63), and none, one or two aces outside hardly
any (80, 78, 77): the declarer knew that those cards were missing and has bid all the same. So a note about high cards says exactly that.
In a Grand two jacks are the line, and there the aces beside them count (76, 65, 43 with none, one, two and more).

There are three kinds of advice: say it, do not say it, and "close, both are fine" when the declarer wins less often than two times in three
but the computer player would not speak (it does so below 55%). Four trumps with an empty suit are in that zone in more than half of the cases
at this table (23 hands in 1,247 games, 58% on average), because its declarers win a little more often than those of the lab. The text says so
where it quotes both numbers. Five trumps are always a *Kontra* (34 hands), one to three never (951).

*Re* asks whether the game still stands with all missing trumps in one hand. After the word the list of facts tells all three players what to
expect there. Silence is criticized only if the chance was clearly good, twelve wins in 100 or more. What it costs to be wrong is a reason of
its own (`kontra-price`, `re-price`). A defender does not know the value of the game, so the note gives the least that fits the bid and the
defender's own top trumps.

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
  "If not, nothing helps" was true in 39 of 40. Where the better card does not win nearly always when the condition holds, the text says how
  often each of the two wins: "Much depends on ♣10. If your partner has it, ♥K beats the declarer about two times in three, ♥9 hardly ever."
  If the two come out in the same words, nothing is said, and also if there are layouts in which the *other* card is the better one, more than
  a fifth as many as the good ones: that is a choice between two hopes. `tests/coach-layouts.test.ts` checks these sentences with the solver.

## How good are the rules?

Two sets of recorded deals. The first number in each cell is from 100 deals in which the project's strong player advised, the second
from all 630 deals, most of them played by a copy of the lab's solver with 120 layouts per decision (400 mixed deals, 70 Grands,
60 Nulls). "Explained" is the share of positions where the choice matters and a rule names the best card or one that is as good.
The other columns look at the strongest rule alone: how often the best of its cards is the best or within 1.5 wins in 100, how often it
is worse by 5 or more, and what it costs compared with any legal card, in wins per 100. Rows with a side are without the Nulls.

| who | choices | explained | best or as good | clearly worse | cost of the rule / of any card |
| --- | --- | --- | --- | --- | --- |
| declarer leads | 279 / 1727 | 80% / 83% | 82% / 83% | 11% / 10% | 2.0 / 10.6 ; 1.7 / 8.2 |
| declarer plays second | 72 / 411 | 89% / 82% | 92% / 90% | 5% / 6% | 1.1 / 8.8 ; 1.3 / 10.7 |
| declarer plays last | 78 / 487 | 95% / 90% | 97% / 91% | 3% / 5% | 1.4 / 7.9 ; 1.2 / 9.4 |
| defender leads | 198 / 1164 | 72% / 66% | 71% / 58% | 17% / 23% | 2.3 / 6.3 ; 3.2 / 6.1 |
| defender plays second | 293 / 1683 | 78% / 77% | 86% / 87% | 9% / 7% | 1.5 / 4.6 ; 1.2 / 3.8 |
| defender plays last | 288 / 1669 | 86% / 89% | 96% / 95% | 2% / 3% | 0.3 / 5.0 ; 0.3 / 4.1 |
| declarer, Null | 24 / 303 | 96% / 98% | 100% / 98% | 0% / 2% | 0.0 / 25.0 ; 0.5 / 16.1 |
| defender, Null | 40 / 614 | 60% / 56% | 88% / 83% | 4% / 7% | 0.4 / 5.9 ; 1.7 / 4.8 |
| **everybody** | 1272 / 8058 | 81% / 79% | 87% / 84% | 8% / 9% | 1.3 / 7.2 ; 1.4 / 6.5 |

Rules with a weight of 0.7 or more: within 1.5 wins in 97% of 416 cases, worse by 5 or more in 2% (strong player).

In the second round several rules were split, so that none is quoted against a card that did what it says. The same deals were measured with
the rules before and after: 80% and 79% explained, 85% and 84% best or as good, the same cost. Only for a defender in a Null did it cost
something: a rule explains 56% of the choices instead of 66%, because "throw your high cards" no longer covers every discard.

**The weak spot is the defender's lead.** Over all deals the strongest rule still names a clearly worse card more than one time in five, and it
saves only three wins in 100 compared with an average card (four with the strong player). Part of that is the subject: at the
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
| `must-stop-them` | If letting the trick go loses the game, do not let it go. | kreuz |  | 0.0 / 38.4 / 19.9 (27) |
| `not-one-point-more` | Count what the other side has. If a few points more win it for them, keep yours. | kreuz |  | 1.4 / 8.1 / 3.9 (149) |
| `out-of-schneider` | When the game is lost, 31 points still save you a step. | kreuz | `schneider-leute` | 0.0 / - / 0.0 (20) |
| `keep-them-schneider` | When the game is won, keep the other side below 31 if it costs nothing. | kreuz |  | 0.0 / 0.0 / 0.0 (13) |

### Either side (`both.ts`)

| id | rule | level | saying | favored / warned against / any card (cases) |
| --- | --- | --- | --- | --- |
| `cash-winners` | When nobody can trump any more, cash the highest cards that are left. | kreuz |  | 0.4 / - / 6.0 (645) |
| `force-out-the-ace` | With king and ten, lead the king: it drives out the ace and makes the ten the highest. | ouvert |  | 4.2 / - / 7.0 (251) |
| `cheap-on-lost` | On a trick you cannot win, play the card that costs least. | karo |  | 0.2 / 4.9 / 2.7 (1475) |
| `keep-the-useful-card` | On a trick you cannot win, keep the trump, the guard or the winner, and rather give a point or two more. | kreuz |  | - / 7.3 / 5.1 (157) |
| `enough-to-win` | If nobody can beat you any more, win with a card you do not need later. | kreuz |  | 1.9 / 12.1 / 10.3 (197) |
| `lowest-of-equals` | If the trick may still be trumped, play the lowest of your equal cards. | kreuz |  | 4.3 / 4.8 / 6.7 (89) |
| `bring-the-full-home` | Win with the full that would otherwise be caught. | kreuz |  | 1.3 / - / 10.9 (209) |
| `bring-the-points-home` | Win with the king or queen that could be caught later, and keep the small ones. | kreuz |  | 0.7 / - / 7.3 (158) |
| `guard-the-ten` | Do not strip a ten of its small card while the ace is out. | kontra |  | - / 9.2 / 6.8 (248) |
| `clear-short-suit` | When you cannot follow, throw away the last card of a suit. | kontra |  | 2.8 / - / 6.4 (407) |
| `under-the-ace` | Do not lead low from a suit whose highest card is yours. | kreuz |  | - / 19.8 / 10.3 (956) |

### Defenders (`defenseLead.ts`, `defenseFollow.ts`)

| id | rule | level | saying | favored / warned against / any card (cases) |
| --- | --- | --- | --- | --- |
| `grand-aces` | Against a Grand, lead your aces. | grand | `grand-aesse` | 5.7 / - / 7.8 (182) |
| `grand-strong-suit` | Without an ace against a Grand, lead your strongest suit to find your partner’s ace. | grand |  | 5.8 / - / 5.5 (70) |
| `short-to-friend` | When your partner plays next, lead your short suit. | kontra | `freunde-kurz` | 3.8 / - / 6.5 (100) |
| `long-to-foe` | When the declarer plays next, lead your long suit. | kontra | `freunde-kurz` | 4.1 / - / 5.6 (179) |
| `partner-can-trump` | Lead the suit your partner is out of and the declarer is not: your partner trumps it. | kontra |  | 3.6 / - / 9.4 (44) |
| `force-the-jacks` | Against a Grand, lead the suit the declarer is out of: every ruff costs a jack. | grand |  | 4.1 / - / 6.2 (75) |
| `low-from-length` | Without an ace against a Grand, a small card from your long suit asks your partner for one. | grand |  | 4.3 / - / 5.8 (93) |
| `partners-suit` | Without a better idea, bring your partner’s suit back. | kontra |  | 5.2 / - / 6.5 (97) |
| `pull-declarers-trumps` | If you hold the highest trumps at the end, pull the declarer’s and cash your fulls. | ouvert |  | 2.9 / - / 11.3 (8) |
| `boss-trump` | A trump that nobody can beat is worth leading: your partner smears on it. | ouvert |  | 1.6 / - / 4.8 (85) |
| `sharp-ten` | If only two fulls in one trick can still win, lead the ten and hope for your partner’s ace. | kontra |  | 9.2 / - / 2.7 (1) |
| `force-ruffs` | If the declarer is out of a suit and plays right after you, go on with it when you hold many trumps yourself. | kontra |  | 8.7 / - / 12.5 (14) |
| `ace-early` | Cash the highest card of a side suit before the declarer gets rid of the suit. | kontra |  | 4.3 / - / 6.3 (292) |
| `ace-from-length` | Do not lead the ace of a suit in which you hold five cards or more: the declarer probably trumps it. | kontra |  | - / 8.5 / 4.8 (18) |
| `make-them-pay` | Without ace or ten, lead the king or queen of a suit: beating it costs a full or a trump. | kontra |  | 4.6 / - / 5.7 (252) |
| `quiet-lead` | If nothing calls for a certain suit, lead one in which you have no points to lose. | kontra |  | 4.7 / - / 6.3 (381) |
| `dead-suit` | Leave a suit the declarer is out of while the declarer plays last. | kontra |  | 11.1 / 6.0 / 9.6 (5) |
| `abc` | If the declarer throws suit B on suit A, do not open suit C. | kontra |  | 5.2 / 6.5 / 7.1 (61) |
| `no-trump-lead` | As a defender, do not lead trumps without a reason. | kontra |  | - / 9.6 / 6.6 (578) |
| `ten-small` | Do not lead from a ten whose ace is still out. | kontra |  | - / 10.3 / 6.4 (365) |
| `no-queen-in-the-middle` | Do not lead a queen when the declarer plays next. | kontra |  | - / 4.6 / 5.9 (186) |
| `idle-nine` | Do not open a suit with a nine, or an even smaller card, because you cannot think of anything else. | kontra | `neun-aufmachen` | - / 4.5 / 5.8 (236) |
| `smear` | Put a full on every trick your partner is sure to win. | kontra | `gut-schmiert` | 1.5 / 10.3 / 6.4 (215) |
| `endangered-full-first` | Of several fulls, give your partner the one in most danger first. | kontra |  | - / 3.4 / 6.1 (52) |
| `keep-a-sure-full` | Before you give an ace, or a ten whose ace is gone, ask whether it can still win a trick itself. | kontra |  | - / 5.1 / 4.1 (40) |
| `smear-small` | With no full to spare, give your partner’s trick a king or a queen. | kontra |  | 1.3 / 3.1 / 2.9 (155) |
| `likely-smear` | Put points on your partner’s card if the declarer can hardly beat it. | kontra | `gut-schmiert` | 4.6 / - / 7.1 (30) |
| `not-yet-safe` | Do not put a full on a trick the declarer can still take. | kontra |  | 1.8 / 6.5 / 2.8 (197) |
| `partner-will-take-it` | If your partner still plays and can probably beat the declarer’s card, give points in advance. | kontra | `gut-schmiert` | 1.9 / - / 3.7 (137) |
| `cheap-on-likely-lost` | If your partner can hardly beat the declarer’s card, give as little as possible. | kontra |  | 3.0 / 6.8 / 4.1 (337) |
| `take-it` | Last to play and able to win: take the trick if there is something in it. | karo | `einen-mitnehmen` | 1.7 / 19.9 / 11.6 (188) |
| `trump-in-the-middle` | Out of the suit the declarer led: trump it if there is something in it. | ouvert |  | 6.5 / 33.5 / 18.5 (51) |
| `second-hand-high` | Second to play after the declarer: go high if you can take the trick. | kontra |  | 1.5 / 9.1 / 5.1 (152) |
| `lift-over` | If the declarer plays last, go over your partner’s card on a fat trick, so that it holds. | ouvert |  | 1.4 / - / 7.6 (28) |
| `leave-partners-trick` | Do not trump a trick your partner already owns. | kontra |  | 4.8 / 13.9 / 7.3 (49) |
| `spare-your-jacks` | Do not put a jack on a trick your partner already owns. | kontra |  | 1.4 / 5.0 / 1.9 (49) |
| `counter-suit` | In a Grand, your first discard asks for the other suit of the same color. | grand |  | 5.3 / - / 7.5 (88) |
| `keep-jack` | Do not spend a jack on a trick that is worth nothing. | ouvert | `enten-fett` | 4.1 / 12.1 / 6.4 (72) |

### Declarer (`declarer.ts`)

| id | rule | level | saying | favored / warned against / any card (cases) |
| --- | --- | --- | --- | --- |
| `draw-trumps` | With the highest trumps in hand, draw trumps before anything else. | kreuz | `trumpf-seele` | 2.7 / - / 9.8 (445) |
| `draw-from-the-top` | Draw from the top as long as the highest trumps are yours. | kreuz |  | - / 17.8 / 8.2 (112) |
| `draw-from-below` | With one jack or none, draw trumps with a cheap one. | kreuz | `trumpf-seele` | 3.9 / 18.9 / 8.8 (186) |
| `force-the-jack` | Use your next jack to force out the one that beats it. | kreuz |  | 2.8 / - / 8.1 (105) |
| `stop-drawing` | Stop drawing when the defenders are out of trumps, or when only the boss is left. | kreuz |  | 3.1 / 9.9 / 4.7 (532) |
| `villages` | With four trumps or fewer, cash your side aces first. | kreuz | `doerfer` | 2.6 / - / 8.4 (198) |
| `side-ace-in-time` | Cash a side ace while everybody still has to follow. | kreuz |  | 5.3 / - / 10.8 (409) |
| `run-the-long-suit` | In a Grand, run your long suit from the top. | grand |  | 2.2 / - / 12.1 (353) |
| `develop-a-suit` | With a ten or a long king but no ace, lead low, so that the ace comes out cheaply. | ouvert |  | 3.7 / - / 14.0 (76) |
| `drive-out-the-last` | In a Grand, drive out the last high card against your long suit, as cheaply as you can. | grand |  | 3.8 / - / 12.5 (18) |
| `give-up-a-loser` | Give up a loser while you still have trumps to come back. | kreuz |  | 6.5 / - / 10.6 (63) |
| `keep-the-old-man` | Keep ♣J for the end if it is your only jack. | kreuz | `der-alte` | - / 4.7 / 9.3 (86) |
| `no-full-into-a-jack` | Do not lead the trump ace or ten into a jack that is still out. | kreuz |  | - / 21.5 / 9.2 (416) |
| `throw-a-loser` | Let a thin trick go and throw a loser on it. | kreuz |  | 4.7 / - / 14.6 (136) |
| `trump-the-fat-one` | Trump the fat tricks, let the thin ones go. | kreuz | `einen-mitnehmen` | 2.7 / 29.6 / 15.9 (199) |
| `trump-high-enough` | With a defender still behind you, trump with a card that is hard to beat and that you can spare. | kreuz |  | 2.8 / 7.5 / 14.3 (232) |
| `finesse` | Playing last with ace and king, take the trick with the king if the ten has not shown up. | kreuz |  | 0.1 / 18.8 / 6.7 (16) |
| `take-in-the-suit` | Take a side-suit trick while nobody has trumped it. | kreuz |  | 1.6 / 11.4 / 3.8 (172) |
| `high-enough-in-the-middle` | With a defender still behind you, go up with a card that is hard to beat. | kreuz |  | - / 0.4 / 0.6 (22) |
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
| `null-dump-high` | Against Null, once the declarer is safe in a trick, get rid of your high cards. | grand |  | 0.5 / 11.4 / 3.5 (60) |
| `null-open-hole` | Against an open Null, lead under the lowest card the declarer shows in a suit. | grand | `hosen-runter` | 1.0 / - / 14.4 (5) |
| `null-partner-is-out` | Against Null, lead the suit your partner is out of: there nobody can rescue the declarer. | grand |  | 0.3 / - / 10.8 (20) |
| `null-singleton` | Against Null, lead a singleton at once, unless it is the seven. | grand |  | 3.0 / - / 6.0 (101) |
| `null-attack-low` | Against Null, lead the smallest card of your shortest suit, unless you hold its seven. | grand |  | 3.6 / 7.4 / 5.8 (168) |
| `null-return` | Against Null, return the suit your partner attacked. | grand |  | 6.3 / - / 6.8 (66) |
| `null-discard` | Against Null, throw high cards of the suit you are attacking, so that you run out of it. | grand |  | 2.2 / - / 2.6 (29) |
| `null-discard-idle` | Against Null, throw cards of a suit the declarer is out of: they cannot catch anybody any more. | grand |  | 1.4 / - / 1.8 (48) |
| `null-discard-high` | Against Null, throw your high cards when you cannot follow, and keep the low ones. | grand |  | 1.2 / - / 1.6 (18) |

## Ramsch and *Schieberamsch*

A Ramsch comes from deals in which everybody has passed, and those hands are different from random ones. The rules were measured on such deals:
650 of them (400 plain, 250 with the exchange), auction and play by the computer players, the advice with 600 layouts per card. The numbers in
the table are points on the sheet, for the plain game: how often the best card of the rule is the best of all or within 2.5 points, and what the
rule costs against any legal card. The Ramsch player has been improved since the deals were recorded, and they were not recorded again.

| id | positions | best / within 2.5 | rule / any card |
| --- | --- | --- | --- |
| `ramsch-middle-card` | 1,843 | 46% / 65% | 3.8 / 12.8 |
| `ramsch-bare-ace` | 267 | 43% / 56% | 4.9 / 12.9 |
| `ramsch-way-out` | 1,086 | 60% / 66% | 7.8 / 18.9 |
| `ramsch-cash-while-cheap` (both games) | 52 | 38% / 50% | 9.0 / 16.9 |
| `ramsch-highest-under` | 1,037 | 85% / 98% | 0.2 / 6.4 |
| `ramsch-stay-under` | 1,537 | 83% / 88% | 2.5 / 11.4 |
| `ramsch-cheap-trick` | 248 | 49% / 63% | 4.6 / 6.1 |
| `ramsch-take-it-high` | 66 | 62% / 77% | 2.8 / 8.1 |
| `ramsch-take-it-cheap` | 221 | 84% / 93% | 0.7 / 2.7 |
| `ramsch-low-in-the-middle` | 111 | 62% / 79% | 2.2 / 4.5 |
| `ramsch-throw-full` | 1,353 | 59% / 78% | 3.0 / 11.9 |
| `ramsch-throw-the-last` | 145 | 60% / 76% | 4.3 / 10.5 |
| `ramsch-throw-picture` | 211 | 50% / 81% | 4.0 / 6.3 |
| `ramsch-jack-on-a-cheap-trick` | 73 | 74% / 77% | 4.1 / 20.3 |

| warning | positions | warned card / any card | the warned card was best |
| --- | --- | --- | --- |
| `ramsch-keep-the-jack` | 1,180 | 8.7 / 11.6 | 28% |
| `ramsch-small-card-too-early` | 1,596 | 14.0 / 12.1 | 7% |
| `ramsch-dead-suit` | 501 | 46.1 / 22.5 | 8% |
| `ramsch-high-lead` | 2,209 | 31.7 / 14.7 | 14% |
| `ramsch-no-jack-in` | 330 | 19.6 / 15.9 | 22% |

- A rule speaks in 88% of the positions. Its card is the best in 64% and within 2.5 points in 78%, it costs 3.1 points against 11.4 for any card,
  and in 12% it is clearly worse. In 2 to 3% of the notes and 3 to 4% of the criticisms no reason in words is left, only the numbers.
- "Get rid of the jacks early" is what people say. In the first three tricks the best jack cost 3.9 ± 0.2 points against the best other lead
  and was right in 27% (914 positions). So the rule keeps them out of the lead, and the text names the usual case for each: ♣J always wins,
  over the red ones somebody nearly always has to go.
- When one cannot follow, the highest jack may trump in on purpose, and the small card for afterwards decides. On an empty trick it was better than
  the best other card by 7.6 ± 3.4 points with an ace or a ten still to throw (61 positions) and by 11.9 ± 4.7 without (37). With no small card left
  it was worse by 26.9 ± 5.3 (66) and 10.1 ± 4.3 (31), and with a higher jack still out by 14.9 ± 1.3 (269).
- `ramsch-take-it-high` holds only if nothing that is still out can beat the high card and the low one could lose later: right in 73% (170).
  When the high card can still lose too, it was right in 19% (182), and the rule keeps quiet.
- `ramsch-cash-while-cheap` is narrow on purpose. With one card that wins anyway, getting off lead was better by 22 points (183 positions), with
  two by 3 (140), and only with three or more was cashing first better, by 10 (63).
- `ramsch-go-for-the-march`: right in 80% of 374 positions in which one player had every trick; with three risks or more in 51%.
- A card that a rule asks for is never more than a slip, and only with a reason in words: "The usual card. This time ♥K is better."
- **Look or hand on unseen** follows the number of dangers: jacks, and suits with an ace or a ten but no small card. The simulation looks in 5, 27,
  65, 92 and 100% of the hands with 0, 1, 2, 3 and 4 or more of them (1,350 hands). Handed on unseen, 25% paid (305 hands), after a look 39% (445).
- **Which two cards**: a full before a small card was right in 90%, a full from the shorter suit in 85%, emptying a suit in 85%, a full before a
  picture that is not alone in 79%, a picture before a small card in 78%; a bare picture before a full only in 60%, so nothing is said there.
- Nobody has a partner here, so points thrown on another player's trick are always praised, and most on the trick of whoever has the most.

## Limits

- The yardstick is a simulation that looks at open layouts. It undervalues moves that hide something and conventions such as the
  counter-suit, and nobody in it reads signals.
- Small numbers: rules with fewer than about 30 cases in the table are not tested, only plausible.
- In the first round about one criticism in sixteen gave no reason beyond "♣7 was stronger", most often for a defender's lead in Null and against a
  Grand. That was not counted again.
- Whether to give a ten whose ace is gone: in 36 recorded positions in which the declarer had led the suit, giving it was 5.3 ± 2.5 wins in
  100 better; a count over open cards in 6,484 positions said two worse. The rules make no difference by who led the suit.
- What people say after a *Kontra* is not known, only what the computer players do.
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

- `tests/coach-rules.test.ts` asks the other way round: no rule may be quoted against a card that did what the rule says. `tests/helpers/rules.ts` holds
  every rule as a question about a card, so a new rule needs a line there too.
- `tests/coach-ramsch.test.ts`, `tests/coach-kontra.test.ts` and `tests/coach-layouts.test.ts` do the same for their games: every kind of sentence
  is compared with the position, the possible deals or the numbers of the lab.
- `tests/coach-declare.test.ts` and `tests/play-review.test.ts` hold the cases in which only the game, only the announcement or only the cards were wrong.

- `tests/coach-rules.test.ts` asks the other way round: no rule may be quoted against a card that did what the rule says. `tests/helpers/rules.ts` holds
  every rule as a question about a card, so a new rule needs a line there too.
- `tests/coach-ramsch.test.ts`, `tests/coach-kontra.test.ts` and `tests/coach-layouts.test.ts` do the same for their games: every kind of sentence
  is compared with the position, the possible deals or the numbers of the lab.
- `tests/coach-declare.test.ts` and `tests/play-review.test.ts` hold the cases in which only the game, only the announcement or only the cards were wrong.

The long versions:

```text
COACH_DEALS=60 COACH_SAMPLES=6 npx vitest run tests/coach-selfplay.test.ts
COACH_CLAIMS=400 npx vitest run tests/coach-claims.test.ts
COACH_CLAIMS=60 npx vitest run tests/coach-ramsch.test.ts
COACH_CLAIMS=60 npx vitest run tests/coach-ramsch.test.ts
```

To add a rule: write a `Maxim` in the file it belongs to, give it an id, one sentence as `rule`, the lesson, and a saying id if players
have one, and put it into the list at the end of the file. `why` has to be true for every card in `pro`, `but` for every card in `con`. Leave
`con` empty unless ignoring the rule really costs something. Weights: 0.7 and more is common sense at any table, around 0.5 a good
habit, below 0.35 a hint.
