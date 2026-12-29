# Architecture

Reizend is a set of static, self-contained HTML pages: eight lessons and one trainer app that has all lessons inside. No server, no account, no
framework beyond Vue. Everything that knows about Skat is plain TypeScript without DOM access, so it runs the same in the page, in a web
worker, in tests and in scripts.

```text
src/
  engine/     Rules. Cards, tricks, matadors, values, auction, house rules, game state, what a player can know.
  ai/         Computer players. Open-card solver, sampling, bidding and discards, Kontra, Ramsch, worker client.
  coach/      Turns a position plus AI advice into the reasons a club player would give.
  content/    Levels, sayings, words, glossary, puzzles, annotated games. Data, not markup.
  ui/         Shared look: tokens, cards, hands, tricks, sayings, German words, widgets of the lessons.
  lessons/    One file per level, built from the ui kit.
  app/        The trainer: path, puzzles and exercises, the table, phrasebook, options.
scripts/      Build, checks, puzzle checker, dealer for three of the exercises, benchmarks for the computer players.
lab/          C code for the big simulations; results land in data/lab/ and src/ai/weights.ts.
tests/        Vitest; tests/properties/ with generated cases, tests/browser/ with Playwright.
```

The three projects of `tsconfig.*.json` keep this honest: `pure` (engine, ai, coach, content) is compiled without the DOM, `app` with it, `node` is
for scripts and tests.

## Rules of the house

- **Cards are integers** `suit * 8 + rank` (0..31), suits ♦♥♠♣ ascending, ranks `7 8 9 Q K 10 A J` ascending. A hand fits in one 32-bit mask. Write
  cards in content as text (`"CJ SJ HA H10"`) and parse them with `parseCards`.
- **Nobody peeks.** Computer players, coach, tracker and exercises take a `View` (what one seat may know) and derive everything else with
  `knowledge(view)`. Only the review after the deal may look at a full `GameState`.
- **State is plain data**, changed only through `apply(state, action)`. A deal is reproducible from its number.
- **Content is checked by machine.** Every puzzle and annotated game is replayed through the engine, and the recommended card is compared with the
  solver, in `tests/`.
- **Scoring and wording follow the International Skat Order** (ISkO, 2018 edition with the 2022 change). What only pubs play lives in one file,
  `engine/house.ts`, and is off unless a game was started with it: `HouseRules` says who may say Kontra and what happens when everybody passes.

## Pages and links

`scripts/build.ts` bundles every page into one HTML file with inline CSS and JS. The same files serve as a website (relative links) and as claude.ai
artifacts (`--links=artifacts`, absolute links from `artifacts.json`). Pages are pre-rendered so that the text is there before any script runs. A
content security policy in each file allows its own script and nothing from anywhere else.

The AI worker is bundled to a string (`virtual:ai-worker`) and started from a blob URL. If a worker cannot be started, the same code runs in the
page.

`artifacts.json` holds the addresses of the claude.ai copies. They are private to their owner, so the links in such a build work only for people the
pages were shared with. Everybody else uses `npm run build`.

Inside the trainer the address after the `#` decides what is on the screen (`shell-route.ts`): `#path`, `#train-pik`, `#puzzle-…`, `#drill-…`,
`#lesson-grand-null`, `#play-ramsch`. The back button of the phone works everywhere, and every screen can be linked to. Some addresses ask for something in
passing: `#play-null` for certain cards, `#lesson-grand-null` for a section, `#read-grand` to note that a lesson has been read. That is done once, and
then the plain address takes its place, so that a reload or a bookmark does not ask again.

## Components

The pages are Vue 3, written in TSX. There are no single-file components: the types reach into the markup, and oxlint, oxfmt, knip and TypeScript 7 read all of it.
Their checker (Vue-tsc) does not run with TypeScript 7 yet.

- A component that remembers nothing is a function that returns markup. What it gets between its tags is `slots.default?.()`.
- Everything else is `component((props) => { …; return () => <p>…</p> }, ['seed', 'step'])` from `ui/component.ts`. The outer function runs once, the
  inner one draws. The list names the props, because Vue has to know them at run time; the compiler complains if one is missing.
- State is a `shallowRef`, and it is replaced, never changed inside. `props.x` read in the outer function is the first value for ever: read it while
  drawing, or in a `computed`.
- `whenDrawn([…], run)` is for what needs the page: focus, scrolling, storage, timers. It does not run while a page is rendered ahead of time.
- What many components need, such as the letters on the cards, is `shared(…)` from `ui/shared.ts`: `use()` while drawing, `follow()` for a `computed`,
  `share()` or `<X.Share value>` to say something else from here on inwards.
- Attributes have the names of HTML (`tabindex`, `colspan`), listeners those of Vue (`onKeydown`).

`ui/jsx-runtime.ts` stands between TSX and Vue, because Vue's own version writes "false" on the page for a lone `{seen && <Tick />}`.

## A lesson in two places

A lesson is a component. It asks `Where` (`lessons/place.ts`) for every address it needs: other lessons, its own sections, screens of the trainer. On a
page of its own the answers are links between files, inside the trainer (`app/lesson.tsx`) they are screens. There a lesson also gets a head
with a list of its sections, and the section being read is written down as a bookmark. Each lesson is a separate module that runs when it is first
opened, because it replays its annotated game while loading.

## German words

No English word of the game stands on a page without its German. There is one tool for each kind of text:

- `<Both en="Take back" de="zurück" />` for everything that is a name: buttons, headings, labels. Both languages are always there. What occurs in several
  places is in `content/labels.ts` and drawn with `<Label>`, `<Count>` or `<Nth>`. Levels, exercises, puzzles and games have a `titleDe` next to their `title`.
- `<Scope>` for what is read in one go, such as a section, a puzzle or one step of a game. Inside it every word of the dictionary (`content/words.ts`)
  carries its German where it comes up first. Which text gets it is settled while drawing from top to bottom, so the server and the browser agree. What is
  drawn later comes in any order, and then the new texts are asked once more from top to bottom (`settle` in `ui/gloss.tsx`). A label or a phrase that
  the author has written in German counts as said. With `page` set to a new value a scope starts afresh.
- `<LongText>` around a whole lesson, so that it can still be read. A word from an earlier level has its German once on the page, a word of this level once in
  every section, whatever scopes there are inside. What is folded away in a `<details>` counts only for itself: nobody has to open it to learn a word.
- `return glossed(<div>…</div>)` at the end of a component, because a scope does not look into components. Strings from data go through `rich()`.
- `<Plain>` for text that is better off without: a word in another sense, or a list that brings its own translation.

German never tears a phrase apart. It stands right behind a noun ("the trick *Stich* is yours"), but not where the noun goes on ("the ace of hearts", "trick 5").
A verb gets it behind its whole phrase and only where that ends ("a small card to follow with *bedienen*."). Where there is no such place it is left to the next
sentence, or left out (`place` in `content/find-words.ts`).

The dictionary finds words by what stands beside them: "trumps" is *Trümpfe* after "three" and *sticht* after "the declarer". A new sentence can bring a sense
nobody has thought of. Then sharpen the form in `words.ts`, or change the sentence, and add it to the cases in `tests/words.test.ts`. The same entries, sorted by
their `level`, are the list of new words at the end of each lesson.

Readers can switch the words in the texts off; labels stay as they are. Three kinds of tests watch over all this: `tests/german-*.test.tsx` read every lesson,
puzzle, game, exercise and screen and name each word and each button without German, `tests/german-labels.test.ts` wants one German wording per English label, and
the browser tests look again after every answer.

## Progress

`app/progress.ts` keeps one document per learner: what is solved, what went wrong, exercise records, deals, bookmarks, settings. It lives in
localStorage. Inside a claude.ai artifact it is also stored in the page's private per-person storage. Two devices are *joined*, never overwritten:
every entry carries its time, the later one wins, and a clean slate drops whatever is older. What comes back from a store is checked field by field
before anybody uses it. The app has to work with no store at all.

## The table

`app/play/table.ts` is a full game without a picture: a starting position plus a log of actions, so any earlier moment can be rebuilt and taken back. It
paces the two computer players, collects the coach's opinion in the background and hands out plain data. Whatever makes running work obsolete (a
card, a take-back, a new deal) raises a counter, and everybody who comes back from an `await` checks it.

| Module | What it does |
|---|---|
| `table.ts`, `state.ts` | the running deal and what can be derived from it |
| `dealing.ts`, `deal-number.ts` | cards for a wish ("I want to play a Null"), and the number that brings a deal back |
| `regulars.ts`, `talk.ts`, `people.ts` | Renate and Jupp: when they act, and what they say about it |
| `judge.ts`, `review.ts` | the coach's opinion in the background, and the verdict on what was played |
| `saved.ts`, `store.ts` | the table on this device: read strictly, since a broken entry must not stop the next deal, and handed over between windows |
| `balance.ts` | what the history of all deals says about the learner |
| `moment.ts` | what is asked of the learner right now, as plain data: the task, the prompt, the bubbles |
| `TableView.tsx`, `Running.tsx` | which screen is shown, and the picture of a running deal |
| `Setup.tsx`, `Panels.tsx`, `Coach.tsx`, `Result.tsx` … | the sheets and screens around it |

Two choices follow the learner until they are made by hand (`strengthOf`, `skipsAuction` in `learn-next.ts`): before level 2 the coach bids, puts two
cards away and names the game, and before level 3 the two others play like beginners.

## Small screens

The phone comes first. Sizes that depend on the screen are in few places: `app/play/sizes.css` for the table (short phones, phones on their side, tablets,
wide screens), and container queries for cards, which take their width from the room they have. `tests/browser/misfits.ts` is the referee: on every
screen it looks for text under 12 px, things to tap with less than 40 px of free room, cards of which too little shows, and anything that
sticks out.

## Exercises know the answer before they ask

Every generator in `app/drills/gen/` keeps only questions with a clear answer that fits the step, so nobody meets a doubtful case, not even in the first
question. For bids, a Kontra and a Ramsch the computer player needs a few milliseconds and judges while the question is being made. Only "What to put
away" still waits for him.

Three exercises ask for one card of a normal game: `first-lead`, `smear-or-save` and `lead-no-trump`. Which lead is better takes a thousand imagined
layouts to find out. A phone would need many seconds for that, and with fewer layouts the answer changes from one count to the next. So
`scripts/deal-drills.ts` deals and counts these questions once. It keeps those with a clear answer that a rule of the coach leads to, and writes them to
`data/drills/`, one line each. The same file says how many answers changed when every question was counted a second time. When a stack has been gone
through, its questions come back in other suits: trumps stay, the side suits change places.

In the app everything comes from that line: the number on a card, the verdict, and the best card the coach talks about (`gen/cards.ts`,
`opinion.ts`). They cannot contradict each other. `tests/drills-one-card.test.ts` goes through every question with every card. If it says after a change
in `src/coach` that a question is no longer fair, delete its line, or deal new ones.

## Inside claude.ai

Three things light up only there and are absent everywhere else: the German voice of the platform (`ui/speak.tsx`, otherwise the browser's own voice),
free questions about a position (`app/ask.tsx`) and the shared progress. Each asks for its capability once and copes with a no.

## Adding content

- **A puzzle**: add it to `src/content/scenarios/<level>.ts` (the format is explained in `src/content/scenario.ts`), then run
  `node scripts/check-scenarios.ts <level>`. The checker replays the position, solves it over many layouts of the hidden cards and complains if the
  recommended card is not the best one or a card worth mentioning has no text.
- **An annotated game**: `src/content/games/`, format in `src/content/walkthrough.ts`. The tests replay every card.
- **A saying**: `src/content/sayings.ts`. German as it is really said, a literal translation, what is meant, and the occasions on which a computer
  player may say it.
- **A word**: `src/content/words.ts`, with the forms in which it comes up in the texts.
- **An exercise**: a generator in `src/app/drills/gen/`, a screen in `src/app/drills/screens/`, and an entry in `src/app/drills/info.ts` and
  `index.tsx`.
- **More questions about one card**: `node scripts/deal-drills.ts`, explained at the top of the file.
- **A rule for the coach**: see [coach.md](coach.md).
