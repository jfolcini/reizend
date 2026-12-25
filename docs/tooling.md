# Tools and checks

Everything a push has to pass is one list, [`scripts/check.ts`](../scripts/check.ts). `npm run check` works through it at home, and the workflows on GitHub
run the same groups of the same list. A test sees to it that no group is forgotten there.

## Commands

```text
npm ci                   packages; none of them may run code while it is installed
npm run setup            the tools that are no npm packages: Python tools into .venv, actionlint into .cache/tools
npm run check            everything a push has to pass, fast parts first
npm run check code repo  only these groups
npm run fix              what the tools can repair by themselves
npm run check -- --list  what there is
npx lefthook install     git hooks, if you want them
```

`npm run check` needs Python 3.12 or later, gcc, clang and Chrome. Without them the groups `code` and `test` still work.

## What guards what

### Group `code`

| Check | Tool | What it finds | When it is red |
|---|---|---|---|
| format, lint, layers | Biome, `biome.jsonc` | Everything the stable rules know, minus a list with a reason for each entry. Also a wrong import: the engine imports nothing, players know only the engine, and so on up to the app | `npm run fix`, then read what is left. A rule is switched off for everybody in `biome.jsonc` with a reason, not with a comment in the code |
| types | TypeScript, `tsconfig.*.json` | Three projects: `pure` (rules, players, coach, content) without the DOM and without Node.js, `app` with the DOM, `node` for tests and scripts | An index that may be missing (`noUncheckedIndexedAccess`) is the usual cause |
| lint with types | oxlint with tsgolint, `.oxlintrc.json` | What only the compiler can know: promises nobody waits for, `any` that spreads, switches with a case missing, casts that change nothing | `void` in front of a promise says that nobody has to wait |
| unused code | knip, `knip.jsonc` | Files, exports and packages that nobody needs | `npx knip --fix` takes the word `export` away; what the compiler calls unused afterwards can go |
| copied code | jscpd, `.jscpd.json` | The same 100 tokens twice, in any language | Give the two places one function |

### Group `repo`

| Check | Tool | What it finds | When it is red |
|---|---|---|---|
| spelling | typos, `typos.toml` | Mistyped English, British spelling. German is skipped where it is marked as German (`de: "…"`, `lang="de"`) | `typos --write-changes`, or put the German word on the list |
| Markdown | rumdl, `.rumdl.toml` | Structure, tables, links between files and headings | `npm run fix` |
| shell scripts | shellcheck, shfmt | Mistakes and format | |
| workflows | actionlint | Mistakes that GitHub would only report after a push | |
| security of the workflows | zizmor, strictest persona | Actions without a fixed commit, rights nobody needs, text from outside in a command, caches that can be poisoned | Repair it. There is no list of exceptions |
| lockfile | `scripts/check-lockfile.ts` | A package from another server than registry.npmjs.org, in the folder of another name, inside another package, or without a SHA-512; a version in `package.json` that is not exact | Somebody has edited the lockfile by hand, or worse. An alias or a bundled package that has to be goes on the list in the script, with a reason |
| secrets, whole history | betterleaks | Keys and tokens in any commit | Revoke the key first. Removing the commit does not make it secret again |

### Group `network`

`npm audit` for what ends up in the pages (nothing at all is accepted), `npm audit` for the tools (from "high" up), and the registry's signatures of all
packages.

### Group `lab`

ruff and mypy (`--strict`) for Python, clang-format for C. All C programs have to compile without a warning (`-Wall -Wextra -Wconversion` and more, see
`lab/run.sh`), and the self-tests of solver and players run under the address, undefined behavior and memory sanitizers. clang-tidy and
cppcheck read the code. What is switched off, and why, is in `lab/pyproject.toml` and `lab/.clang-tidy`.

### Group `test`

Vitest, then a build, then a look at the finished pages: size after gzip against a budget, the security policy, no address from outside, links that lead
somewhere (`scripts/check-pages.ts`), and valid HTML (html-validate). A test that checks nothing fails.

The pages are minified. `node scripts/build.ts --readable` keeps names and line breaks, which helps when something is wrong in a finished page. The
trainer weighs about 620 KB after gzip (25 December 2026) and may weigh 645. The budgets of all pages are in `scripts/check-pages.ts`, and one goes up
only together with the reason for it.

### Groups `browser` and `browsers`

Playwright plays through the built pages: every screen, exercise and puzzle, whole deals, the keyboard, accessibility (axe), and the security policy.
`browser` does it on an emulated phone in the Chrome that is installed. `browsers` adds other phones, a desktop, WebKit and Firefox. It takes half an hour and
runs only when asked for by name; fetch the other two browsers first with `npx playwright install webkit firefox`. `ENGINES=iPhone` or `ENGINES=Firefox`
in front of the command runs one of them alone, and so does the choice "engine" when the weekly workflow is started by hand.

## On GitHub

| Workflow | When | What | Billed minutes |
|---|---|---|---|
| CI | every push to main, every pull request | `code repo network test` in one job, `browser` in another | 13 |
| Lab | the same, if something in `lab/`, `tools/` or the scripts has changed | `lab` | 2 |
| Weekly | Mondays, or by hand | `browsers`, long property tests with new seeds, coverage, fuzzing, mutation tests for a fifth of the files, links to other sites, new security holes, old pins | about 100, 34 of them for the browsers; about 3 after a week without a commit |
| Public | pushes, pull requests, Tuesdays | CodeQL, dependency review, OpenSSF Scorecard. Skipped as long as the repository is private | 0 |
| Pages | by hand | Tests, builds, signs where the pages come from (public only), publishes | 10 |

The minutes of CI, Lab and the browsers were measured on GitHub on 25 December 2026, the rest of the weekly run on another machine with two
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
  Do not require "C and Python": it does not run for every push, and a check that never reports blocks the merge.
- **Security**: private vulnerability reporting, Dependabot alerts and security updates, and once the repository is public secret scanning with push protection.
- **Pages**: source "GitHub Actions", and the environment `github-pages` only for `main`.

## Where code from outside comes from

Whoever takes over a package or an action can run code on our machines. So:

- **Exact versions** in `package.json`, checksums in the lockfile, `ignore-scripts` in `.npmrc`. Nothing here needs an install script.
- **A week of patience.** Hijacked releases are usually found within days. Dependabot waits seven days, and so does npm from version 11.10 on (`min-release-age`).
- **Python tools** come as wheels only, each file with its checksum, from [`tools/requirements.txt`](../tools/requirements.txt). The
  file is made from `requirements.in`; the command stands at the top of it.
- **Programs that are neither** (actionlint, osv-scanner, lychee) are release files with a SHA-256 in [`tools/binaries.json`](../tools/binaries.json).
- **What the pages contain** is Preact and two fonts. Everything else is a tool.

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
- **Node.js 22** gets security updates until April 2027. Moving to 24 is a small step; the types and the three settings above have to go with it.
- **Coverage** is measured once a week, because it doubles the time of the tests.
