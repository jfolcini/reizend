# Short names for the usual commands, as in agaric and minutas. Every recipe calls the real thing (npm scripts, prek, scripts/), and
# nothing needs `just`. It comes with `npm run setup`: `.venv/bin/just`, if you have none.

# List the recipes.
default:
    @just --list

# Everything after cloning: packages, tools, git hooks.
setup:
    npm ci
    npm run setup
    .venv/bin/prek install

# The page at http://localhost:5173, built anew on every request.
dev:
    npm run dev

# Unit tests; ARGS go to vitest (`just test tests/game.test.ts`).
test *ARGS:
    npm test -- {{ ARGS }}

# Everything a push has to pass, or only GROUPS (`just check code test`).
check *GROUPS:
    npm run check -- {{ GROUPS }}

# Lint, types.
lint:
    npm run lint
    npm run typecheck
    .venv/bin/poe lint
    .venv/bin/poe typecheck

# The Python of the lab: its tasks are in pyproject.toml (`just poe test -k null`); alone it lists them.
poe *ARGS:
    .venv/bin/poe {{ ARGS }}

# The C programs of the lab: check, coverage or analyze.
lab WHAT="check":
    lab/run.sh {{ WHAT }}

# Repair and format what can be repaired by itself.
fmt:
    npm run fix
    .venv/bin/poe fmt
    .venv/bin/shfmt --write lab/*.sh
    .venv/bin/clang-format -i lab/*.c lab/*.h
