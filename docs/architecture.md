# Architecture

Reizend is a set of static, self-contained HTML pages: seven lessons and one trainer app. No server, no
account, no framework beyond Preact. Everything that knows about Skat is plain TypeScript without DOM access,
so it runs the same in the page, in a web worker, in tests and in scripts.

```text
src/
  engine/     Rules. Cards, tricks, matadors, values, auction, game state, what a player can know.
  ai/         Computer players. Open-card solver, sampling, bidding and discards, worker client.
  coach/      Turns a position plus AI advice into the reasons a club player would give.
  content/    Sayings, glossary, scenarios, annotated games. Data, not markup.
  ui/         Shared look: tokens, cards, hands, tricks, sayings, small widgets.
  lessons/    One file per level, built from the ui kit.
  app/        The trainer: path, puzzles and drills, the table, phrasebook, options.
scripts/      Build, puzzle checker, dealer for three of the drills, benchmarks for the computer players.
lab/          C code for the big simulations; results land in data/lab/ and src/ai/weights.ts.
tests/        Vitest.
```

## Rules of the house

- **Cards are integers** `suit * 8 + rank` (0..31), suits ♦♥♠♣ ascending, ranks `7 8 9 Q K 10 A J` ascending.
  A hand fits in one 32-bit mask. Write cards in content as text (`"CJ SJ HA H10"`) and parse them with
  `parseCards`.
- **Nobody peeks.** Computer players, coach, tracker and drills take a `View` (what one seat may know) and
  derive everything else with `knowledge(view)`. Only the post-mortem may look at a full `GameState`.
- **State is plain data**, changed only through `apply(state, action)`. A deal is reproducible from its number.
- **Content is checked by machine.** Every scenario and annotated game is replayed through the engine, and the
  recommended card is compared with the solver, in `tests/`.
- **Scoring and wording follow the International Skat Order** (ISkO, 2018 edition with the 2022 change). House
  rules such as Kontra and Ramsch are taught as house rules.

## Pages and links

`scripts/build.ts` bundles every page into one HTML file with inline CSS and JS. The same files serve as a
website (relative links) and as claude.ai artifacts (`--links=artifacts`, absolute links from
`artifacts.json`). Pages are pre-rendered so that the text is there before any script runs.

The AI worker is bundled to a string (`virtual:ai-worker`) and started from a blob URL. If a worker cannot be
started, the same code runs in the page.

`artifacts.json` holds the addresses of the claude.ai copies. They are private to their owner, so the links in such a build work only for
people the pages were shared with. Everybody else uses `npm run build`.

## Progress

`src/app/progress.ts` keeps one document per learner: what is solved, what went wrong, drill records, deals, settings. It lives in
localStorage. Inside a claude.ai artifact it is also stored in the page's private per-person storage. Two devices are *joined*, never
overwritten: every entry carries its time, the later one wins, and a clean slate drops whatever is older. The app has to work with no store at
all.

## The table

`src/app/play/table.ts` is a full game without a picture: a starting position plus a log of actions, so any earlier moment can be rebuilt and
taken back. It paces the two computer players, collects the coach's opinion in the background and hands out plain data; `TableView.tsx` draws it.
Whatever makes running work obsolete (a card, a take-back, a new deal) raises a counter, and everybody who comes back from an `await` checks it.

Two choices follow the learner until they are made by hand (`strengthOf`, `skipsAuction` in `learn-next.ts`): before level 2 the coach bids,
puts two cards away and names the game, and before level 3 the two others play like beginners.

## Drills that are dealt in advance

Three drills ask for one card: `first-lead`, `smear-or-save` and `lead-no-trump`. Which lead is better takes a thousand imagined layouts to find out.
A phone would need many seconds for that, and with fewer layouts the answer changes from one count to the next. So `scripts/deal-drills.ts` deals and
counts the questions once. It keeps those with a clear answer that a rule of the coach leads to, and writes them to `data/drills/`, one line each. The
same file says how many answers changed when every question was counted a second time.

In the app everything comes from that line: the number on a card, the verdict, and the best card the coach talks about (`gen/cards.ts`,
`opinion.ts`). They cannot contradict each other. `tests/drills-one-card.test.ts` goes through every question with every card. If it says after a change
in `src/coach` that a question is no longer fair, delete its line, or deal new ones.

## Inside claude.ai

Three things light up only there and are absent everywhere else: the German voice of the platform (`ui/speak.tsx`, otherwise the browser's own
voice), free questions about a position (`app/ask.tsx`) and the shared progress. Each asks for its capability once and copes with a no.

## Adding content

- **A puzzle**: add it to `src/content/scenarios/<level>.ts` (the format is explained in `src/content/scenario.ts`), then run
  `node scripts/check-scenarios.ts <level>`. The checker replays the position, solves it over many layouts of the hidden cards and complains
  if the recommended card is not the best one or a card worth mentioning has no text.
- **An annotated game**: `src/content/games/`, format in `src/content/walkthrough.ts`. The tests replay every card.
- **A saying**: `src/content/sayings.ts`. German as it is really said, a literal translation, what is meant, and the occasions on which a
  computer player may say it.
- **A drill**: a generator in `src/app/drills/gen/`, a screen in `src/app/drills/screens/`, and an entry each in `info.ts` and `index.tsx`.
- **More questions about one card**: `node scripts/deal-drills.ts`, explained at the top of the file.
- **A rule for the coach**: see `docs/coach.md`.
