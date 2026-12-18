# Companion documentation, phase 1: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Write the phase 1 documentation of the Companion (Claude's map: `CLAUDE.md`, README, overview,
architecture, tech stack, files map, data formats, decisions, upstream changes, dev guide) and a test
that fails when a doc names a path that no longer exists.

**Architecture:** Hand-written Markdown in `docs/companion/` plus `CLAUDE.md` at the repo root. A small
TypeScript module pulls repo paths out of Markdown; its test also runs over the real docs, so
`pnpm test` catches stale paths. Each doc page is written from the code on the branch, which wins over
the specs.

**Tech Stack:** Markdown, Mermaid, TypeScript, rstest (`@rstest/core`), Node `node:fs`.

**Spec:** `docs/superpowers/specs/2026-12-17-companion-docs-design.md`

## Global Constraints

- English for every doc and for the code. Chat with the player stays in Portuguese.
- Markdown only; diagrams in Mermaid (fenced ```` ```mermaid ```` blocks).
- Docs live in `docs/companion/`; `CLAUDE.md` at the repo root (`tarkov-dev/CLAUDE.md`).
- Source of truth is the code on `feat/desktop-companion`. Where a spec and the code differ, describe the
  code and may note the difference.
- File references name files (and a function or setting when it helps), **never line numbers**.
- Repo paths in docs are written in backticks, relative to the repo root (`src/desktop/store.ts`), so the
  path check sees them.
- Link to the specs and plans in `docs/superpowers/` for history; do not retell them.
- Player-facing parts in plain words; Claude-facing parts dense and path-heavy.
- Commits go to `feat/desktop-companion`, each naming its paths (`git commit -- <paths>`), because other
  sessions may work in the same tree. Never stage `src/desktop/shell/section.css` or other files you did
  not write. No merge into `custom`.
- Commit messages in English, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Phase 2 pages (`features/*.md`, `status.md`, `glossary.md`) are **not** written in this plan.

## Review Focus

- A doc names a Windows-style or placeholder path (`%APPDATA%\...`, `<map>`, `src/desktop/*.ts`): the
  check must skip it, not fail. Pinned in Task 1.
- A path followed by `:functionName` or `:42`: the check strips the suffix and checks the file. Pinned in
  Task 1.
- Backticked text that is not a path (`pve`, `pnpm test`, `version: 7`): never treated as a path.
  Pinned in Task 1.
- A path inside a fenced code block (a tree or a command): still checked when it starts with a repo
  root, so the tree in `files-map.md` stays true. Pinned in Task 1.
- `README.md` mentioning phase 2 pages that do not exist yet: they are listed as plain text without
  backticks or links until phase 2. Checked in Task 2's review.

---

### Task 1: Path check

**Files:**
- Create: `src/desktop/docs-check/doc-paths.ts`
- Test: `src/desktop/docs-check/doc-paths.test.ts`

**Interfaces:**
- Produces: `docPaths(markdown: string): string[]` — the repo paths a Markdown text names, deduplicated,
  in order of first appearance. `DOC_FILES_ROOTS` is not exported; later tasks only add docs.

- [ ] **Step 1: Write the failing unit tests**

```ts
import { expect, test } from "@rstest/core";
import { docPaths } from "./doc-paths";

test("takes backticked repo paths", () => {
    expect(docPaths("See `src/desktop/store.ts` and `src-tauri/src/lib.rs`.")).toEqual([
        "src/desktop/store.ts",
        "src-tauri/src/lib.rs",
    ]);
});
test("takes root files and the other repo folders", () => {
    expect(docPaths("`package.json` `docs/companion/` `scripts/update-props.mjs` `public/maps` `rsbuild.desktop.config.ts`"))
        .toEqual(["package.json", "docs/companion/", "scripts/update-props.mjs", "public/maps", "rsbuild.desktop.config.ts"]);
});
test("cuts a :suffix", () => {
    expect(docPaths("`src/desktop/persistence.ts:FILE_VERSION` `src/desktop/store.ts:12`"))
        .toEqual(["src/desktop/persistence.ts", "src/desktop/store.ts"]);
});
test("skips patterns, placeholders and Windows paths", () => {
    expect(docPaths("`src/desktop/*.ts` `src/desktop/<slice>/types.ts` `%APPDATA%\\dev.lazuria.tarkov-companion`")).toEqual([]);
});
test("ignores backticked text that is not a path", () => {
    expect(docPaths("`pve` `pnpm test` `version: 7` `progress.json` `srcfoo/bar`")).toEqual([]);
});
test("reads paths inside fenced blocks, one per token", () => {
    expect(docPaths("```\nsrc/desktop/\n  fir/   (FIR list)\nsrc-tauri/src/lib.rs\n```")).toEqual(["src/desktop/", "src-tauri/src/lib.rs"]);
});
test("returns each path once", () => {
    expect(docPaths("`src/desktop/store.ts` and again `src/desktop/store.ts`")).toEqual(["src/desktop/store.ts"]);
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm test src/desktop/docs-check`
Expected: FAIL, cannot resolve `./doc-paths`.

- [ ] **Step 3: Implement `docPaths(markdown: string): string[]` in `src/desktop/docs-check/doc-paths.ts`**

A candidate is the text of an inline code span, or a whitespace-separated token on a line inside a fenced
block. Keep it when it starts with `src/`, `src-tauri/`, `docs/`, `scripts/` or `public/`, or equals one
of the root files `package.json`, `pnpm-lock.yaml`, `.gitignore`, `CLAUDE.md`, `README.md`,
`rsbuild.config.ts`, `rsbuild.desktop.config.ts`, `rstest.config.ts`, `tsconfig.json`. Drop it when it
contains `*`, `<`, `>` or `%`. Cut everything from the first `:`. A fenced-block line keeps only tokens
that qualify, so `  fir/   (FIR list)` yields nothing (it does not start with a root). Header comment says
what the module is for, in English.

- [ ] **Step 4: Run the unit tests**

Run: `pnpm test src/desktop/docs-check`
Expected: PASS, 7 tests.

- [ ] **Step 5: Add the test over the real docs, in the same test file**

```ts
import { existsSync, readdirSync, readFileSync } from "node:fs";

// Tests run from the repo root.
function docFiles(): string[] {
    const files = existsSync("CLAUDE.md") ? ["CLAUDE.md"] : [];
    const walk = (dir: string) => {
        if (!existsSync(dir)) return;
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const path = `${dir}/${entry.name}`;
            if (entry.isDirectory()) walk(path);
            else if (entry.name.endsWith(".md")) files.push(path);
        }
    };
    walk("docs/companion");
    return files;
}

test("every path the docs name exists", () => {
    const missing = docFiles().flatMap((file) =>
        docPaths(readFileSync(file, "utf8")).filter((path) => !existsSync(path)).map((path) => `${file}: ${path}`),
    );
    expect(missing).toEqual([]);
});
```

- [ ] **Step 6: Run all tests, typecheck and lint**

Run: `pnpm test src/desktop/docs-check && pnpm typecheck && pnpm exec eslint src/desktop/docs-check`
Expected: PASS (8 tests; the real-docs test passes trivially, no docs yet), no type or lint errors.

- [ ] **Step 7: Commit**

```bash
git add -- src/desktop/docs-check
git commit -m "test(desktop): check that every path the docs name exists" -- src/desktop/docs-check
```

---

### How every doc task below works

Each doc task names the page, the sources to read, the sections the page must have, and the facts it
must get right. Read the sources before writing; when code and spec differ, write what the code does.
Each task ends with the same two steps:

- **Verify:** `pnpm test src/desktop/docs-check` passes (no missing paths), and every section listed in
  the task is present.
- **Commit:** `git add -- <the task's files>` then `git commit -m "docs(desktop): <page names>" -- <the task's files>`.

---

### Task 2: `CLAUDE.md` and `docs/companion/README.md`

**Files:**
- Create: `CLAUDE.md` (40 to 60 lines)
- Create: `docs/companion/README.md`
- Modify: `src/desktop/docs-check/doc-paths.test.ts` — add a test that `docFiles()` includes `CLAUDE.md`
  and `docs/companion/README.md`, so the check can never pass on an empty set again.

**Sources:** `package.json` (scripts), `src-tauri/tauri.conf.json`, the spec's Constraints and "Keeping
the docs true", `docs/superpowers/specs/2026-12-11-desktop-companion-design.md` (intent).

`CLAUDE.md` sections:
- **What this repo is:** upstream tarkov.dev website plus the Tarkov Companion desktop app
  (`src/desktop/`, `src-tauri/`); the website itself is upstream's and mostly untouched.
- **Rules:** code, comments and commit messages in English; app UI in English; game data only from the
  json.tarkov.dev endpoints, never the GraphQL API; game mode `pve` by default; back up the player's
  `progress.json` (`%APPDATA%\dev.lazuria.tarkov-companion\progress.json`) before code that changes its
  format runs, dev app included; no merge into `custom` before the player's real raid test.
- **Commands:** `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm desktop:dev`, `pnpm desktop:build`.
- **Docs:** start at `docs/companion/README.md`; history in `docs/superpowers/`.
- **Keeping the docs true:** a change that makes a doc page wrong updates it in the same branch; a new
  feature gets its page; `status.md` changes when a stage lands; when memory and docs disagree, the docs
  win and the memory is corrected; `pnpm test` fails on a path the docs name that no longer exists.

`README.md` sections: what the Companion is (one paragraph, plain words); contents, one line per page,
linking the phase 1 pages and listing the phase 2 pages as plain text marked "(phase 2)"; how to start it
(dev app and installer, one command each); where history lives.

- [ ] Write the docs-check test addition and see it fail (`pnpm test src/desktop/docs-check`).
- [ ] Write both pages; the test passes.
- [ ] Verify and commit (see above).

---

### Task 3: `overview.md` and `tech-stack.md`

**Files:** Create `docs/companion/overview.md`, `docs/companion/tech-stack.md`

**Sources:** `docs/superpowers/specs/2026-12-11-desktop-companion-design.md`,
`docs/superpowers/specs/2026-12-12-desktop-round-2-design.md`, `package.json`, `src-tauri/Cargo.toml`,
`src-tauri/tauri.conf.json`, `rsbuild.desktop.config.ts`, `rstest.config.ts`.

`overview.md` sections: Why it exists (second screen in PvE; follows the game by reading its files, no
alt-tab); Who reads these docs (the player and Claude); What it does (one line per feature, no detail);
What it does not do (overlay is a maybe-later, no OCR, PvE only, no TarkovTracker sync, installer for
this PC only, nothing from the old Map Assistant); Goals and anti-goals carried from the 2026-12-11
design, shortened.

`tech-stack.md`: a table — technology, version range as written in `package.json` / `Cargo.toml`, what
it does here, why. Must include Tauri 2 and each `@tauri-apps/plugin-*` and Tauri plugin crate in use,
the Rust crates in `Cargo.toml`, React, Redux Toolkit, Leaflet, Cytoscape (quest graph), rsbuild, rstest
with jsdom, pnpm, the NSIS installer target.

- [ ] Write both pages.
- [ ] Verify and commit.

---

### Task 4: `architecture.md`

**Files:** Create `docs/companion/architecture.md`

**Sources:** `src/desktop/index.tsx`, `src/desktop/store.ts`, `src/desktop/persistence.ts`,
`src/desktop/shell/DesktopApp.tsx`, `src/desktop/game-files/tauri-bridge.ts`, `src-tauri/src/lib.rs`
and the other Rust files, `rsbuild.desktop.config.ts`, `src-tauri/tauri.conf.json`.

Sections:
- **Layers:** game files on disk → Rust commands → React app with Redux slices → screens; tarkov.dev
  data through the website's `src/features/*`; saved state in `progress.json` and the photos folder.
- **Data flow diagram** (Mermaid `flowchart`): game logs and screenshots, Rust commands, the followers in
  `src/desktop/game-files/` and `src/desktop/position/`, the slices, json.tarkov.dev, the progress file.
- **State diagram** (Mermaid, any shape): each slice registered in `src/desktop/store.ts`, what it holds
  in one phrase, and which slices are saved to `progress.json`.
- **Rust commands:** a table of the 13 commands registered in `src-tauri/src/lib.rs`
  (`tauri::generate_handler!`), with their file and one line each.
- **How it sits in the website's code:** its own entry and build (`rsbuild.desktop.config.ts`,
  `build-desktop/`, port 1420), what it reuses from the website (map page, `src/features/*`).
- **Security notes:** which folders Rust may read (`set_read_roots`), capabilities in
  `src-tauri/capabilities/`, `csp: null`.

- [ ] Write the page.
- [ ] Verify (the Mermaid blocks render in VS Code's Markdown preview) and commit.

---

### Task 5: `files-map.md`

**Files:** Create `docs/companion/files-map.md`

**Sources:** every folder of `src/desktop/` and every file of `src-tauri/src/`. Read file headers and
exports; do not list test files one by one.

Sections:
- **Conventions:** tests sit next to the file they test (`x.test.ts`); each feature folder has its own
  `types.ts`, a `*Slice.ts` for state, `sanitize.ts` for checking data loaded from disk, `.css` beside
  its components.
- **One section per folder** of `src/desktop/` (`fir`, `game-files`, `labels`, `map`, `notebook`,
  `photos`, `pins`, `position`, `quests`, `quests/graph`, `shell`, `tracker`, `views`) plus the root files
  (`store.ts`, `persistence.ts`, `desktop-state.ts`, `index.tsx`) and `docs-check`: what it holds, then
  three short lists where they apply — **Rules** (files deciding behavior, e.g. how a quest's pins are
  shown or hidden in `src/desktop/tracker/rules.ts`, how FIR needs are counted in
  `src/desktop/fir/needs.ts`), **Data in** (where data enters and is cleaned), **Screens** (components).
- **Rust:** one entry per file in `src-tauri/src/` with its commands.
- **"Where do I change…"**: 8 to 12 common questions answered with a path (e.g. "a quest's pins don't
  hide when it's turned in", "add a field to the progress file", "a new game log line").

- [ ] Write the page.
- [ ] Verify and commit.

---

### Task 6: data pages

**Files:** Create `docs/companion/data/progress-file.md`, `docs/companion/data/tarkov-api.md`,
`docs/companion/data/game-files.md`

**Sources:** `src/desktop/persistence.ts`, every `sanitize.ts`, `src/desktop/shell/progress-transfer.ts`,
`src-tauri/src/state_file.rs`, `src-tauri/src/photos.rs`, `src-tauri/src/archive.rs`;
`src/modules/api-request.mjs` and the `src/features/*` modules the Companion dispatches;
`src/desktop/game-files/*` (not tests), `src/desktop/position/screenshot-name.ts`,
`src-tauri/src/game_files.rs`.

`progress-file.md` sections: where it lives (`%APPDATA%\dev.lazuria.tarkov-companion\progress.json`);
shape by part (settings, tracker, fir, labels, views, notebook, pins, and whatever else the current
format has), with a short JSON example; versions — current `FILE_VERSION` is 7, one line per version on
what it added (from the comment in `src/desktop/persistence.ts`), how older files are read, what happens
with a newer file; how and when it is saved (`ProgressSaver`, `keep_old_progress`); the photos folder and
how unused photos are cleaned; the export and import format; the backup rule.

`tarkov-api.md` sections: each json.tarkov.dev endpoint the Companion needs, what it is used for, and
the `pve` game mode default; the rule against GraphQL; what the quest graph takes from elsewhere (loyalty
gates in `src/desktop/quests/graph/gate-levels.ts`) and why.

`game-files.md` sections: the log folder (`C:\Battlestate Games\Escape from Tarkov\Logs`) and its
per-session folders; `push-notifications` lines — message type 10 with `<taskId> description` means
accepted, type 12 with `<taskId> successMessageText` means turned in, ids match json.tarkov.dev pve
tasks; the application log line `scene preset path:maps/<name>` and the map id table in
`src/desktop/game-files/map-ids.ts`; how logs are followed (appended reads, history on start); the
screenshot folder (`Documents\Escape from Tarkov\Screenshots`) and how position and heading come from
the file name, menu shots having none; what is fragile after a game update and where to look first.
Verify each fact above against the code and correct it if the code says otherwise.

- [ ] Write the three pages.
- [ ] Verify and commit.

---

### Task 7: `decisions.md` and `upstream-changes.md`

**Files:** Create `docs/companion/decisions.md`, `docs/companion/upstream-changes.md`

**Sources:** all specs and plans in `docs/superpowers/`; `git diff custom..HEAD --stat` and the diffs of
the files outside `src/desktop/`, `src-tauri/` and `docs/`; the Claude memory files
`tarkov-desktop-app-goals.md`, `tarkov-api-json-endpoints-only.md`, `tarkov-player-context.md` in
`C:\Users\Jan\.claude\projects\C--Users-Jan-Documents-Tarkov-Claude-for-Tarkov\memory\`.

`decisions.md`: one entry per settled decision — **Decision**, **Why**, **Date**, **Source** (spec link).
At least: the app lives in this fork; Tauri; the old Map Assistant is not used; json endpoints only, no
GraphQL; PvE only; UI in English; the game is followed only through its own files; labels rather than
folders; how images are stored and exported; no merge into `custom` before the real raid test; and the
other decisions found in each stage's "Approaches" table. A short intro says these are not reopened
without the player.

`upstream-changes.md`: one section per file changed outside `src/desktop/`, `src-tauri/` and `docs/`
(today `src/pages/map/index.jsx`, `src/pages/map/index.css`, `src/features/quests/index.js`,
`package.json`, `pnpm-lock.yaml`, `.gitignore`, `rsbuild.desktop.config.ts`; take the real list from the
diff): what changed, why, and what to watch when pulling upstream. Ends with the steps to sync from
upstream.

- [ ] Write both pages.
- [ ] Verify and commit.

---

### Task 8: `dev-guide.md` and Claude's memory

**Files:**
- Create: `docs/companion/dev-guide.md`
- Modify (outside the repo, not committed): the memory files `tarkov-desktop-app-goals.md`,
  `companion-dev-run-gotchas.md`, `companion-docs-plan.md` and the index `MEMORY.md`, in
  `C:\Users\Jan\.claude\projects\C--Users-Jan-Documents-Tarkov-Claude-for-Tarkov\memory\`.

**Sources:** `package.json` scripts, `src-tauri/tauri.conf.json`, `.claude/launch.json` (workspace root),
the memory file `companion-dev-run-gotchas.md`.

`dev-guide.md` sections: prerequisites (Node and pnpm versions from `package.json`, Rust toolchain);
run the dev app; run tests, typecheck, lint; build the installer and where it lands; gotchas (the app's
private AppData copy, the debug exe needing the dev server, checking a path before stopping an app,
little free memory on this PC, backing up `progress.json`); how a new stage is done (spec and plan in
`docs/superpowers/`, then update the docs pages it touches); the docs maintenance rule.

Memory: replace the facts now in the docs with one line pointing to the page that holds them; keep only
what is not in the repo (the player's preferences and plans). Mark `companion-docs-plan.md` as "phase 1
written, phase 2 waits for the player's review of phase 1".

- [ ] Write the page.
- [ ] Update the memory files.
- [ ] Verify and commit (`docs/companion/dev-guide.md` only).

---

### After Task 8: stop for the player's review

Do not start phase 2. Tell the player (in Portuguese) that phase 1 is written and ask them to read
`CLAUDE.md`, `docs/companion/README.md` and `docs/companion/architecture.md` and say whether tone and
depth are right. Phase 2 gets its own plan after that review.
