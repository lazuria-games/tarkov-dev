# CLAUDE.md

## What this repo is

A fork of the tarkov.dev website plus the **Tarkov Companion**, a Windows desktop app (Tauri) that sits
on the player's second screen while they play Escape from Tarkov in PvE.

- The Companion lives in `src/desktop/` (React) and `src-tauri/` (Rust). Its own build is
  `rsbuild.desktop.config.ts`.
- The rest of the website is upstream's and mostly untouched; the few changed files are listed in
  `docs/companion/upstream-changes.md`.
- Work happens on branch `feat/desktop-companion`. Upstream sync branch: `custom`.

## Rules

- Code, comments and commit messages in English. The app's UI is in English too. Chat with the player
  in Portuguese.
- Game data comes only from the json.tarkov.dev endpoints, never from the GraphQL API. Game mode is
  `pve` by default.
- Back up the player's progress file (`%APPDATA%\dev.lazuria.tarkov-companion\progress.json`) before
  any code that changes its format runs, the dev app included.
- No merge into `custom` before the player's real raid test.
- Settled decisions are in `docs/companion/decisions.md`. Do not reopen them without the player.
- Other sessions may work in this tree at the same time: commit by path
  (`git commit -m "..." -- <paths>`) and never stage files you did not write.

## Commands

| What | Command |
|---|---|
| Tests (rstest) | `pnpm test` (one folder: `pnpm test src/desktop/fir`) |
| Types | `pnpm typecheck` |
| Lint | `pnpm lint` |
| Dev app (Tauri + dev server on port 1420) | `pnpm desktop:dev` |
| Web part only, in a browser | `pnpm desktop:web-dev` |
| Installer | `pnpm desktop:build` |

## Docs

Start at `docs/companion/README.md`. Where things live in the code: `docs/companion/files-map.md`.
What each feature does and its rules: `docs/companion/features/`. What is built and open:
`docs/companion/status.md`. Gotchas when running the app: `docs/companion/dev-guide.md`. History
(designs and plans of each stage): `docs/superpowers/`.

## Keeping the docs true

- A change that makes a doc page wrong updates that page in the same branch. A new feature gets its
  page.
- The status page changes when a stage lands.
- When Claude's memory and the docs disagree, the docs win and the memory is corrected.
- `pnpm test` fails when a doc names a path that no longer exists
  (`src/desktop/docs-check/doc-paths.test.ts`). Write repo paths in backticks, relative to the repo
  root, with no line numbers.
