# Knowledge base

The single source of truth for rules, strategy, words and sayings. Lessons, scenarios, coach and phrasebook
must agree with this file. If something is not here and you are not certain of it, leave it out or compute it
with the engine.

Sources: Internationale Skatordnung and Skatwettspielordnung (DSkV/ISPA, Nov. 2018; paragraph 4.4.5 changed in
2022), pagat.com, DSkV youth teaching slides (P. Philipp, 2019), "Mein Skat-Kompendium" (Skatclub Alter Peter),
skat-spiel.de tactics glossary, skat1x1.de and skatschule-kiepenkerle.de on bidding and defense, several club
and forum collections of sayings. Numbers marked "exact" are combinatorics; numbers marked "lab" come from
`data/lab/`.

## 1. Rules in one page

- 32 cards, three active players, ten cards each, two face down: the **skat**. With four at the table the dealer
  sits out. One player, the **declarer** (Alleinspieler), plays alone against the two **defenders**
  (Gegenspieler). The sides change every deal.
- **Card points** (Augen, "eyes"): ace 11, ten 10, king 4, queen 3, jack 2, nine, eight, seven 0. Each suit holds
  30, the deck 120. An average trick is worth 12 if you spread the skat over the ten tricks.
- **Order**: A 10 K Q 9 8 7. The ten sits second, above the king. The four **jacks** leave their suits and are the
  highest trumps: ♣J > ♠J > ♥J > ♦J. The jack order never changes, whatever is trump.
- **Suit game**: the four jacks plus the seven cards of the trump suit = 11 trumps. **Grand**: only the four jacks
  are trumps. **Null**: no trumps, order A K Q J 10 9 8 7 (ten between jack and nine), the declarer must not take a
  single trick.
- **Deal** clockwise: 3 cards each, 2 to the skat, 4 each, 3 each. The player to the dealer's right cuts, leaving at
  least four cards.
- **Seats**: forehand (Vorhand, left of the dealer) leads to the first trick, middlehand (Mittelhand) next, rearhand
  (Hinterhand, the dealer when three play). Within any later trick the same words describe who plays first,
  second and third.
- **Tricks**: follow the suit led if you can. A jack belongs to the trump suit, not to its printed suit. If you cannot
  follow you may play anything: trump it (stechen) or throw something away (abwerfen). There is no duty to trump and
  none to beat. The winner leads next.
- **Winning**: the declarer needs **61**, the defenders **60**. The skat counts for the declarer. Schneider: a side
  with 30 or fewer is Schneider, 31 gets you out; so making the other side Schneider takes 90. Schwarz: a side
  without a single trick.
- **Revoking** (nicht bedienen) loses the game on the spot for the side that did it.
- **After the auction** the declarer picks up the skat, puts any two cards away (drücken) and names the game; or
  leaves the skat closed and plays a **hand game**. Only hand games may announce Schneider or Schwarz. Open play
  (ouvert) in suit games and Grand includes hand and both announcements; Null can be played open with or without
  picking up.

## 2. Bidding

- **Who speaks**: "Geben, Hören, Sagen": dealer deals, forehand listens, middlehand speaks. Middlehand calls numbers
  to forehand, who answers "ja" or passes. Whoever survives then listens to rearhand. The last one left is
  declarer. If the other two pass without a number, forehand may play for 18 or throw the deal in.
- The listener only has to say yes to the same number; the caller has to go higher. So with equal hands the
  listener wins: forehand has the edge over middlehand.
- **Ladder**: 18 20 22 23 24 27 30 33 35 36 40 44 45 46 48 50 54 55 59 60 63 66 70 72 … 264. These are simply all
  possible game values.
- **Base values**: ♦ 9, ♥ 10, ♠ 11, ♣ 12, Grand 24. Null has fixed values: 23, Null hand 35, Null open 46, Null open
  hand 59.
- **Matadors** (Spitzen): count the unbroken run of top trumps from ♣J down. Holding ♣J: "with n". Missing it:
  "without n" (how many tops are missing before your first one). In a suit game the run can continue into A, 10 …
- **Value** = (matadors + 1 for the game + 1 each for hand, Schneider, Schneider announced, Schwarz, Schwarz announced,
  open) × base. Spoken as a running count: "Mit zwei, Spiel drei, Hand vier, mal Kreuz zwölf: achtundvierzig."
- Extremes: ♣ with 11, open and everything = 216; Grand open with 4 = 264.
- The bid must not exceed the final value. **Overbid** (überreizt): the game is lost even with 61 points or more; the loss is
  the smallest multiple of the base value that covers the bid, doubled. The value at the end counts, so Schneider (90 points) or
  a jack in the skat can still rescue a game that is one step short. Never write "lost even with 120 points": 120 points are
  Schneider.
- **The "without" trap**: a hand "without 2" bid to the limit collapses if a black jack lies in the skat, because the
  skat counts for the matadors. "With" hands can only grow.
- **Losing costs double.** Pub scoring: +value or −2 × value. Tournament (extended Seeger-Fabian): extra +50 or −50 for
  the declarer; when a declarer loses, each defender gets +40 (three at the table), or each of the other three +30
  (four at the table).
- **Break-even**: in pub scoring you need to win 2 of 3 games (66.7 %, exact). In tournaments, compared with the average
  of the two opponents, about 65 % (exact for each value: (2v + 90) / (3v + 140)).
- **Spoken numbers**: achtzehn, zwanzig, **zwo** (22, rarely "zwei", which sounds like "drei"), **null** (23), vier (24),
  sieben (27), dreißig, drei (33), fünf (35), sechs (36), vierzig … Pass: "passe" or simply "weg".

### What a bid suggests

| Bid | Usually | Bid | Usually |
|---|---|---|---|
| 18 | ♦ with/without 1 | 35 | Null hand |
| 20 | ♥ with/without 1 | 36 | ♣ with/without 2, or ♦ with/without 3 |
| 22 | ♠ with/without 1 | 40 | ♥ with/without 3 |
| 23 | Null | 44 | ♠ with/without 3 |
| 24 | ♣ with/without 1 | 46 | Null open |
| 27 | ♦ with/without 2 | 48 | Grand with/without 1, or ♣ with/without 3 |
| 30 | ♥ with/without 2 | 59 | Null open hand |
| 33 | ♠ with/without 2 | | |

"Steps" are the number the base value is multiplied by: 20 is hearts in two steps, with or without one plus one for the game. Never call 20 "one step".
What matters most is where somebody **stops**. Bids are often ambiguous: 22 can hide a
long club suit. Do not throw away a sound plan because of a guess, and trust a cautious player's bid more than a
wild one's.

## 3. Judging a hand

- Three things win suit games: **length in trumps, jacks, aces outside**.
- **Club count (Kinback, 8½ points)**, on the ten dealt cards: 1 per trump; trump ace and trump ten count double; 1 more for
  each sure jack trick; per side suit: ace 1, ace-ten 2, ace-ten-king 2½, ten-king ½ more than a bare ten (= 1), bare
  ten ½, king-queen-small ½; forehand ½. From 8½ on you win about 70 % according to the rule; 7½ to 8 is a
  gamble on the skat; from 9 the rule considers a hand game (in our lab picking up brought more up to 10, the hand game only from 11 on). Implemented in `src/ai/handcount.ts`; the lab checks it.
- **Sure jack tricks**: ♣J = 1, ♣♠ = 2, ♠♥ = 1 (one is spent forcing out ♣J), ♥♦ = 0, ♣♥♦ = 2.
- **Grand, rule of five**: every jack, every ace and the lead (forehand) count 1, ♣J one more. 5: consider it. 6 or more: play it.
- **Which suit**: normally the longest. With equal length prefer the suit with the *low* cards as trump (the jacks help every suit equally), because an
  ace-ten outside wins tricks by itself while it is nothing special inside the trump suit.
- **Skat odds (exact)**: the skat holds at least one of n useful cards with probability n=2: 17.7 %, 3: 26.0 %, 4: 33.8 %, 5: 41.1 %,
  6: 48.1 %, 7: 54.5 %, 8: 60.6 %, 9: 66.2 %, 10: 71.4 %. Rule for thought: if you need one good card, look at the table; if you need two, pass.
- "You don't bid on the skat" is what everybody says; everybody still counts on it for a little improvement.
- **Seats**: forehand leads and can listen; rearhand hears the bidding; middlehand must speak first and later plays between two
  opponents. Club teachers say about 70 % of lost solo games are played from middlehand. Folklore: in the lab it was 30 %, no more than its share of the games.
- When both others bid, your hand is weaker than it looks: "Es gibt keine drei Spiele."

## 4. Discarding (Drücken)

Make the plan for 61 first, then discard to fit it. In this order of thought:

1. **Save points that would be caught**: a bare ten, ten-small. Ten points in the skat are safe for good.
2. **Empty a suit**: both cards of a short suit without the ace. A void lets you trump or throw losers later.
3. **Keep aces and what they protect**: A, A-10, A-10-K, A-K. Keep ten-king-queen together if you must keep the suit.
4. **Never put trumps away** in normal suit games.
5. **Do not leave two single losers in two suits** if you can have one void and one doubleton instead: each open suit costs a
   trick, usually a fat one, because the defenders pile their fulls on it.

- Two weak doubletons (for example 10-x and K-x) have no automatic answer. The two candidates are the ten with its small card (one suit empty, ten
  points safe) and both high cards (more points safe, but two open suits). Let the plan for 61 decide; check concrete hands with the engine.
- In Grand: keep long suits from the top (A-10-K-…) and stoppers; throw short suits and bare points.
- In Null: throw the dangerous high cards of short suits; keep the sevens.
- Stop at 61: do not choose a discard for Schneider if it risks the game.

## 5. Declarer play

**Before the first card** say four numbers: trumps still out (11 minus mine, the skat included), points already in the skat, losers I must give away,
points those losers will cost. If what you give away stays under 60, you have a plan. A lost trick costs about ten points in a suit game (9.9 on average in
the lab): five losers are the most a plan can carry.

- **Draw trumps** ("Trumpf ist die Seele vom Spiel"): one of yours pulls two of theirs. With two or more jacks lead the highest one: it pulls two, and at
  worst it forces out a higher jack. With one low jack or none lead a cheap trump from below, so that the big ones fall on a trick without points. Do not
  lead the trump ace or ten into a missing jack.
- **Splits (exact, two opponents with ten cards each)**: 4 out: 3-1 49.5 %, 2-2 41.8 %, 4-0 8.7 %. 5 out: 3-2 69.7 %, 4-1 27.1 %, 5-0 3.3 %.
  6 out: 4-2 48.8 %, 3-3 37.2 %, 5-1 13.0 %, 6-0 1.1 %. 3 out: 2-1 78.9 %, 3-0 21.1 %. 2 out: 1-1 52.6 %, 2-0 47.4 %.
- **Stop drawing** when the defenders are out, or when only a boss trump is left that will make its trick anyway.
- **Over the villages** ("über die Dörfer"): side aces before trumps. Many players do it with four or five trumps without the tops, because aces go round
  most easily early. In our lab trumps first did at least as well even then; with two or three side aces the order made no difference. Cash first when your
  aces and tens bring you to 61.
- **Will my ace go round once? (exact, before anybody discards, skat known)** ace alone 98.9 %, ace + 1 96.7 %, ace + 2 91.3 %, ace + 3
  78.9 %, ace + 4 52.6 %. **Will ace and ten both go round** when I hold just those two: 69.7 %; with a third card 41.8 %.
- **Do not trump everything.** A cheap trick in a suit you do not have is the moment to throw a loser away (Abwerfen). Trump fat tricks, let thin ones go.
- **Bring the fulls home**: playing last, trump with the ace or ten; nobody can overtrump.
- **Finesse** (Schneiden): holding A-K with the ten out, take a trick with the king when the ten has not appeared; the ace catches it later. Playing last there is no risk; in the
  middle you gamble that the ten is not behind you.
- **Low from ace-king-small** (*unter dem Ass weg*): give the first round away to catch the ten later; needs trump strength.
- **Stay out of the middle.** The worst seat is between the defenders: you must commit before the last one plays. Give up a trick to the player who makes you last next time.
- **Keep ♣J, the helmsman**, for the end unless you hold several top jacks: it is the one card that always gets you back on lead.
- **Then count to 61 and stop being clever**: "Mache nie aus einem gewonnenen Spiel ein verlorenes."

## 6. Defense

You defend about two deals out of three, so this is where most of your skill shows. Two hands with one purpose: 60 points, or
31 if the game is gone.

- **First card** (suit games). First look for a **single card**, an ace included: the best lead from either seat. If there is none, the seat of the declarer decides.
  *He plays next* ("kurzer Weg", short way): a small card from your **long** suit. He is probably short in it and must decide before your partner, who can then
  overtake, overtrump or smear. *He plays last* ("langer Weg"): your **short** suit. Partner is likely to have length and high cards in
  it, and you become void quickly. In our deals the first half of this rule was worth something and the second half nothing (`docs/lab.md`). In texts for readers the seats have
  one name each: "he plays next", "he plays last".
- **King from king and ten**: it drives out the ace, and the ten becomes the best card. Better than the small one beside it. Without the ten a king or queen only gives points away.
- **An ace early or not at all.** Declarers get rid of the suits in which they miss the ace. In our deals he had none of it in about every second first trick, and in four
  of five from the third trick on. As a first card an ace with others beside it was worse than a small card from a long suit, so an ace that is held back is for a safe trick of your
  partner.
- **What not to lead**: a small card from a suit whose ace you hold (the declarer wins the round cheaply and trumps your ace later; the costliest
  habit in our deals, see `docs/coach.md`; the exception is a suit of five or more, in which he often has nothing and trumps the ace at once); a small card from ten-small into the declarer (it bares your ten); a queen when the declarer plays
  next; a nine for no reason; trump without a reason.
- **Trump leads by defenders** do the declarer's work. People name two exceptions: the declarer is short of trumps and living off ruffs and side aces, or you
  hold so many trumps that he will run out. In our deals a trump was worse in both cases too.
- **Later leads.** The suit your partner can trump while the declarer has to follow: go back to it at once. Otherwise **return your partner's suit** if you have no better
  idea. Every new suit you open is a gift to somebody; ask who. If the declarer trumped or discarded on it, think again: switching is often better. A **quiet** suit is one in which you
  hold only sevens, eights and nines, so nothing of yours can be caught.
- **A suit the declarer is out of: go on or leave it?** "Leave it once ace and ten are gone" and "make him trump" are two halves of one rule, and the question is where he
  sits. *He plays last*: leave it. He sees both cards first and trumps, or throws a loser on it, whichever suits him. *He plays next*: a close call. Go on if a trump
  hurts him more than a loser helps him, above all when your partner is out of the suit as well and can trump higher.
- **If the declarer throws suit B on suit A, he is strong in suit C.** Do not open C for him.
- **Second hand high** when the declarer leads something beatable: take it so that your partner can smear, or make the last player pay. High in the suit, and only as high as
  needed. If you have none of the suit: no jack on an empty trick. Your partner still plays, and if the declarer led a small card, he will probably win it, so put points on it in advance.
- **Smear** (schmieren, buttern, wimmeln): put fulls on a trick your partner is sure to win. Sure means: the declarer has already played, or cannot beat it.
  Holding ace *and* ten of a suit, smear the ace: one point more, and the ten is now the boss. A bare ten whose ace is still out is the
  first to go. Then the ace of a suit the declarer is out of: he would trump it later. A ten whose ace is gone is the best card of its suit, so ask whether it can still win a
  trick itself; it can if the declarer has led the suit himself and has more of it. Keep aces that will win a trick themselves.
- **Do not trump or overtake a trick your partner already owns**, unless you need the lead or can lift it over the declarer.
- **Clear your short suits** when you cannot follow, so that you can trump or smear later. Order of duds: when partner leads, high to low (nine, then eight); when the declarer
  leads, low to high. That is a club convention, not a rule, and no page teaches it.
- **Keep the small card beside a ten or an ace** as long as the ace or the ten of that suit is out. A bare one has to fall on the next small card. If the seven is the last card
  beside it, three points on his trick are cheaper.
- **Count to 60 together.** "Sharp ten" (scharfe Zehn): when only two fulls in one trick can still win, lead the ten and hope partner has the ace.
- **Play for what beats him.** If the game can only be beaten when a certain card lies well, play as if it does.
- **Allowed talk**: none. No signals except the cards themselves.

## 7. Grand

- Four trumps, no more. Side suits run: a long suit from the top (A-10-K-…) is worth more than anything (a "flute", Flöte). Tempo decides: whoever leads first cashes first.
- Declarer: pull jacks only if it helps; keep one jack to get back in; count losers as "tricks times about 14".
- **Defenders lead aces**: "Beim Grand spielt man Ässe oder hält die Fresse." Later the declarer runs his suit and you never get in. No ace: lead your strongest suit to find
  partner's ace.
- **Gegenfarbe** (counter-suit) in Grand: when you cannot follow, the suit you throw first asks for the *other suit of the same color*: throw ♦, you want ♥; throw ♥, you want ♦;
  ♠ asks for ♣, ♣ asks for ♠. A widespread convention; ask whether your table plays it.
- Keep guards in the suit the declarer will run; do not bare a ten.

## 8. Null

- Order A K Q J 10 9 8 7. A suit is watertight if you can always play under: lowest card a 7, second lowest at most a 9, third at most a jack, fourth at most a king; a
  fifth card may be anything. "Sieben, Neun und Bauer steh'n wie eine Mauer."
- A lone 8 dies only if the 7 is led and the other defender has no card of the suit left. From forehand, lead it to the first trick and it is gone.
- Fixed values: a plain Null covers a bid of 23 and no more, a Null hand 35, an open one 46, an open hand 59.
- **Defending**: find the hole. Lead a singleton at once, otherwise the smallest card of your shortest suit. In both cases not the seven: it gets under everything and
  waits until partner is out of the suit. Your partner wants to run out of the suit you attack, so
  throw cards of the declarer's weak suit first, highest first. Return what partner started.
- Null open: pants down ("Hosen runter"). The defenders see everything and may still not talk.

## 9. Keeping the game in your head

Teach these in this order. Each is a small habit, not a feat of memory.

1. **One number: trumps out.** 11 minus my trumps (declarer: with the skat). Say it silently at every trump trick: "four … two … gone."
2. **One sum: one side only.** Defender: our points. Declarer: mine, starting with the skat. Add trick by trick; blocks help: A+10 = 21, A+10+K = 25, 10+10 = 20, A+A = 22,
   A+K+Q = 18, 10+K+Q = 17.
3. **Eight cards: the fulls.** Which of the four aces and four tens are gone? If you know nothing else, know this.
4. **Side suits by sevens**: each side suit has seven cards. One round where all follow leaves four. Two rounds leave one. So a third round is always trumped or
   discarded on by somebody.
5. **Who is out of what.** One tick per player and suit; it is the most valuable information in the game and it is free.
6. **Rebuild the hand.** Ten cards: trumps + suits. When you know trumps and one void, two or three questions finish the picture.

- Sort your hand the same way every time. Look at the first trick a second longer than needed. After the deal, name the declarer's ten cards; that is the best training there is.
- At most tables you may look at the last trick until the next card is played. Counting aloud is not allowed.

## 10. "How you are supposed to play": what the table expects

- Declarer in forehand: trump. With weak trumps and two or three side aces, or with 61 in sight: aces.
- Defender: a single card. Without one, long suit if the declarer plays next, short suit if he plays last. Against a Grand: ace.
- Partner takes the trick for sure: fulls. Partner leads a suit and wins it: you bring it back later.
- You throw away: the short suit, so you get void.
- Declarer shows a void: leave it if he plays last. If he plays next, feed it when he must spend good trumps.
- Last to play and the trick is ours: put points on it. Last to play and it is his: give the smallest card, zero points.
- A card that surprises the table should have a reason you can say in one sentence.

Some of this is taught at every table and showed little or no effect in our simulated deals (`docs/coach.md`, `docs/lab.md`). Nothing measurable: no nine without a plan, keeping ♣J for the end,
short to the friend. One or two wins of a hundred: no queen into the declarer, "B on A, so not C", long to the foe. The simulated players judge layouts with open cards and send no
signals, so this does not refute a convention. Teach these as "this is what your partner expects", never as proven.

## 11. House rules you will meet

None of this is in the International Skat Order, and tournaments play none of it. Every table has its own version and agrees on it before the
first deal: "Spielt ihr mit Kontra, Ramsch und Bock?" Lesson 8 teaches the most common version, which is also what the table of the
trainer plays as "Pub". Checked against pagat.com, German Wikipedia, skat.eu, skatexperte.de and spielanleitung.org in December 2026.

### Kontra and Re

- A defender who thinks that the game will be lost says **Kontra**, and it counts double, won or lost. The declarer may answer **Re**: double
  again. Points needed, trumps and partners stay the same. A lost game costs twice its value anyway, so it costs four times the value with
  Kontra and eight times with Re.
- When: before the defender's own first card (some tables: before the first card of the deal). Re: at once. A declarer in forehand waits a
  moment before leading.
- Who: at many tables only somebody who has bid. Whoever refused 18 with the first word may not double; rearhand may if the auction was past 18
  before the question came round. Other tables let every defender. In code: `kontra: 'bidders' | 'anyone'`.
- Even point: two in three (section 2). Below it Kontra pays, above it Re pays.
- What decides (simulation, `data/lab/kontra.json`, 14,987 deals): the **number of trumps in one hand**. The declarer wins 84 or 85 of 100
  suit games when a defender holds two or three trumps, 61 with four, 31 with five or more; 73 with one and 59 with none (then the partner has
  them). With four trumps an empty side suit makes 52 of 62.
- What does not decide: sure trump tricks (with four trumps 59 with one of them, 63 with two) and aces outside (80, 78, 77 with none, one,
  two). The declarer knows which cards are missing and has bid all the same. How they are split is the news. High cards among four trumps help a
  little: 70 with at most one jack, ace or ten, 56 with three or more.
- The advice in levels 5 and 8: Kontra with five trumps, or with four and an empty suit.
- Against a Grand: two jacks and two aces (43). Two jacks and one ace are even (65), two jacks alone are not enough (76), and with one jack or
  none it is hopeless, even with three aces.
- Listen to the auction, above all against a Grand: played for 18 it is won 96 times out of 100, for 20 to 24 83 times, for 27 to 46 77 times, for 48 or
  more 64 times. At 48 a Kontra breaks even with any hand.
- The word also tells the declarer where the trumps are. What that gives away is too little to measure: 46 of 100 won in silence, 50 after the
  Kontra (188 games, difference 4.3 ± 2.9). A Kontra said by our club player earned 18 ± 4 points if nobody listened and 2 ± 7 with the
  declarer's Re included. The margin is there because of the Re: our players say Kontra below 50 and Re above 75 of 100.
- The partner of whoever said Kontra makes the declarer trump, puts points on that hand's tricks, and gives it the lead.
- Many tables treat a Null like any other game, some allow no Kontra against it. After Re some go on: *Supra* or *Bock*, then *Hirsch*.

### Ramsch

- Everybody has passed, and instead of dealing again the cards are played. Everybody plays alone, only the jacks are trumps, suit is followed as
  always, forehand leads. Whoever has the most card points writes them down as minus, the others write nothing. Two level at the top: both pay.
  Three times 40: nobody.
- The skat stays face down and goes to whoever wins the last trick (other tables: to the loser, or to nobody).
- **Jungfrau** (maiden), a player without a trick: the loser pays double. **Durchmarsch** (march), all ten tricks: plus 120, and nobody pays.
- Certain by arithmetic: up to 40 points you never pay, from 60 on you always do.
- Measured with players who see only their own cards (`data/lab/ramsch-lesson.json`, 3,000 deals): the loser has 67 points on average. 16 of
  100 deals have a maiden, none had a march. Whoever takes the last trick pays in 70 of 100, because it is the fattest one and brings the skat.
  With 41 to 45 points you pay 21 times in 100, with 46 to 50 48, with 51 to 55 74. This run and the table below are from 25 December 2026, before
  the last two improvements of the player, which made it about 7 points per deal better (`docs/ai.md`). Trust the order more than the levels.
- What helps: sevens. What hurts: jacks (none 20 of 100, one 33, two 43), then tens (26, 32, 38). Eights and nines help when there are many:
  with one dud a hand pays 64 times in 100, with three 41, with six 16.
- Maxims, each tried against its opposite in the same positions, in points on the own sheet:

| Maxim | Worth | |
|---|---|---|
| Throw the ace or ten when you cannot follow | +7 | true |
| Keep a dud for the last tricks | +19 | true |
| Lead from a short suit | +3 | true |
| Stay under the trick | +1 early and cheap, +5 later, +17 with a full in it | half true |
| If you must take it, take it with the highest card | +2 as last player, −1 as second | half true: only if nothing that is still out beats it |
| Lead your smallest card first | −4 | wrong |
| Get rid of the jacks early | −5, ♦J −8 | wrong: wait for a higher jack (again −3.9 ± 0.2 in `docs/coach.md`) |
| Take a cheap trick with a jack | −5 | half true, see the rule below |

- One rule for jacks, the same words in lesson, coach and drills (`src/content/said-alike.ts`): the highest jack that is still
  out takes a trick in any case. Let it be an empty one, as long as you keep a small card to get out afterwards. Every other jack waits until a
  higher one falls. None of them may be your last card.
- Measured for a trick of at most four points in a suit you do not have, the jack against the best other card (`data/lab/ramsch-hands.json`, 264
  deals, 209 positions, points on the own sheet). The highest jack with a small card left to get out: 0 ± 3, right in 63 of 100. Without one:
  −23 ± 7, right in 30. A jack with a higher one still out: −11 ± 4 and −16 ± 5. So the small card decides.
- If one player has every trick, somebody has to take one. Even a fat one is cheap against 120.

### Schieberamsch

- Before the first card the skat goes round. Forehand picks it up, looks, and hands two cards on; middlehand does the same with those; the two
  cards the dealer puts down are the skat. Jacks may not be handed on. Whoever hands the skat on without looking ("Ich schiebe") doubles the
  deal, and the next one who does it doubles it again.
- What to hand on: aces and tens, first of all those with no small card beside them, and never the small ones. Measured in 1,080 deals
  (`data/lab/ramsch-hands.json`): whoever simply hands on the two most expensive cards pays in 37 of 100, the computer in 32, whoever does not
  look in 48. Emptying the shortest suit is no better than the two most expensive cards (37). The exception is an ace with
  only its king beside it: handing on both was 7 to 10 points on the sheet better than that ace and another one (one hand, 1,800 deals).
- When to look: count jacks, and suits with an ace or a ten and no small card. With none of these looking makes no measurable difference
  (−10 ± 18 points on the sheet), with one it is worth 22 ± 8, with two 44 ± 8, with three 98 ± 11.
- The later the turn the better: forehand pays in 38 of 100, middlehand in 33, the dealer in 24. A march came up 10 times in 1,080 deals.

### Bock rounds

After certain events (60:60, a lost Kontra, a Grand Hand) every game of the next round counts double, often followed by a round of Ramsch.
Every table has its own list. Explained in lesson 8, not played by the trainer.

## 12. Words

| German | English | Note |
|---|---|---|
| Alleinspieler / Gegenspieler | declarer / defenders | |
| Augen | card points | "eyes" |
| Volle | fulls | aces and tens |
| Bilder | pictures | K, Q, J |
| Luschen | duds | 7, 8, 9 |
| Bube, Bauer, Unter, Wenzel | jack | "der Alte" (the old man) = ♣J |
| Dame/Ober, König, Ass/Daus | queen, king, ace | the printed letters are B D K A |
| Kreuz/Eichel, Pik/Grün, Herz/Rot, Karo/Schellen | clubs/acorns, spades/leaves, hearts, diamonds/bells | |
| Stich, stechen | trick, to trump | |
| bedienen, abwerfen | to follow suit, to discard | |
| blank | bare, singleton; also "void" in "blank in Herz" | |
| Reizen, passen, weg | to bid, to pass, "gone" | |
| drücken | to put two cards into the skat | "to press" |
| Spitzen | matadors | "tips" |
| schmieren, buttern, wimmeln | to smear | to grease, to butter, to teem |
| Schneider, Schwarz | under 31 points, no trick | "tailor", "black" |
| Flöte | a long suit | "flute" |
| Einpassen | everybody passes | |
| Gegenfarbe | the other suit of the same color | |

Everyday German that comes from the card table: *ausgereizt* (maxed out), *aus dem Schneider sein* (to be out of the woods), *mauern* (to stonewall:
to pass with a good hand), *Trumpf ausspielen*, *passen*. The pun in our title: *reizend* means charming, and *reizen* also means to bid. The everyday word is older than the game.

## 13. Sayings

The approved list with literal translation, meaning and situation lives in `src/content/sayings.ts`. Use sayings by id. Do not invent others. Three are coarse and marked so; they are real and common, and the reader is an adult.

## 14. Voice

Second person, plain and exact, dry humor allowed. Short sentences. Say the reason, not only the rule. No exclamation marks, no hype, no "simply", no "let's dive in". Sentence-case headings that state the
point. Numbers with a source word ("exact", "in our simulation of N deals", "players say"). Card names as symbols (♣J). Words of the dictionary get their
German by themselves where they come up first (docs/architecture.md, "German words"); write it by hand, in italics, only for what the dictionary lacks. American spelling (color, defense, favor). "Dud", "full", "smear", "bare", "the skat" are our fixed English terms.
