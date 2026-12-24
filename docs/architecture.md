# Architecture

Reizend is a set of static, self-contained HTML pages: seven lessons and one trainer app. No server, no
account, no framework beyond Preact. Everything that knows about Skat is plain TypeScript without DOM access,
so it runs the same in the page, in a web worker, in tests and in scripts.

```
src/
  engine/     Rules. Cards, tricks, matadors, values, auction, game state, what a player can know.
  ai/         Computer players. Open-card solver, sampling, bidding and discards, worker client.
  coach/      Turns a position plus AI advice into the reasons a club player would give.
  content/    Sayings, glossary, scenarios, annotated games. Data, not markup.
  ui/         Shared look: tokens, cards, hands, tricks, sayings, small widgets.
  lessons/    One file per level, built from the ui kit.
  app/        The trainer: learn, train, play, phrasebook.
scripts/      Build and validation.
lab/          C code for the big simulations; results land in data/.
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

`scripts/build.mjs` bundles every page into one HTML file with inline CSS and JS. The same files serve as a
website (relative links) and as claude.ai artifacts (`--links=artifacts`, absolute links from
`artifacts.json`). Pages are pre-rendered so that the text is there before any script runs.

The AI worker is bundled to a string (`virtual:ai-worker`) and started from a blob URL. If a worker cannot be
started, the same code runs in the page.
