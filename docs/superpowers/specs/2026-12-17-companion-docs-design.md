# Companion documentation: design

Date: 2026-12-17 · Status: approved by the player 2026-12-18 · Branch `feat/desktop-companion`

## Intent

The Tarkov Companion (the Tauri desktop app in this fork) has grown to about 216 frontend files,
13 Rust commands and 11 specs and plans, but nothing describes the app **as it is today**. The README
is upstream tarkov.dev's, there is no `CLAUDE.md`, and many decisions live only in the specs' history
or in Claude's private memory.

The documentation has two readers, and both matter equally:

- **The player** (the app's owner): what the app does, how it works at a glance, what is done and
  what is still open. Short, plain pages.
- **Claude**, working on the code in later sessions: where each rule, piece of data and screen lives,
  the fixed rules of the project, and which decisions are settled and must not be reopened. Dense,
  path-heavy pages.

## Goals

- One folder, `docs/companion/`, that answers: what is the architecture, which technologies, which
  files hold rules, data and UI, and which features the app has.
- Also documented: the formats of the player's own data (`progress.json`, photos, the export), the
  game files the app reads, the tarkov.dev endpoints, the decisions taken, the changes made to
  upstream files, how to run and test, the current status, and a glossary.
- A short `CLAUDE.md` at the repo root that Claude reads on its own at the start of every session.
- The docs stay true: a check fails when a doc names a file or folder that no longer exists, and
  every later stage ends by updating the docs.

## Non-goals

- The other workspace projects (Map Assistant, Map Assistant App, Quest Flowchart, the
  `tarkov-fetcher` plugin, `_MINION`). The player limited the scope to the Companion.
- Readers other than the player and Claude: no install guide for other players, no contributing
  guide, no license notes.
- Rewriting the specs and plans in `docs/superpowers/`. They stay as history; the new docs link to
  them instead of repeating them.
- The website's own pages (ammo, barters, traders...) that the app does not use.
- Generated reference lists (files, commands, endpoints). Considered and turned down, see Approaches.

## Anti-goals (a failure even if it gets written)

- Docs that retell the code line by line. They go stale at once and help neither reader.
- Docs that quietly drift from the code, with nothing to notice it.
- Two sources that disagree: a doc saying one thing while a spec, the code or Claude's memory says
  another, with no word on which one wins.
- Player-facing pages full of code jargon.

## Constraints

- **Language:** English, like the code and the app's UI (the player's choice for the UI; kept for
  the docs since they live next to the code).
- **Format:** Markdown, with Mermaid for diagrams (renders in VS Code and on GitHub).
- **Place:** `docs/companion/` in this repo, and `CLAUDE.md` at the repo root.
- **Branch:** commits go to `feat/desktop-companion`. No merge into `custom` until the player's real
  raid test, same as the code.
- **Source of truth:** the code on the branch. Where a spec and the code differ, the docs describe the
  code and may note the difference.
- **No line numbers** in file references: they rot with every edit. Name the file, and the function
  or setting when it helps.
- Uncommitted work in the tree is not touched by the docs work, and docs commits name their paths
  so nothing else staged goes in with them. On 2026-12-17 another session is building "FIR planning
  by origin, category rules and filters" in this same tree. The player chose to wait for it; it
  landed on 2026-12-17 (`76214207`, "FIR planning is built"), so the docs describe FIR and
  `progress.json` as they are after it.

## Approaches

| | How | Trade-off |
|---|---|---|
| A. All at once, by hand | Read everything, write every page in one go | One delivery, but the heaviest review, and a wrong tone or depth repeats across ~20 pages before the player sees it |
| **B. Two phases, by hand, plus a path check (chosen)** | Phase 1 is what Claude needs most, phase 2 what the player needs most; a test checks every path the docs name | The player reviews phase 1 before phase 2 is written; costs one small test file |
| C. Generated reference lists | A script builds the files map, the command list and the endpoint list from the code | Lists never go stale, but more to build, and a list cannot say what matters in each file |

The player picked B on 2026-12-17.

## Structure

```
CLAUDE.md                     (repo root)
docs/companion/
  README.md                   index, one-page summary, how to run
  overview.md                 purpose, readers, scope, what the app does NOT do
  architecture.md             layers and data flow, with diagrams
  tech-stack.md               technologies and why each one
  files-map.md                where rules, data, UI, Rust code and tests live
  data/
    progress-file.md          progress.json, photos folder, export file
    tarkov-api.md             json.tarkov.dev endpoints used, game mode
    game-files.md             game logs and screenshot names the app reads
  decisions.md                settled decisions and why
  upstream-changes.md         files changed outside src/desktop and src-tauri
  dev-guide.md                run, test, build, gotchas
  features/
    map.md  raid-follow.md  quest-tracker.md  quests-tab.md  quest-graph.md
    fir.md  notes-photos.md  own-pins.md  position.md  settings-export-import.md
  status.md                   done, open, known limits, ideas for later
  glossary.md                 Tarkov and code terms
```

### What each page holds

**Phase 1 (Claude's map first)**

- **`CLAUDE.md`** (about 40 to 60 lines). What this repo is: upstream tarkov.dev plus the Companion in
  `src/desktop/` and `src-tauri/`. The fixed rules: code, comments and commit messages in English;
  app UI in English; game data only from the json.tarkov.dev endpoints, never GraphQL; game mode
  `pve` by default; back up the player's `progress.json` before code that changes its format runs,
  dev app included; no merge into `custom` before the real raid test. The commands (test, typecheck,
  lint, dev app, build). Where the docs are, and the maintenance rule below.
- **`README.md`**: what the Companion is in one paragraph, a table of contents with one line per page,
  and how to start it.
- **`overview.md`**: why the app exists (second screen in PvE, follows the game without alt-tab),
  the goals and non-goals carried from the 2026-12-11 design, and what is ruled out (overlay as a
  maybe-later, OCR, PvP, the old Map Assistant).
- **`architecture.md`**: the layers (game files on disk → Rust commands → React with Redux slices →
  screens; tarkov.dev data through the fork's `src/features/*`; saved state in `progress.json`), how
  the Companion sits inside the website's code and its separate build (`rsbuild.desktop.config.ts`,
  `build-desktop/`), and one Mermaid diagram of the data flow, plus one of the main state slices.
- **`tech-stack.md`**: Tauri 2 and its plugins, Rust crates, React, Redux Toolkit, Leaflet, Cytoscape
  (quest graph), rsbuild, rstest, pnpm, NSIS installer. One line on why each, and the version range from
  `package.json` and `Cargo.toml`.
- **`files-map.md`**: one section per folder of `src/desktop/` and per Rust file, saying what it holds
  and naming the files where the **rules** live (for example how a quest's pins are shown or hidden,
  how FIR needs are counted), where **data** enters and is cleaned (the `sanitize` files), and where
  the screens are. Tests are mentioned by convention (next to the file they test), not listed.
- **`data/progress-file.md`**: where the file is (`%APPDATA%\dev.lazuria.tarkov-companion\`), its
  shape per slice, how it is saved and loaded, how older formats are handled, the photos folder, the
  export and import format, and the backup rule.
- **`data/tarkov-api.md`**: each json.tarkov.dev endpoint the Companion reads, what it is used for,
  and the `pve` default.
- **`data/game-files.md`**: the game's log folders and the lines the app reads (quest accepted and
  turned in, the raid's map), the screenshot folder and how position and heading are read from a
  file name, and what is known to be fragile after a game update.
- **`decisions.md`**: short entries (decision, why, date, link to the spec) for the choices already
  taken: the app lives in this fork; Tauri; the old Map Assistant is not used; json endpoints only;
  PvE only; labels rather than folders; how images are stored and exported; and the others found in
  the specs. Facts that today live only in Claude's memory move here.
- **`upstream-changes.md`**: each file changed outside `src/desktop/` and `src-tauri/` (today
  `src/pages/map/index.jsx`, `src/pages/map/index.css`, `src/features/quests/index.js`,
  `package.json`, `pnpm-lock.yaml`, `.gitignore`, and the new root file `rsbuild.desktop.config.ts`),
  what changed and why, and what to watch when pulling upstream.
- **`dev-guide.md`**: how to run the dev app, test, typecheck, lint and build the installer; the
  gotchas (the app's private AppData copy, the debug exe needing the dev server, checking a path
  before stopping an app, little free memory); and the maintenance rule.

**Phase 2 (the player's pages)**

- **`features/*.md`**, one per feature, same shape each: what you see and do (plain words), the rules
  that matter, where it lives in the code (a few paths), and its tests. Written so the player can read
  the first part and stop.
- **`status.md`**: what is built, what is open (the real raid test, the merge into `custom`, whether a
  hideout screenshot carries a position), known limits, ideas for later.
- **`glossary.md`**: FIR, PvE, LL, Kappa, task, objective, trader, hideout, label, tracked, own pin,
  and the code's own terms (slice, sanitize, follower).

## The path check

A test file next to the Companion's other tests, so `pnpm test` runs it with no new command. It reads
`CLAUDE.md` and every `.md` under `docs/companion/`, takes each text in backticks that starts with a
repo folder or file (`src/`, `src-tauri/`, `docs/`, `scripts/`, `public/`, or a root file such as
`package.json`), and fails, naming the doc and the path, if that path does not exist. Texts with `*`,
`<` or `%` are skipped (patterns and placeholders), and a trailing `:something` is cut off.

## Keeping the docs true

Written in `CLAUDE.md` and `dev-guide.md`: a stage or fix that changes what a page says updates that
page in the same branch, and a new feature gets its page. `status.md` changes when a stage lands.
When Claude's memory and the docs disagree, the docs win and the memory is corrected.

## Review points

1. This design, approved by the player.
2. Phase 1 plus the path check: the player reads `CLAUDE.md`, `README.md` and `architecture.md` and
   says if tone and depth are right before phase 2 starts.
3. Phase 2: the player reads the feature pages.

## Left to the builder

The exact wording, the shape of the diagrams, how many decisions are worth an entry, and how deep each
feature page goes past its plain-words part.
