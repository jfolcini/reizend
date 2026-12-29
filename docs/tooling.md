# Tools and checks

Everything a push has to pass is one list, [`scripts/check.ts`](../scripts/check.ts). Which tools it uses follows [agaric](https://github.com/jfolcini/agaric), and for
Python [minutas](https://github.com/jfolcini/minutas), so that all three projects work the same way. `npm run check` works through it at home, and the workflows on GitHub
run the same groups of the same list. A test sees to it that no group is forgotten there.

## Commands

```text
npm ci                   packages; none of them may run code while it is installed
npm run setup            the tools that are no npm packages: Python tools into .venv, programs into .cache/tools
npm run check            everything a push has to pass, fast parts first
npm run check code test  only these groups
npm run fix              what oxlint and oxfmt can repair by themselves
npm run check -- --list  what there is
just setup               all of this and the git hooks; `just` lists more short names
```

`npm run check` needs gcc, clang and Chrome. Without them the groups `code` and `test` still work.

## What guards what

### Group `code`

These are the hooks in [`prek.toml`](../prek.toml), run on all files. After `.venv/bin/prek install` git runs the same ones on what is staged. A hook that
can repair something does it and then fails, so that somebody looks at it: stage the change and go on.

| Check | Tool | What it finds | When it is red |
|---|---|---|---|
| format | oxfmt, `.oxfmtrc.json` | TypeScript, CSS and JSON, with the settings of agaric: no semicolons, 100 columns, sorted imports | It has repaired the file already |
| lint, layers | oxlint with tsgolint, `.oxlintrc.json` | The rules of agaric, minus a list with a reason for each entry. Rules that ask the compiler: promises nobody waits for, `any` that spreads, switches with a case missing. Also a wrong import: the engine imports nothing, players know only the engine, and so on up to the app | `npm run fix`, then read what is left. An exception in the code says why: `// oxlint-disable-next-line <rule> -- <reason>` |
| types | TypeScript, `tsconfig.*.json` | Three projects: `pure` (rules, players, coach, content) without the DOM and without Node.js, `app` with the DOM, `node` for tests and scripts | An index that may be missing (`noUncheckedIndexedAccess`) is the usual cause |
| unused code | knip, `knip.jsonc` | Files, exports and packages that nobody needs | `npx knip --fix` takes the word `export` away; what the compiler calls unused afterwards can go |
| copied code | jscpd, `.jscpd.json` | The same 100 tokens twice, in any language | Give the two places one function |
| lockfile | `scripts/check-lockfile.ts` | Packages that do not come from the npm registry, or come without a checksum | `npm install` |
| spelling | typos, `typos.toml` | Mistyped English, British spelling. German is skipped where it is marked as German (`de: "…"`, `lang="de"`) | `typos --write-changes`, or put the German word on the list |
| Markdown | rumdl, `.rumdl.toml` | Structure, tables, links between files and headings | `rumdl fmt .` |
| shell scripts | shellcheck, shfmt | Mistakes and format | |
| workflows | actionlint, zizmor | Mistakes, and ways to misuse a workflow | |
| Python | ruff and ty, `pyproject.toml` | Mistakes, format and types, every rule on | `poe fmt` |
| Python dependencies | deptry | Imports that `pyproject.toml` does not name, and the other way round | |
| Python tests | pytest with hypothesis, `lab/tests` | Fits that miss an effect that was put in, weights and tables that no longer agree with the page, coverage below the floor | `poe test -k <name>` |
| C format | clang-format, `lab/.clang-format` | | |
| secrets | gitleaks, `.gitleaks.toml` | Keys and tokens, in what is staged and in every commit there is | Revoke the key first. Removing the commit does not make it secret again |

oxlint does not read CSS. What can go wrong between the stylesheets is in `tests/styles.test.ts`.

### Group `network`

`npm audit` for what ends up in the pages (nothing at all is accepted), `npm audit` for the tools (from "high" up), and the registry's signatures of all
packages.

### Group `lab`

The slow part of the C programs, in the stage `manual` of `prek.toml`.

- `lab/run.sh check`: gcc and clang both have to compile everything without a warning (`-Wall -Wextra -Wconversion -Wsign-conversion` and more). Then
  the tests of the parts, the solver and the players run, and every program for a moment, plain and with the address, undefined behavior, memory and thread
  sanitizers. All builds have to print the same numbers, with one thread and with four.
- `lab/run.sh coverage`: how much of the C code all this reaches (gcovr), with a floor.
- `lab/run.sh analyze`: clang-tidy, cppcheck and `gcc -fanalyzer` read the code. What is switched off, and why, is in `lab/.clang-tidy`.

C has types, but a card and a number are both an `int`, and a set of cards is a `u32` in either of its two orders (`lab/skat.h`). The compiler keeps `int`,
`u32` and floating point apart; it cannot tell the two orders from each other. That is what `lab/test_unit.c` is for.

### Poe and just

`just` has the short names for the whole repository, as in agaric and minutas. What belongs to Python alone is a [Poe](https://poethepoet.natn.io) task in
`pyproject.toml`: `.venv/bin/poe` lists them, `poe check` runs all of them, and `just poe …` hands its arguments on. Hooks and CI call the tools themselves, so neither
of the two is needed for a commit.

### Group `test`

Vitest, then a build, then a look at the finished pages: size after gzip against a budget, the security policy, no address from outside, links that lead
somewhere (`scripts/check-pages.ts`), and valid HTML (html-validate). A test that checks nothing fails.

The pages are minified. `node scripts/build.ts --readable` keeps names and line breaks, which helps when something is wrong in a finished page. The
trainer weighs about 650 KB after gzip (29 December 2026) and may weigh 655. The budgets of all pages are in `scripts/check-pages.ts`, and one goes up
only together with the reason for it.

### Groups `browser` and `browsers`

Playwright plays through the built pages: every screen, exercise and puzzle, whole deals, the keyboard, accessibility (axe), and the security policy.
`browser` does it on an emulated phone in the Chrome that is installed. `browsers` adds other phones, a desktop, WebKit and Firefox. It takes half an hour and
runs only when asked for by name; fetch the other two browsers first with `npx playwright install webkit firefox`. `ENGINES=iPhone` or `ENGINES=Firefox`
in front of the command runs one of them alone, and so does the choice "engine" when the weekly workflow is started by hand.

## On GitHub

| Workflow | When | What | Billed minutes |
|---|---|---|---|
| CI | every push to main, every pull request | `code network test` in one job, `browser` in another | 13 |
| Lab | the same, if something in `lab/`, `tools/` or the scripts has changed | `lab` | 6 |
| Weekly | Mondays, or by hand | `browsers`, long property tests with new seeds, coverage, fuzzing, mutation tests for a fifth of the files, links to other sites, new security holes, old pins | about 100, 34 of them for the browsers; about 3 after a week without a commit |
| Public | pushes, pull requests, Tuesdays | CodeQL, dependency review, OpenSSF Scorecard. Skipped as long as the repository is private | 0 |
| Pages | by hand | Tests, builds, signs where the pages come from (public only), publishes | 10 |

The minutes of CI, Lab and the browsers were measured on GitHub on 25 December 2026 (Lab on 29 December), the rest of the weekly run on another machine with two
cores. They matter only while the repository is private: a personal account has a limited number of free minutes per month, and every job
counts by the full minute. That is why analysis and tests share a job. In public repositories the standard machines are free.

What makes the workflows hard to misuse:

- Every action is fixed to a commit, not to a tag that can be moved. The version stands behind it as a comment.
- No job has rights unless it lists them, and none on push has more than reading. No job keeps the token on disk. There is no
  `pull_request_target`, and nothing from a pull request, such as a title or a branch name, gets into a command.
- Pages are built in a job without rights. The jobs that may sign and publish run no code from npm. No workflow uses a cache, so nothing that a pull
  request leaves behind can end up in the published pages.

### Settings that belong to it

They are switches on GitHub and not files in here, so somebody has to set them once:

- **Actions, General**: allow only actions by GitHub and `ossf/scorecard-action`, require a full commit SHA, read-only workflow permissions, approval for
  all outside contributors.
- **Rules**: protect `main` against deletion and force pushes. If checks are to be required, take "Analysis, tests, build" and "Browser tests on a phone".
  Do not require "C programs": it does not run for every push, and a check that never reports blocks the merge.
- **Security**: private vulnerability reporting, Dependabot alerts and security updates, and once the repository is public secret scanning with push protection.
- **Pages**: source "GitHub Actions", and the environment `github-pages` only for `main`.

## Where code from outside comes from

Whoever takes over a package or an action can run code on our machines. So:

- **Exact versions** in `package.json`, checksums in the lockfile, `ignore-scripts` in `.npmrc`. Nothing here needs an install script.
- **A week of patience.** Hijacked releases are usually found within days. Dependabot waits seven days, and so does npm from version 11.10 on (`min-release-age`).
- **Python tools** come as wheels only, each file with its checksum, from [`uv.lock`](../uv.lock). What we ask
  for is in `pyproject.toml`; `uv lock --upgrade` raises all of it.
- **Programs that are neither** (uv, actionlint, gitleaks, osv-scanner, lychee) are release files with a SHA-256 in [`tools/binaries.json`](../tools/binaries.json).
- **What the pages contain** is Vue and two fonts. Everything else is a tool.

`overrides` in `package.json` raise three packages deep inside Stryker and Jazzer.js (minimatch, qs, tar), because npm audit reports holes in the
versions those two ask for. They can go when the two have moved on: remove them, run `npm install` and `npm audit`.

### Raising versions

Dependabot opens at most one pull request a month for npm, one for the actions and one for Python. Security updates come at once. It cannot read three
files, so the weekly workflow compares them with the newest releases and warns:

- `.node-version`: change the number. For a new major version also change `@types/node`, `engines` and `target` in `tsconfig.base.json`.
- `tools/binaries.json`: change version and address, download the files, compare them with the checksums that the project has published, and write down their SHA-256.
- The types of Node.js, whose major version Dependabot leaves alone on purpose.

## The security policy of the pages

`scripts/csp.ts` writes a Content-Security-Policy into every page: `default-src 'none'`, the page's own script and styles by their hash, fonts and the
icon as `data:`, the worker of the computer players as `blob:`. No address on the internet is allowed, so a page cannot load or send anything, whatever
gets into it. `check-pages` calculates the hashes a second time from the finished file, and the browser tests fail on every violation.

The copies for claude.ai (`npm run build:artifacts`) have no policy of their own, because the host puts its own scripts and its own policy around them.

## Open decisions

- **Types for the phases of a deal.** `GameState` has fields that are empty until the auction is over, so the code says `g.contract!` and
  `g.declarer!` at about fifty places where it knows better. A type for each phase would remove them, at the price of a change through all layers.
- **Coverage** is measured once a week, because it doubles the time of the tests.
