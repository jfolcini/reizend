# Contributing

You do not have to program to help. If a sentence sounds wrong to a German ear, a rule is taught differently at your table, or a puzzle has a better answer:
open an issue and say where. If you want to change something yourself, this page is for you.

## Set up

You need Node.js 24 (the exact version is in `.node-version`).

```bash
npm ci              # packages; none of them runs code while it is installed
npm run dev         # http://localhost:5173, builds the page anew on every request
npm test            # the tests, a few minutes
```

For the complete check you also need Chrome, gcc and clang:

```bash
npm run setup       # tools that are no npm packages, all inside this folder
npm run check       # everything GitHub will check
npm run fix         # repairs format and lint of TypeScript and CSS; the hooks repair the rest
```

`npm run check code` is the quick part, `npm run check test` runs the tests and looks at the finished pages. What each tool wants, and what to do when it complains, is in
[docs/tooling.md](docs/tooling.md); what kinds of tests there are, and how to repeat a failure, in [docs/testing.md](docs/testing.md).

With `.venv/bin/prek install` git runs the quick parts by itself before a commit and a push, and looks at the first line of the message.
`.venv/bin/prek uninstall` takes that back. `just setup` does all of the above in one go, and `just` alone lists the other short names.

## Before you write code

[docs/architecture.md](docs/architecture.md) shows what lives where. The short version:

- Rules in `src/engine`, players in `src/ai`, reasons in `src/coach`, texts and puzzles in `src/content`, the look in `src/ui`, and on top of all that the lessons and
  the trainer. Imports go only downwards, and the linter knows the direction.
- Nobody peeks: players, coach and exercises see what one seat may know, never the whole deal.
- Small functions and plain data. A comment says why something is the way it is. No `any`, no cast that hides a problem.
- Every behavior has a test that fails without it. If a rule holds for every deal, write a property (`tests/properties/`) instead of an example.

## Adding something

The formats are explained at the top of the files; a neighbor is the best template.

- **A puzzle** goes into `src/content/scenarios/<level>.ts`. Give a complete deal, the way to the question, and a reason for every option, the wrong ones included. Then
  `node scripts/check-scenarios.ts <id>` deals the hidden cards again and again and says whether the best answer really is the best.
- **An annotated game** goes into `src/content/games/`. The tests replay every card.
- **An exercise** needs a generator in `src/app/drills/gen/` that makes a question from a number, a screen in `src/app/drills/screens/`, and its name in
  `src/app/drills/info.ts` and `index.tsx`.
- **A lesson** is one file in `src/lessons/`, made of the parts in `kit.tsx`. A new level also needs an entry in `src/content/levels.ts`, in `scripts/build.ts`, in
  `src/app/lesson.tsx`, and a size budget in `scripts/check-pages.ts`.
- **A saying or a word** goes into `src/content/sayings.ts` or `words.ts`. German as people really say it. If you are not sure, leave it out and ask.

What the content has to agree with is in [docs/knowledge.md](docs/knowledge.md), including how we write (section 14): plain American English, the German word beside
the English one, no exclamation marks, and no claim that nobody has checked.

## Numbers

If a text says "won 61%", the number comes from the lab and stands in `data/lab/` with method and error. New numbers need a program in `lab/` that somebody else can run
again, see [docs/lab.md](docs/lab.md).

## Commits and pull requests

A commit does one thing. Its first line is a [Conventional Commit](https://www.conventionalcommits.org), such as `fix(coach): …` or `docs: …`, and says what is
different afterwards, in at most 72 characters. The reason goes into the text below it.
GitHub runs the same checks as `npm run check`. A pull request from outside waits until a maintainer has let the workflows run.
