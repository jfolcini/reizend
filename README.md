# Reizend

[![CI](https://github.com/jfolcini/reizend/actions/workflows/ci.yml/badge.svg)](https://github.com/jfolcini/reizend/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-00696f.svg)](LICENSE)

**Learn Skat in English, the way your German friends actually play it.**

*Reizend* means charming, and *reizen* also means to bid, which is where Skat starts and where most people who learn it in English give
up. This is a course in eight levels and a trainer with puzzles, exercises, annotated games and two computer opponents, for people who want
to sit down at a German table and know what they are supposed to play, what everybody is muttering, and why.

<p>
  <img src="docs/img/trainer.png" width="200" alt="Start screen of the trainer: the eight levels as beer mats, every exercise a stroke">
  <img src="docs/img/table.png" width="200" alt="A deal against Renate and Jupp: hearts are trumps, a memory aid counts trumps and points">
  <img src="docs/img/coach.png" width="200" alt="The coach: what to have in mind, the card, the saying that goes with it, and how a player gets there">
  <img src="docs/img/lesson.png" width="200" alt="Lesson 3: would you play this hand alone? The count that regulars do in their heads">
</p>

## The course

The levels climb the way the games do.

| | Level | You can do afterwards |
|---|---|---|
| ♦ | **Karo**: the basics | follow a game, take tricks legally, know who won |
| ♥ | **Herz**: bidding | say "achtzehn", know what it commits you to, work out any game value |
| ♠ | **Pik**: your hand and the skat | tell a game from a trap, put the right two cards away |
| ♣ | **Kreuz**: playing alone | make a plan for 61 before the first card and bring it home |
| K | **Kontra**: defending together | lead, smear and discard the way your partner expects |
| G | **Grand**: Grand and Null | recognize the two special games, play them and break them |
| O | **Ouvert**: reading the table | work out who holds what from bids, tricks and discards |
| R | **Ramsch**: the rules of the pub | say Kontra and Re when it pays, and let somebody else lose the Ramsch |

Every level has the same parts: things to try on the page, "how a player thinks" at a real decision, one habit that keeps the state of
the game in your head, the sayings that belong to the situation (German, literal, meant), a whole game with comments, a beer
mat with everything that matters, and a quiz.

**German as you go.** Every button, heading and label is there in both languages, and in the texts the German word stands beside the
English one where it comes up first: "the trick *Stich*", "put away *drücken*". One switch hides the words in the texts once you know them.

## The trainer

- **Path**: eight beer mats. Every lesson, game, exercise and puzzle you finish is a stroke on the mat. The lessons are inside the
  trainer and remember where you stopped reading.
- **Puzzles**: positions with a question. Every answer is explained, not only the right one. Any puzzle can be played on from there.
- **Exercises**: endless and quick, one skill each. Who takes the trick, how high may I bid, how many trumps are out, who is void in what,
  which cards are left, Kontra or not.
- **Play**: Renate bids only what is there, Jupp bids what might still come. New to bidding? Skip the auction, and the coach does it for you.
  It also explains bids, discards and cards while you play. A memory aid shows or tests what you should be keeping in mind, and after the deal
  you see the moments that decided it. Ask for the cards you want to practice: alone, as a defender, a Grand, a Null, a hand that asks for a
  Kontra, a Ramsch.
- **By the book or as in the pub**: tournament rules, or with Kontra and Re, Ramsch when everybody passes, and pushing the skat around.
  What your friends have agreed on can be set.
- **Phrases**: sayings, words, spoken numbers and the sentences for one evening, with sound.

It is made for a phone first, from 360 × 640 upwards, upright or on its side, and works with a keyboard and a screen reader. Everything runs in
the browser. No account, no server, no tracking.

## Run it

```bash
npm ci
npm run dev        # builds on every request
npm run build      # dist/*.html, one self-contained file per page
```

The built files work from a web server, from GitHub Pages (Actions → Pages → Run workflow) and from a USB stick.

## How do we know what is right?

Skat is full of rules of thumb. The course teaches them, because your partner will expect them, and says which ones hold up. Three sources:

- **The rules** follow the International Skat Order (ISkO). Kontra, Re and Ramsch are taught as what they are: rules of the pub.
- **The solver** plays any deal perfectly with open cards. It checks every puzzle and every annotated game.
- **The lab** lets three simulated players, who do not see each other's cards, play thousands of deals and counts.

Some of what came out ([all of it, with methods and error bars](docs/lab.md)):

| Players say | The simulation says |
|---|---|
| From 8½ points a hand is a game (Kinback's count) | 8½ is the edge: exactly 8½ won 61%, exactly 9 won 81% |
| Trumps are the soul of the game | Yes. Drawing trumps first won 10 ± 3 more games in 100 than cashing side aces first |
| As a defender, never lead trumps | Yes. It cost 7 ± 3 games in 100 |
| Put a lonely ten into the skat | Yes. 8 ± 3 more games in 100 |
| 70% of lost games are lost from middlehand | No. 30%, about as many as middlehand plays |
| Long suit to the enemy, short suit to the friend | No measurable difference, but your partner reads it |

The players in the simulation are not people. Levels are softer than differences, and conventions that tell your partner something cannot show up
in a test where nobody listens. The lessons say so where it matters.

## How the computer plays

Renate and Jupp know what you would know in their chair: their cards, the bids, the tricks. They deal the unseen cards at random many times, in ways
that fit everything they have seen, solve each layout and take the card that wins most often. The coach takes the same advice and
translates it into the reasons a club player would give. Details, strength and limits: [docs/ai.md](docs/ai.md), [docs/coach.md](docs/coach.md).

## Checks

`npm run check` is everything a push has to pass, and CI runs the same list:

- **Code:** Biome, TypeScript in its strictest setting, oxlint with types, knip for dead code, jscpd for copied code.
- **Tests:** about 1,500 with Vitest. Property tests (fast-check) play random deals against the rules, the solver checks every puzzle and every
  annotated game, and nobody at the table can see a card that is hidden from him.
- **Pages:** every screen, exercise and puzzle and whole deals in a browser the size of a phone, with axe for accessibility.
- **Every week:** Safari's and Firefox's engines, fuzzing (Jazzer.js), mutation tests (Stryker), known security holes.
- **Supply chain:** exact versions with checksums, no install scripts, a week of patience before anything new. Workflows can only read,
  actions are fixed to commits, and the built pages may not talk to anybody.

What guards what, and what to do when it is red: [docs/tooling.md](docs/tooling.md), [docs/testing.md](docs/testing.md).

## Where things are

```text
src/engine/     rules: cards, tricks, values, auction, scoring, and what one seat may know
src/ai/         computer players: solver, sampling, bidding and discards, worker
src/coach/      from advice to reasons
src/content/    sayings, glossary, puzzles, annotated games: data, not markup
src/lessons/    one file per level
src/app/        the trainer
src/ui/         the look: deck, table, widgets, German words
lab/            C programs for the simulations, results in data/lab/
tests/          unit, property and browser tests, with a replay and a solver check of all content
docs/           architecture, knowledge base, lab report, AI, coach, tests, tools
```

## Contributing

Corrections from people who have played Skat all their lives are the most welcome thing. If a sentence sounds wrong to a German ear, a rule is
taught differently at your table, or a puzzle has a better answer, open an issue. Content lives in plain data files; [docs/knowledge.md](docs/knowledge.md)
is what all of it has to agree with, and the tests replay every card.

## Sources

- [Internationale Skatordnung 2018](https://dskv.de/app/uploads/sites/50/2020/08/Internationale-Skatordnung-2018.pdf) and the teaching slides of the
  [Deutscher Skatverband](https://dskv.de/app/uploads/2020/11/Skatschule-PP-2019.pdf)
- [Pagat](https://www.pagat.com/schafkopf/skat.html), the best rules page in English
- [Mein Skat-Kompendium](https://skatclub-alter-peter.de/onewebmedia/Skatkompendium/Mein%20Skat-Kompendium-1.pdf) (Skatclub Alter Peter),
  [skat-spiel.de](https://www.skat-spiel.de/skat-strategie-trainer.html), [skat1x1.de](https://www.skat1x1.de/school/reizen.html),
  [Skatschule Kiepenkerle](https://skatschule-kiepenkerle.de/der-2-stich) on bidding and play
- Sayings: [Danziger Buben](https://www.danzigerbuben.de/links-recht-s/), skatspiel.de (its page of sayings is gone by now) and several forums

All texts, drawings and code are our own.

## License

Code and texts: [MIT](LICENSE). Fonts: Fira Sans and Grenze Gotisch, SIL Open Font License 1.1.
