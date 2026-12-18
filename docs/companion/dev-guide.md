# Dev guide

## Prerequisites

- Node 24 or newer and pnpm 12.4 (`engines` and `packageManager` in `package.json`).
- Rust 1.92 or newer (`rust-version` in `src-tauri/Cargo.toml`) with the MSVC toolchain, and the
  WebView2 runtime (ships with Windows 11).
- `pnpm install` once.

## Run

| What | Command | Notes |
|---|---|---|
| Dev app | `pnpm desktop:dev` | Starts the dev server on port 1420 (`pnpm desktop:web-dev`) and the Tauri window; the page reloads on save |
| Web part only | `pnpm desktop:web-dev` | In a browser at http://localhost:1420. Rust commands are missing there, so game files and saving do not work |
| Installer | `pnpm desktop:build` | Release build plus NSIS installer in target/release/bundle/nsis/ under `src-tauri/` |

The debug exe (target/debug/tarkov-companion.exe under `src-tauri/`) only works while the dev server
runs; opened on its own it shows an error page. To use the app without a dev server, build the
installer.

## Check

| What | Command |
|---|---|
| All tests | `pnpm test` |
| One folder | `pnpm test src/desktop/fir` |
| Types | `pnpm typecheck` |
| Lint | `pnpm lint` |
| Rust tests | `cargo test` in `src-tauri/` |

ESLint and Prettier also run on staged files at every commit (husky and lint-staged). `pnpm test`
includes the docs path check (`src/desktop/docs-check/doc-paths.test.ts`).

## Gotchas

- **The player's progress is real data.** Back up
  `%APPDATA%\dev.lazuria.tarkov-companion\progress.json` (and `photos/`) before running code that
  changes its format, the dev app included. The dev app and the installed app share that folder.
- **AppData seen from a Claude session is a private copy.** An app started from a Claude session reads
  and writes its own copy of `%APPDATA%\dev.lazuria.tarkov-companion`, not the player's. The player's
  real files are the ones PowerShell shows; back those up through PowerShell.
- **Check the path before stopping an app.** The player may have the app open while a session runs.
  Before stopping any `tarkov-companion.exe`, check its path in PowerShell: a session's own copy runs
  from its scratch folder under an identifier of its own (`...companion.probe`). A kill by process id
  once nearly hit the player's app.
- **Old builds and new files.** Only one copy per app identifier opens since commit `d18fa3a6`; builds
  from before it do not know the rule and an old one left open can write an old format over a new
  file. Round 1 builds (2026-12-11) drop stars and groups when opened on a version 4 or newer file.
  Don't run them.
- **Little free memory while gaming.** The PC has 16 GB and 1 to 3 GB free while the game runs. Build
  Rust with `CARGO_BUILD_JOBS=2` at low priority, and run tests with `--pool.maxWorkers=1`.
- **Don't link `node_modules` from scratch copies.** A scratch copy with `node_modules` as a junction to
  the repo, plus `pnpm exec`, once relinked the repo's packages to the scratch folder (repaired with
  `pnpm install --frozen-lockfile`).
- **Other sessions in the same tree.** Commit by path (`git commit -m "..." -- <paths>`) and never stage
  files you did not write.
- **Logs hold account ids.** Never copy log text into tests, fixtures or the repo unmasked
  (`docs/companion/data/game-files.md`).

## How a new stage is done

1. A design in `docs/superpowers/specs/`, approved by the player.
2. A plan in `docs/superpowers/plans/`.
3. The code, test first, on `feat/desktop-companion`.
4. The docs pages the change touches, in the same branch (see below).

## Keeping the docs true

- A change that makes a page of `docs/companion/` wrong updates that page in the same branch. A new
  feature gets its page.
- The status page changes when a stage lands.
- When Claude's memory and the docs disagree, the docs win and the memory is corrected.
- Repo paths in the docs are written in backticks, relative to the repo root, without line numbers;
  `pnpm test` fails when one no longer exists. Build outputs that are not in git are written without
  backticks.
