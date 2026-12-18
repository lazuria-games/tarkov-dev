# Companion documentation, phase 2: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Write the player's pages (ten feature pages, the status page and the glossary), and make the docs check catch broken links between pages.

**Architecture:** Hand-written Markdown in `docs/companion/`, next to the phase 1 pages. Every feature page has the same five sections, plain words first and code last, so the player can stop halfway. The check in `src/desktop/docs-check/` grows first, so it guards every page written after it.

**Tech Stack:** Markdown, TypeScript, rstest (`@rstest/core`), Node `node:fs`, `node:path`, `node:child_process`, git.

**Spec:** `docs/superpowers/specs/2026-12-17-companion-docs-design.md`

## Global Constraints

- English for docs, code and commit messages. Chat with the player stays in Portuguese.
- The code on `feat/desktop-companion` is the source of truth. The specs are older than the code in places: use them to find what to look for, then confirm each claim in the code or its tests.
- A label quoted from the screen is copied from the source, not from a spec. Before committing a page, search `src/desktop/` for each quoted label.
- No line numbers. Repo paths in backticks, relative to the repo root. Links between pages are relative Markdown links.
- A page links only to pages that already exist when it is committed.
- Do not retell the phase 1 pages: link to `docs/companion/data/progress-file.md`, `docs/companion/data/game-files.md` and the others for formats.
- If writing a page shows that a phase 1 page is wrong, correct that page in the same commit.
- Commit by path, on `feat/desktop-companion` only. Leave `src/desktop/shell/section.css` alone: that change is not ours. No merge into `custom`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- The PC is short of memory: run tests with `--pool.maxWorkers=1`, one check at a time.

## Review Focus

- **A page is renamed or a link is mistyped:** the check names the page and the broken link. Test in Task 1.
- **A path typed with the wrong case** (`src/desktop/Store.ts`): it opens on Windows but not on GitHub, so the check must fail. Test in Task 1.
- **A new page not yet added to git:** it must count as existing, or the check would fail while writing. Covered in Task 1 by listing untracked files too.
- **A spec describes something the code later changed** (for example Group by "None" on the FIR page): the page must describe today's app. No test can catch this; the traps found so far are listed in each task.
- **The player reads only the first half of a page:** it must make sense without knowing any file or type name. The final reviewer checks this on every feature page.

---

### Task 1: The check learns links, exact case and all fences

**Files:**
- Modify: `src/desktop/docs-check/doc-paths.ts`
- Test: `src/desktop/docs-check/doc-paths.test.ts`

**Interfaces:**
- Keeps: `docPaths(markdown: string): string[]`
- Produces: `docLinks(markdown: string): string[]` (relative link targets, anchor removed, each once) and `isRepoPath(path: string, files: ReadonlySet<string>): boolean` (a listed file, or a folder holding one; case counts).

- [ ] **Step 1: Write the failing tests**

```ts
test("reads paths inside ~~~ fences", () => {
    expect(docPaths("~~~\nsrc/desktop/store.ts\n~~~")).toEqual(["src/desktop/store.ts"]);
});

test("a fence ends only at one at least as long", () => {
    expect(docPaths("````\n```\nsrc/desktop/store.ts\n```\n````\n`src/desktop/index.tsx`")).toEqual([
        "src/desktop/store.ts",
        "src/desktop/index.tsx",
    ]);
});

test("cuts punctuation after a path in a fenced block", () => {
    expect(docPaths("```\nsrc/desktop/store.ts, src/desktop/index.tsx.\n```")).toEqual([
        "src/desktop/store.ts",
        "src/desktop/index.tsx",
    ]);
});

test("takes relative links, without their anchor", () => {
    expect(docLinks("[a](overview.md) [b](../README.md#contents) [c](overview.md)")).toEqual([
        "overview.md",
        "../README.md",
    ]);
});

test("skips web links, anchors and links in code", () => {
    expect(docLinks("[a](https://tarkov.dev) [b](#rules) `[c](x.md)`\n```\n[d](y.md)\n```")).toEqual([]);
});

test("a path exists only with its exact case", () => {
    const files = new Set(["src/desktop/store.ts"]);
    expect(isRepoPath("src/desktop/store.ts", files)).toBe(true);
    expect(isRepoPath("src/desktop/", files)).toBe(true);
    expect(isRepoPath("src/desktop/Store.ts", files)).toBe(false);
    expect(isRepoPath("src/desk", files)).toBe(false);
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm test src/desktop/docs-check --pool.maxWorkers=1`
Expected: FAIL. `docLinks` and `isRepoPath` are not exported, and the three fence tests get the wrong paths.

- [ ] **Step 3: Implement in `src/desktop/docs-check/doc-paths.ts`**

A fence opens with three or more backticks or tildes. It closes at a line with only the same character, at least as many times. From a word in a fence, cut trailing `,`, `;`, `.` and `)`. `docPaths` and `docLinks` share one walk over the lines. Update the header comment.

- [ ] **Step 4: Use them on the real docs, in the test file**

Replace `existsSync` in "every path the docs name exists" with `isRepoPath` over `repoFiles(): Set<string>`: the output of `git ls-files -z --cached --others --exclude-standard`, run with `execFileSync`, keeping only files that exist on disk. Untracked files count, ignored and deleted ones don't. Then add:

```ts
test("every page the docs link exists", () => {
    const files = repoFiles();
    const missing = docFiles().flatMap((file) =>
        docLinks(readFileSync(file, "utf8"))
            .map((link) => posix.join(posix.dirname(file), link))
            .filter((path) => !isRepoPath(path, files))
            .map((path) => `${file}: ${path}`),
    );
    expect(missing).toEqual([]);
});
```

- [ ] **Step 5: See the link test catch a real mistake**

Change `overview.md` to `overvieww.md` in one link of `docs/companion/README.md` and run the tests. Expected: FAIL naming `docs/companion/README.md: docs/companion/overvieww.md`. Change it back.

- [ ] **Step 6: Run all checks**

Run: `pnpm test src/desktop/docs-check --pool.maxWorkers=1`, then `pnpm typecheck`, then `pnpm exec eslint src/desktop/docs-check`
Expected: 16 tests pass; no type or lint errors.

- [ ] **Step 7: Commit** `src/desktop/docs-check` as `test(desktop): the docs check covers links, case and every kind of fence`

---

### Task 2: Correct phase 1

**Files:** Modify `docs/companion/architecture.md`, `docs/companion/files-map.md`, `docs/companion/data/progress-file.md`, `docs/companion/data/game-files.md`

Errors found while planning, each checked in the code:

- [ ] **Photos can't be dropped.** Three pages say a photo can be pasted or dropped. The app has no drag and drop: the player pastes an image or its address (`readClipboard` in `src/desktop/photos/add-photo.ts`). Correct `architecture.md` (`save_photo` row), `files-map.md` (photos section) and `progress-file.md` (Photos section).
- [ ] **A failed quest isn't only set by hand.** `game-files.md` says so. `questStatuses` in `src/desktop/tracker/rules.ts` also infers it when another quest named in its fail conditions is turned in. Correct the sentence.
- [ ] **Import makes a backup first.** Add to `progress-file.md` that the current progress is exported to Downloads before it is replaced.
- [ ] **Look at the two diagrams in `architecture.md`.** They were never rendered. Render each Mermaid block in a local page in the scratchpad, opened in the Browser pane, and fix any that fails or can't be read.
- [ ] **Verify and commit:** the docs check passes; commit the four files as `docs(desktop): correct photos, failed quests and import in the docs`.

---

### The shape of every feature page

```
# <Feature>
One paragraph: what it is for.
## What you see and do     plain words, the screen's own labels; no file, type or function names
## Rules that matter       how the app decides, as short statements; still no code names
## Limits                  what it doesn't do, and known problems; leave out if there are none
## In the code             the 3 to 8 files to open first, one line each, with a link to ../files-map.md
## Tests                   the test files or folder, and the command to run them
```

Aim for 50 to 110 lines a page. Use a small table or an example where it says it faster than prose.

Every page task below ends with the same two steps:

- [ ] **Verify:** `pnpm test src/desktop/docs-check --pool.maxWorkers=1` passes, each quoted label is found in `src/desktop/`, and the first three sections hold no repo path.
- [ ] **Commit** the task's files by path as `docs(desktop): <page names>`.

---

### Task 3: Quests

**Files:** Create `docs/companion/features/quest-tracker.md`, `docs/companion/features/quests-tab.md`, `docs/companion/features/quest-graph.md`

**Sources:** `src/desktop/tracker/`, `src/desktop/quests/`, `src/desktop/labels/`; round 1 spec "Stage 2", round 2 spec "Stage 1" and "Stage 4".

- [ ] **`quest-tracker.md`** must cover:
  - The six states and the three sources (log, manual, inferred).
  - The order in which a state is decided: latest of log and manual (a tie goes to manual), then prerequisites inferred as turned in, failed, ready to turn in, and last available or locked.
  - Which objectives get a pin, in order: the objective's own choice, then ticked means hidden, then the quest's choice, then automatic. Include one example of a quest set to "Show" with a ticked objective.
  - Limits: the player's level and trader loyalty are ignored; objectives are ticked by hand and have no counts.
- [ ] **`quests-tab.md`** must cover grouping, filters and search, tracked quests, groups, how a quest on several maps is listed, the button that goes to a pin, the sections "From the map" and "From FIR items", and what is remembered after a restart. Notes and photos get one line; their page comes in Task 6.
- [ ] **`quest-graph.md`** must cover reading the graph (bands, fills, lines), gates and why their level can be missing, choosing a quest from the graph, list or map, the camera, resizing, and that filters don't change the graph. The numbers of quests and links in the spec change with the game's data: leave them out.

---

### Task 4: Map, raid and position

**Files:** Create `docs/companion/features/map.md`, `docs/companion/features/raid-follow.md`, `docs/companion/features/position.md`

**Sources:** `src/desktop/map/`, `src/desktop/game-files/`, `src/desktop/position/`, `src/desktop/shell/use-follow-raid.ts`, `src/desktop/shell/StatusStrip.tsx`; round 1 spec "Stage 1" and "Stage 4", round 2 spec "Stage 2".

- [ ] **`map.md`** must cover the panel (which quests it lists and in what order, the eye, show all and hide all, objectives on other maps), ticking "Done" in a popup with its Undo, how tracked pins look, and going to a pin from the Quests tab. Own pins and photos get one line; their pages come in Task 6.
- [ ] **`raid-follow.md`** must cover when the app changes map (once per raid, so the player can look elsewhere), every message the status strip can show and what to do about it, and the maps that can't be recognized yet (from `src/desktop/game-files/map-ids.ts`).
- [ ] **`position.md`** must cover taking a screenshot in a raid, the arrow and the trail, what happens at the end of a raid and at the start of the next, which screenshots are ignored, and that the image itself is never opened or changed.

---

### Task 5: FIR items

**Files:** Create `docs/companion/features/fir.md`

**Sources:** `src/desktop/fir/`, `src/desktop/views/types.ts`; `docs/superpowers/specs/2026-12-17-fir-planning-design.md`, round 1 spec "Stage 3".

- [ ] The page must cover:
  - What counts as needed: quests not turned in, even locked ones, and hideout levels not built. What is left out.
  - Have and need per source, and setting the hideout levels built.
  - The three groupings, Category, My category and Origin. "None" no longer exists.
  - Category rules next to hand ticks, with the Graphics card example from the spec showing why a row is whole in My category but split by Origin.
  - Filter, ignoring and restoring a quest, and that ignoring changes nothing outside this tab.
  - Opening a quest from here.
- [ ] **Trap:** FIR and non-FIR needs are never added together. State it under "Rules that matter".

---

### Task 6: Notes, photos and own pins

**Files:** Create `docs/companion/features/notes-photos.md`, `docs/companion/features/own-pins.md`

**Sources:** `src/desktop/notebook/`, `src/desktop/photos/`, `src/desktop/pins/`, `src/desktop/shell/LostPhotos.tsx`; round 2 spec "Stage 3" and "Stage 5"; commit `25a0292d`.

- [ ] **`notes-photos.md`** must cover notes in markdown, adding a photo by pasting an image or its address, where photos can go (quest, objective, one pin, any map pin, own pin) and where each then shows, "online only", removing with Undo, "Photos without a place", and the size limits.
- [ ] **`own-pins.md`** must cover making, editing, **copying** and deleting a pin, icon, group and floor, the three shapes with their mouse and key actions, and what happens to an unsaved pin. Copying came after the spec: take it from the code.
- [ ] **Trap:** pins, photos and notes are the player's data. Say under "Rules that matter" what is kept when a pin is deleted or a place disappears.

---

### Task 7: Settings and glossary

**Files:** Create `docs/companion/features/settings-export-import.md`, `docs/companion/glossary.md`

**Sources:** `src/desktop/shell/SettingsDialog.tsx`, `src/desktop/shell/progress-transfer.ts`, `src-tauri/src/archive.rs`; every page written so far.

- [ ] **`settings-export-import.md`** must cover each setting, export (what is in the file and where it goes), import step by step with the backup made first, the two older tools, what each refusal message means, and **how to bring back a lost progress** from an export, `progress.json.bak` or `progress.v<N>.json`. The steps for the last two must say to close the app first and copy the current file aside.
- [ ] **`glossary.md`**: two tables, one sentence per term.
  - The game and the app: FIR, PvE, LL, Kappa, task and quest, objective, trader, hideout, station, gate, group, category, tracked, own pin, raid, trail.
  - The code: slice, sanitize, follower, command, label, origin, membership, base map and variant, upstream.

---

### Task 8: Status, index and memory

**Files:**
- Create: `docs/companion/status.md`
- Modify: `docs/companion/README.md`, `docs/companion/overview.md`, `docs/companion/files-map.md`, `CLAUDE.md`
- Modify outside the repo, not committed: `companion-docs-plan.md` and `MEMORY.md` in Claude's memory folder

**Sources:** "Status" lines and "Known limit" notes of the specs, `git log`, the Limits sections written above, `src/desktop/game-files/map-ids.ts`.

- [ ] **`status.md`**, dated at the top, in four parts:
  - **Built:** one line per stage of rounds 1 and 2 and FIR planning, with its date and a link to its page.
  - **Open:** the real raid test, the merge into `custom` that waits for it, whether a hideout screenshot carries a position, and the map ids marked unconfirmed or unknown.
  - **Known limits:** only those that cost the player something, linking to each page.
  - **Ideas for later:** only those a spec already names, such as the overlay and keeping one item out of a category rule. Do not add new ones.
- [ ] **Index:** in `README.md`, replace the "Coming in phase 2" paragraph with a "Features" table and rows for the status page and the glossary. Link each feature from `overview.md`, and each folder in `files-map.md` to its feature page. In `CLAUDE.md`, name `docs/companion/status.md` and `docs/companion/features/` in the Docs section, keeping the file under 60 lines.
- [ ] **Memory:** mark both phases as written.
- [ ] **Run everything once:** `pnpm test --pool.maxWorkers=1`, `pnpm typecheck`, `pnpm lint`. The whole suite was not run in phase 1. If something unrelated fails, report it and don't fix it here.
- [ ] **Commit** the five repo files as `docs(desktop): status, glossary links and the docs index`.

---

### After Task 8

One fresh reviewer checks the branch, with facts against the code first. Phase 1's reviewer missed the errors in Task 2, so this one also rechecks statements about what the player can do on the phase 1 pages. Then the player reads the feature pages (review point 3 of the spec).
