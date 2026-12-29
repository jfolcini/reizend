# Tests

A learner believes what this program says. So the tests ask three questions: are the rules right, is what the coach and the
lessons say true, and does the table survive whatever people and browsers do to it?

## The kinds of tests

| Kind | Where | What it guards | Command |
|---|---|---|---|
| Examples | `tests/*.test.ts` | Rules with a source, every puzzle and annotated game, the sentences of the coach, screens | `npm test` |
| Properties | `tests/properties` | Sentences that are true for every deal, tried on random ones | `npm test`, with many more deals `npm run test:long` |
| The table as a machine | `tests/properties/table*.test.ts` | Races: slow, dead and contradicting players, take back, reload | the same |
| Fuzzing | `tests/fuzz` | What comes in from outside: stored, typed or linked | `npm run test:fuzz` |
| Mutation tests | `stryker.config.mjs` | The tests: does one of them notice if the code changes? | `npm run test:mutation` |
| Coverage | `vitest.config.ts` | Code that no test runs at all | `npm run test:coverage` |
| Browser tests | `tests/browser` | The built pages in real browsers, keyboard and accessibility | `npm run test:browser` |
| C of the lab | `lab/test_*.c`, `lab/test_programs.sh` | The programs behind the numbers, with sanitizers; one thread or four, the result is the same | `lab/run.sh check` |
| Python of the lab | `lab/tests` | The fits find what was put in; C, Python and TypeScript agree on a hand | `.venv/bin/poe test` |

`npm test` runs with every push. The long properties, the fuzzer, the mutation tests and the coverage run once a week
(`.github/workflows/weekly.yml`).

How long they take depends on the machine. On two cores the whole suite, about 1,700 tests, takes five minutes, and twelve with coverage; the
lesson about open cards alone takes almost three of those, because its solver works with every step counted. In the whole suite there are
172 properties, which try 32,565 values. Twenty times as many take six minutes, and the fuzzer takes two for each of its seven targets.

## Properties

Each property is one sentence, and the sentence is the name of the test: "a deal at the table comes to its end, and the sheet
says what somebody with pencil and paper would have written". [fast-check](https://fast-check.dev) tries it on random deals and
makes the example small if it is wrong.

- **Deals are stories.** A shuffled deck and a list of numbers, each of which picks one of the things that may be done at that
  moment (`tests/properties/arbitraries.ts`). 0 is always the plainest one, so what goes wrong shrinks to a short story that the
  rules allow. A test looks whether the random deals contain everything the rules talk about.
- **The rules are written a second time.** `rulebook.ts` says what may be done, `pencil.ts` works out the score from the cards
  that were dealt and what was said and played, `bruteforce.ts` tries every way to play an ending. None of them looks at how the
  program does it, and both have to agree.
- **Nobody peeks.** The same story is told twice with other cards in the hands that one player cannot see. Everything that player
  says or does has to be the same.

### When a property fails

The message ends with a command that goes straight to the smallest example:

```text
Again: PROPERTY_SEED=32 PROPERTY_PATH=8:5:6 npx vitest run tests/properties/table-deals.test.ts -t "goes on in the same way"
```

A push is always judged by the same deals (seed 32). `PROPERTY_TIMES=20` tries twenty times as many with a new seed; that is
what `npm run test:long` does. If one of those fails, keep the example: `examples` in the property is tried first in every run.

### The table as a state machine

`tests/properties/table.test.ts` lets random evenings happen: deals, words and cards, allowed or not, take back, rewind, again,
another chair, leave, another tab, reload, other wishes and house rules, and in between the answers of the players, late, in any
order, different from the last time, or never. `room.ts` holds the clock and the open questions and looks after every step for
what must never be: a card out of nowhere, a deal that counts twice, a regular who has changed their mind, a table where
everybody waits for everybody else.

Two kinds of evenings are needed. In a restless one hardly anybody waits for anybody, and races are found; in the other one deals
are played to the end. Each has only a few kinds of events, because those meet more often then. In `table-pace.test.ts` the
scheduler of fast-check decides whose thoughts are finished next, and every deal has to end the same way.

## Fuzzing

`tests/fuzz/targets.ts` says for each input from outside what has to be true for any text at all: the stored progress, the stored
table, addresses, deal numbers, cards, the actions of annotated games, and the markup of texts. [Jazzer.js](https://github.com/CodeIntelligenceTesting/jazzer.js)
changes the texts and keeps those that reach new code.

```sh
npm run test:fuzz                          # two minutes for each target
npm run test:fuzz -- --seconds=20 markup   # one of them, for a moment
npm run test:fuzz -- --keep                # adds what reaches a new branch to tests/fuzz/corpus
```

A text that breaks a promise is written to `reports/fuzz/<target>/crash-…`. Put it into `tests/fuzz/corpus/<target>` under a name
that says what is wrong with it. Every normal test run reads the corpus again (`tests/fuzz.test.ts`).

## Mutation tests

[Stryker](https://stryker-mutator.io) changes the code in small ways, a `<` to a `<=`, a sentence to nothing, a condition to `true`,
and looks whether a test fails. A change that nobody notices is a *survivor*. It is no bug, but a question: is this line of any
use, and if so, why has no test an opinion on it?

```sh
npm run test:mutation                                      # the rules and the state of the table: hours
npm run test:mutation -- --mutate "$(node scripts/mutate-in-turn.ts)"   # what the weekly job does: a fifth of it, in turn
npm run test:mutation -- --mutate src/engine/value.ts      # one file
npm run test:mutation -- --mutate src/engine/house.ts:40-83 --testFiles tests/rules.test.ts,tests/engine-house.test.ts
```

The report is in `reports/mutation/index.html`. Tables and names that are built once when a module is loaded are left out; each of
those mutants would need the whole suite again in a new process.

State of 25 December 2026, for the files whose survivors have been read. The rest of the engine (`knowledge.ts`, `cards.ts`) is in the
configuration, but nobody has read its survivors yet.

| File | Mutants | Noticed | Left, all of them harmless |
|---|---:|---:|---:|
| `src/engine/value.ts` | 214 | 100 % | 0 |
| `src/engine/house.ts` | 142 | 98.6 % | 2 |
| `src/engine/game.ts` | 542 | 98.3 % | 9 |
| `src/engine/bidding.ts` | 181 | 97.8 % | 4 |
| `src/app/play/state.ts` | 368 | 97.3 % | 10 |
| `src/engine/rules.ts` | 140 | 95.7 % | 6 |

Before the survivors had been read, `bidding.ts` stood at 87.3 %, `game.ts` at 88.9 % and `state.ts` at 82.9 %.

These are Stryker's own mutants. For `game.ts` Stryker has tried them itself, with the tests of the weekly job, and that took 26 minutes on two
cores. For the other files a script outside of this repository has done it, which keeps all of them in one process and gives each property a
tenth of its values. After five weeks the weekly job will have been through all files.

### Survivors that are harmless

- `a.strength > b.strength` as `>=`: no card meets itself in a trick.
- `game < 4 && suit === game` without the first half: no suit has a number above 3.
- `if (ja && jb)` as `||`, where the line before has returned if the two differ.
- The last step of the shuffle, in which a card changes places with itself.
- `!deal || !game` as `&&`: the cards and the deal they belong to are there together or not at all.
- Questions for `null` that only the compiler asks. While the skat goes round it is always somebody's turn, and an open hand has a declarer.

## Coverage

`npm run test:coverage` writes a report to `coverage/index.html` and fails if a folder falls below its threshold in
`vitest.config.ts`. The thresholds stand just under what is reached today. They say that nothing has been left out by accident, and
nothing about whether a test would notice a mistake; that is what the mutation tests are for.

| Folder | Statements | Branches |
|---|---:|---:|
| `src/engine` | 99.4 % | 98.2 % |
| `src/ai` | 98.2 % | 96.4 % |
| `src/content` | 98.2 % | 93.7 % |
| `src/coach` | 96.8 % | 94.6 % |
| `src/lessons` | 92.0 % | 71.4 % |
| `src/app/drills` | 86.1 % | 72.2 % |
| `src/ui` | 84.4 % | 65.5 % |
| `src/app/play` | 82.9 % | 79.2 % |
| `src/app`, the rest | 75.6 % | 71.6 % |
| All | 89.8 % | 83.0 % |

Measured on 25 December 2026. Screens stand lower because these tests draw them and press no buttons. The browser tests do, and they
are not counted here.

## What the tests have found so far

Properties:

- A refused jack in Null was explained with "a jack is a trump".
- Forehand, left alone after two passes, could name any number and got the game for 18.
- A declarer could announce a Ramsch, and the score was no number any more.
- Whoever had exchanged cards last before a Ramsch was not told which two cards lie in the skat.
- What an open hand of the declarer shows about the others was not used by the memory aid.
- A remark of a regular gave away that your partner still had a trump. It took 3,369 deals to find it.
- Two devices with changes from the same moment never agreed on one history, and a setting chosen on one of them was undone when
  the other did anything later.
- An asterisk without a partner swallowed text.

The first runs with twenty times as many values and new seeds found three more, which the hundred values of every push had missed:

- The computer player expected 121 points from a Ramsch in which it takes every trick, and there are 120. Its average in a suit game
  could be 120.00000000000003, because the shares of the layouts do not add up to the last digit.
- A finished deal in the store with a saying that a later version no longer has could not be drawn, and the cards were put away.

The table as a machine:

- An abandoned deal went on asking the regulars about its cards, and their answers counted for the next deal.
- An answer for the last deal could be laid into a puzzle.
- A regular who was asked twice, because the learner had taken something back, gave two answers, and the later one counted.
- While it was their turn, the learner could give up for a declarer across the table.
- A regular who took too long to bid lost their temperament.

Fuzzing: `kontra __proto__` in an annotated game was a seat, because the word was looked up in an object.

Mutation tests: no wrong line, but places where the tests of the rules would not have noticed one. The number of a deal was not tied
to its cards, no game was worth exactly what had been bid, and nobody had read the reasons that are given for a result, nor what is said
to somebody who puts away three cards or gives up too late (`tests/game.test.ts` reads all of it now).

## What is not tested

- The set of mixed puzzles and the last answer to a puzzle have properties for a damaged store, but no fuzz target.
- The C programs in `lab` have tests and sanitizers, but no fuzzer yet.
- `lab/tables.py` has no test of its own, because it needs the results of a whole run. Only the tables that come out of it are compared with `docs/lab.md`.
- The mutation tests know the engine and the state of the table, not the coach and not the players.
