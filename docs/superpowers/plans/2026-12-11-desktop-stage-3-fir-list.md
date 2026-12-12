# Desktop Stage 3: FIR List Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The desktop app gets a "FIR items" tab. It lists every found-in-raid item still needed for quests and the hideout, with have / need and a breakdown by source. A toggle adds non-FIR needs on their own rows. The player marks built hideout levels there, and can import the old viewers' progress or export and import the whole progress file.

**Architecture:** Two pure modules hold the logic, ported from `_MINION/databuilder/hideout_viewer.js` and `quest_viewer.js`. `fir/hideout.ts` handles built levels and the prerequisite cascade. `fir/needs.ts` turns the store's quests, hideout stations, items and the Stage 2 quest statuses into item rows. A `fir` Redux slice holds built levels, owned counts and one UI choice. It is saved in `progress.json` version 3, next to the tracker. A new Rust command writes an export copy to the Downloads folder.

**Tech Stack:** Same as Stages 1–2: React 19, Redux Toolkit, MUI, rstest (jsdom), Tauri v2.

**Spec:** `docs/superpowers/specs/2026-12-11-desktop-companion-design.md` ("Stage 3: FIR list", "Saving progress", anti-goals). Stage 2 plan: `docs/superpowers/plans/2026-12-11-desktop-stage-2-quest-tracker.md`. It moved the whole-file export/import here.

## Global Constraints

- Everything the player sees is in English. All code, comments and commit messages are in English. Comments ported from the viewers are translated.
- Game mode is fixed to `pve`. Data comes only from the fork's data layer: the store's `quests`, `hideout` and `items` slices.
- Never write anything in the game's folders. The export goes to the user's Downloads folder only.
- No changes to existing fork files outside `src/desktop/` and `src-tauri/`.
- A non-FIR item never counts toward an FIR need. Non-FIR needs, from quests and from the hideout, have their own rows and are never summed with FIR ones.
- Never lose the player's built levels, owned counts or tracker data. Every import says what it read, or shows the error and changes nothing.
- Tests: `pnpm exec rstest run src/desktop`. Rust: `export PATH="$(cygpath -u "$USERPROFILE")/.cargo/bin:$PATH" && cargo test --manifest-path src-tauri/Cargo.toml`.

## Calls made in this plan (the spec left them to the builder)

- **Which quests count:** the player's faction (or `Any`), and any state except turned in **and failed**. The spec says "not turned in". A failed quest can't take a delivery, and `quest_viewer.js` leaves it out too.
- **Quest deliveries:** `giveItem` objectives only.
  - FIR ones (`foundInRaid: true`) go to FIR rows.
  - Non-FIR ones go to non-FIR rows, which the toggle shows together with the hideout's non-FIR needs. This is the player's change of 2026-12-11; the spec was updated to match.
  - Paired `findItem` objectives, quest items and money (RUB, EUR, USD) are never listed.
- **Owned counts:** a single map, keyed by quest objective id or hideout requirement id. These are the same keys the viewers use, so their exports drop straight in. A count above its need is stored as it is and capped when shown, so a data change never loses it.
- **Quest Viewer owned counts:** an import from now on copies them into the FIR owned map. A version 2 file that already has `tracker.imported.owned` gets those counts copied once, when it is read.
- **Hideout Viewer import:** it replaces the built levels and merges its owned counts.
- **Built levels:** the player picks a station's built level from a list. Raising it runs the viewer's cascade, and the page names every other level it marked, so nothing changes silently. Lowering it changes only that station.
- **Whole-file import:** it asks first, saying what the file holds. Then it replaces settings, tracker and FIR data, and closes the dialog.
- **Export:** the Rust command `export_progress` writes `tarkov-companion-progress-YYYY-MM-DD.json` to Downloads. If that name exists it adds ` (2)`, ` (3)` and so on, and never overwrites. This avoids adding the dialog plugin.

## Running tasks in parallel (the player asked for parallel agents)

Every task in a wave touches its own files only, so the agents of a wave can run at the same time in one checkout. Agents never commit: the controller commits each task's files by explicit path, one task at a time.

- **Before wave 1:** the controller writes `src/desktop/fir/types.ts` exactly as in "Shared types" below, and commits it. Every task imports from it, and no task changes it.
- **Wave 1 (parallel):** Tasks 1, 2, 3 and 4.
- **Wave 2 (parallel), after wave 1 is committed:** Tasks 5 and 6.
- **Then:** Task 7 (tab and route), then Task 8 (checks in the running app).
- Each agent runs only its own test files. The controller runs the full suite, `tsc` and `eslint` after each wave.

## Review Focus

1. **The same item needed FIR by one source and non-FIR by another, with the toggle on:** two separate rows, and the FIR row's need counts only FIR sources. *(Task 2 test `non-FIR needs get their own rows`)*
2. **An owned count larger than its need** (data changed, or an older import): `have` is capped at that source's need, and the stored count is not cut down. *(Task 2 test `caps owned at each source's need`; Task 3 test `keeps owned counts above any need`)*
3. **Lowering a station after a cascade:** the other stations stay built, and the un-built level's rows come back with their owned counts. *(Task 1 test `lowering touches no other station`; Task 2 test `built levels drop out and come back with their owned counts`)*
4. **A Stage 2 file (`version: 2`) that holds Quest Viewer owned counts:** they show up in the FIR list. *(Task 3 test `copies a version 2 file's imported owned counts`)*
5. **Importing a damaged file, another tool's file, or one from a newer app:** an error is shown and nothing is replaced. *(Task 3 tests `rejects a file that isn't the app's`, `rejects a newer version`)*

---

## File Structure

```
src/desktop/fir/
├─ types.ts          shared types (controller, before wave 1)
├─ hideout.ts        STASH_ID, builtLevel(), setBuiltLevel()                 Task 1
├─ needs.ts          firRows(), clampOwned(), MONEY_IDS                      Task 2
├─ import.ts         parseHideoutViewerProgress()                            Task 3
├─ sanitize.ts       sanitizeFirData()                                       Task 3
├─ firSlice.ts       Redux slice `fir`                                       Task 3
├─ FirPage.tsx       FIR items tab: Items view + Hideout view                Task 6
└─ fir.css                                                                   Task 6
src/desktop/persistence.ts       version 3 file, parseProgressFile(), exportFileName()   Task 3
src/desktop/store.ts             + fir reducer                                            Task 3
src-tauri/src/state_file.rs, lib.rs      export_progress command                          Task 4
src/desktop/game-files/tauri-bridge.ts   + exportProgress()                               Task 4
src/desktop/shell/DesktopApp.tsx         load/save fir, export/replace handlers (Task 5); tab and route (Task 7)
src/desktop/shell/SettingsDialog.tsx     Hideout Viewer import, Export, Import progress file (Task 5)
src/desktop/shell/desktop.css            tab styles if needed (Task 7)
```

## Shared types (`src/desktop/fir/types.ts`, written by the controller)

```ts
// The fields read from the store's hideout stations. The fork's hideout fetch turns each
// requirement's `attributes` into a list of { name, value }.
export type FirStation = {
    id: string;
    name: string;
    levels: {
        level: number;
        itemRequirements: { id: string; item: { id: string }; count: number; attributes: { name: string; value: unknown }[] }[];
        stationLevelRequirements: { station: { id: string }; level: number }[];
    }[];
};

// stationId → highest built level; a missing station is 0.
export type BuiltLevels = Record<string, number>;

export type FirData = { built: BuiltLevels; owned: Record<string, number>; showNonFir: boolean };
export const emptyFirData: FirData = { built: {}, owned: {}, showNonFir: false };

// The fields read from the store's quests (useQuestsData).
export type FirQuest = {
    id: string;
    name: string;
    factionName: string;
    trader: { name?: string };
    objectives: {
        id: string;
        type: string;
        foundInRaid?: boolean;
        count?: number;
        items?: { id: string }[];
        dogTagLevel?: number;
        minDurability?: number;
        maxDurability?: number;
    }[];
};

export type FirItem = { id: string; name: string; shortName: string; iconLink?: string | null };

export type FirSource = {
    id: string; // objective id or hideout requirement id: the owned-count key
    kind: "quest" | "hideout";
    label: string; // "Quest name (Trader)" or "Station level N"
    need: number;
    owned: number; // the stored count, capped at need
    conditions: string[];
};

export type FirRow = {
    key: string; // "item:<itemId>", "nonFir:<itemId>" or "anyOf:<objectiveId>"
    kind: "item" | "anyOf";
    fir: boolean;
    name: string;
    iconLink: string | null;
    need: number;
    have: number;
    sources: FirSource[];
};
```

---

### Task 1: Hideout built levels (wave 1)

**Files:**
- Create: `src/desktop/fir/hideout.ts`
- Test: `src/desktop/fir/hideout.test.ts`

**Interfaces:**
- Consumes: `FirStation`, `BuiltLevels` from `./types`.
- Produces, in `hideout.ts`:
  - `STASH_ID = "5d484fc0654e76006657e0ab"`
  - `builtLevel(stations: FirStation[], built: BuiltLevels, stationId: string): number`. This is the stored level, capped at the station's level count; an unknown station gives 0.
  - `setBuiltLevel(stations: FirStation[], built: BuiltLevels, stationId: string, level: number): { built: BuiltLevels; alsoBuilt: { stationId: string; level: number }[] }`. It never changes the `built` it receives.

- [ ] **Step 1: Write the failing tests** with a small fixture in the test file, shaped like `_MINION/databuilder/tests/fixture.js` but in the fork's shape (`FirStation`):
  - `vents` has level 1 and level 2 (level 2 needs vents 1).
  - `gen` level 1 needs vents 1.
  - The Stash has level 1, and level 2, which needs gen 1.
  - `med` level 1 needs Stash 2.

  Tests:
  - `raising a level builds its prerequisites`: `setBuiltLevel(s, {}, "gen", 1)` gives `built` `{ gen: 1, vents: 1 }` and `alsoBuilt` `[{ stationId: "vents", level: 1 }]`.
  - `the Stash doesn't pull its own prerequisites`: `setBuiltLevel(s, {}, STASH_ID, 2)` gives `{ [STASH_ID]: 2 }` and an empty `alsoBuilt`.
  - `a Stash level another station needs is built without pulling further`: `setBuiltLevel(s, {}, "med", 1)` gives `{ med: 1, [STASH_ID]: 2 }`. There is no `gen` key.
  - `the cascade never lowers a station`: from `{ vents: 2 }`, raising gen to 1 keeps `vents: 2`, and `alsoBuilt` is empty.
  - `does not change the levels it receives`: the input object is deep-equal to its copy after the call.
  - `lowering touches no other station`: from `{ gen: 1, vents: 2 }`, setting vents to 1 gives `{ gen: 1, vents: 1 }`. Setting it to 0 removes the `vents` key.
  - `builtLevel caps at the station's level count`: `builtLevel(s, { vents: 9 }, "vents")` is 2, and an unknown station gives 0.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/fir/hideout.test.ts`
Expected: FAIL, "Cannot find module './hideout'".

- [ ] **Step 3: Implement `hideout.ts`.** Port `markBuilt` and `unmarkBuilt` from `hideout_viewer.js` (lines 125–148), with these changes:
  - It reads levels from `stations` by station id and level number.
  - "Lower" sets the level the player picked (0 deletes the key), instead of dropping one level.
  - `alsoBuilt` lists every station other than `stationId` whose level went up, at its new level.

- [ ] **Step 4: Run the tests to see them pass**

Run: `pnpm exec rstest run src/desktop/fir/hideout.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit (controller)**

```bash
git add src/desktop/fir/hideout.ts src/desktop/fir/hideout.test.ts
git commit -m "feat(desktop): add hideout built levels with the prerequisite cascade"
```

---

### Task 2: FIR rows (wave 1)

**Files:**
- Create: `src/desktop/fir/needs.ts`
- Test: `src/desktop/fir/needs.test.ts`

**Interfaces:**
- Consumes: `FirQuest`, `FirStation`, `FirItem`, `FirData`, `FirRow`, `FirSource` from `./types`. `QuestStatus` and `Faction` come from `../tracker/types`. It does not import `hideout.ts`: a hideout level is open when `level > (built[stationId] ?? 0)`.
- Produces, in `needs.ts`:
  - `MONEY_IDS: string[]`. These are RUB `5449016a4bdc2d6f028b456f`, EUR `569668774bdc2da2298b4568` and USD `5696686a4bdc2da3298b456a`.
  - `firRows(input: { quests: FirQuest[]; stations: FirStation[]; items: FirItem[]; statuses: Map<string, QuestStatus>; faction: Faction; fir: FirData }, search?: string): FirRow[]`
  - `clampOwned(value: unknown, need: number): number`. It returns a whole number from 0 to `need`, and 0 for anything that isn't a number.

- [ ] **Step 1: Write the failing tests.** The fixture has:
  - Quest `A` (USEC, accepted, trader Prapor) with:
    - FIR `giveItem` `o1` of 3 × `bolts`
    - its paired `findItem` `o1f`
    - a non-FIR `giveItem` `o2` of 4 × `fan`
    - a `giveQuestItem` `o3`
    - an "any of" FIR `giveItem` `o4` of 2 × [`fan`, `bolts`, `gpu`, `tape`] with `minDurability: 50`
    - an "any of" non-FIR `giveItem` `o6` of 1 × [`fan`, `gpu`]
  - Quest `B` (Any, locked) with FIR `giveItem` `o5` of 1 × `bolts`.
  - Quest `C` (BEAR) with a FIR delivery.
  - Quests `D` (turned in) and `E` (failed), each with a FIR delivery.
  - Items named "Bolts", "Fan", "GPU" and "Tape".
  - The Task 1 stations (names "Vents", "Generator", "Stash", "Medstation"), with these requirements:
    - vents 1: `vents-1-0`, 2 × `fan`, FIR
    - vents 1: `vents-1-1`, 100000 × RUB
    - vents 2: `vents-2-0`, 5 × `fan`, non-FIR
    - gen 1: `gen-1-0`, 1 × `bolts`, FIR

  Tests:
  - `sums FIR deliveries of one item across quests and hideout`: the `item:bolts` row has `fir: true` and `need` 5 (3 + 1 + 1). Its sources come in this order: `o1` (label `"A name (Prapor)"`), `o5`, `gen-1-0` (label `"Generator level 1"`).
  - `leaves out findItem and quest items`: no source anywhere has id `o1f` or `o3`, with `showNonFir` on or off.
  - `drops other-faction, turned-in and failed quests but keeps locked ones`: no source from `C`, `D` or `E`, and `o5` is present.
  - `gives an any-of delivery its own row`: the `anyOf:o4` row has `fir: true`, name `"Any of: Fan, Bolts, GPU +1"`, `need` 2, and source conditions `["durability ≥ 50%"]`. `fan` and `bolts` are not added to their own item rows by it.
  - `never lists money`: no row for the RUB id.
  - `non-FIR needs get their own rows`:
    - With `showNonFir: false` there is no row with `fir: false` (no `nonFir:` rows, no `anyOf:o6`), and `item:fan` has `need` 2.
    - With `showNonFir: true`, `nonFir:fan` has `fir: false`, `need` 9 (4 from `o2` + 5 from `vents-2-0`) and sources `o2`, `vents-2-0` in that order. `anyOf:o6` has `fir: false`. `item:fan` still has `need` 2.
  - `built levels drop out and come back with their owned counts`: owned is `{ "gen-1-0": 1 }`.
    - With `built: { gen: 1, vents: 1 }`, `item:bolts` has `need` 4, `have` 0, and no `gen-1-0` source.
    - With `built: {}`, it has `need` 5 and `have` 1.
  - `caps owned at each source's need`: owned `{ o1: 7 }` gives source `owned` 3 and row `have` 3.
  - `searches item names and source labels`: `"bolt"` finds `item:bolts`. `"generator"` finds every row with a Generator source and nothing else.
  - `puts rows still needed first, then by name`: a fully owned row comes after the open rows. Open rows are sorted A→Z.
  - `falls back to the id for an unknown item`: an item missing from `items` gives a row named by its id, with `iconLink: null`.
  - `clampOwned`: `("4", 3)` → 3, `(-2, 3)` → 0, `("x", 3)` → 0, `(1.7, 3)` → 1.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/fir/needs.test.ts`
Expected: FAIL, "Cannot find module './needs'".

- [ ] **Step 3: Implement `needs.ts`.** Port `openDeliveries`, `itemRows`, `anyOfRows`, `conditionsText` and `anyOfName` from `quest_viewer.js` (lines 413–495). Add hideout requests the way `hideout_viewer.js` `openRequests` does (lines 213–228):
  - A quest delivery is FIR when `foundInRaid === true`. A hideout request is FIR when its `attributes` hold `{ name: "foundInRaid", value: true }`.
  - Single-item FIR sources group under `item:<id>`, single-item non-FIR sources under `nonFir:<id>`. Multi-item deliveries get `anyOf:<objectiveId>`, FIR or not.
  - Rows with `fir: false` are returned only when `fir.showNonFir` is true.
  - The condition texts are `dog tag level ≥ N`, `durability ≥ N%` and `durability ≤ N%`. The last one applies only when `maxDurability` is above 0 and below 100.
  - Quest sources are sorted by quest name, then hideout sources by station name and level.
  - The trader falls back to `"Unknown trader"`.

- [ ] **Step 4: Run the tests to see them pass**

Run: `pnpm exec rstest run src/desktop/fir/needs.test.ts`
Expected: PASS (12 tests).

- [ ] **Step 5: Commit (controller)**

```bash
git add src/desktop/fir/needs.ts src/desktop/fir/needs.test.ts
git commit -m "feat(desktop): aggregate FIR needs from quests and the hideout"
```

---

### Task 3: FIR slice, imports and the version 3 progress file (wave 1)

**Files:**
- Create: `src/desktop/fir/import.ts`, `src/desktop/fir/sanitize.ts`, `src/desktop/fir/firSlice.ts`
- Modify: `src/desktop/persistence.ts`, `src/desktop/store.ts`
- Test: `src/desktop/fir/import.test.ts`, `src/desktop/fir/firSlice.test.ts`, `src/desktop/persistence.test.ts`

**Interfaces:**
- Consumes: `FirData`, `emptyFirData`, `BuiltLevels` from `./types`. `progressImported` comes from `../tracker/trackerSlice`, and `isPlainObject` from `../tracker/import`.
- Produces:
  - `parseHideoutViewerProgress(text: string): { built: BuiltLevels; owned: Record<string, number> }`. It throws `"Not a JSON file."`, `"Not a Hideout Viewer progress file."` (anything without object `built` and `owned`) or `` `Unsupported progress version: ${v}.` `` (anything but 1). It keeps positive whole numbers only.
  - `sanitizeFirData(raw: unknown): FirData`. Each field falls back on its own. `built` keeps only positive whole levels. `owned` keeps only positive whole counts, uncapped. `showNonFir` is used only if it is a boolean.
  - `firSlice` has state `{ data: FirData; loaded: boolean }`. Its actions:
    - `firLoaded(FirData)`, which also sets `loaded`
    - `ownedSet({ sourceId: string; count: number })`, where 0 deletes the key
    - `builtSet(BuiltLevels)`
    - `showNonFirSet(boolean)`
    - `hideoutImported({ built, owned })`, which replaces `built` and merges `owned`
    - an extra reducer on the tracker's `progressImported`, which merges `payload.owned` into `owned`

    It exports `firReducer` and the actions.
  - `persistence.ts`:
    - `PersistedFile` becomes `{ settings: DesktopSettings; tracker: TrackerData; fir: FirData }`.
    - `FILE_VERSION` becomes 3. `parsePersisted` reads versions 1, 2 and 3.
    - `exportFileName(date: Date): string` gives `"tarkov-companion-progress-YYYY-MM-DD.json"` in local time.
    - `parseProgressFile(text: string): PersistedFile`. It throws `"Not a JSON file."`, `"Not a progress file from this app."` (not an object, or no number `version`, or no object `settings`) or `` `Made by a newer version of the app (file version ${v}).` `` (when `version` is above 3). Otherwise it returns `parsePersisted(text)`.
  - `store.ts` gains `fir: firReducer`.

- [ ] **Step 1: Write the failing tests**
  - `import.test.ts`:
    - `reads a Hideout Viewer export`: `{"version":1,"built":{"gen":1},"owned":{"gen-1-0":2,"x":0},"ui":{}}` gives `{ built: { gen: 1 }, owned: { "gen-1-0": 2 } }`.
    - `rejects bad JSON`, `rejects a Quest Viewer file` (it has `done` and no `built`), and `rejects another version`. Each checks the exact message.
  - `firSlice.test.ts`:
    - `sets and clears an owned count`
    - `replaces built levels`
    - `a Hideout Viewer import replaces built and merges owned`: from owned `{ a: 1, b: 2 }`, an import of `{ built: { gen: 2 }, owned: { b: 5 } }` gives owned `{ a: 1, b: 5 }`.
    - `a Quest Viewer import adds its owned counts`: `progressImported({ done: [], owned: { o1: 2 } })` sets `owned.o1` to 2.
  - `persistence.test.ts`. Update the existing expectations to carry `fir: emptyFirData` and `version: 3`, then add:
    - `copies a version 2 file's imported owned counts`: a v2 file with `tracker.imported.owned { o1: 2 }` and no `fir` gives `fir.owned { o1: 2 }`.
    - `keeps owned counts above any need`: `fir.owned { r: 99 }` reads back as 99.
    - `drops malformed fir fields`: `built: { a: 0, b: 2, c: "x" }`, `owned: "x"` and `showNonFir: 1` give `{ built: { b: 2 }, owned: {}, showNonFir: false }`.
    - The existing `round trip` test now includes a non-empty `fir`.
    - `export file name uses the local date`: `exportFileName(new Date(2026, 11, 3))` gives `"tarkov-companion-progress-2026-12-03.json"`.
    - `rejects a file that isn't the app's`: bad JSON, a Quest Viewer export and a Hideout Viewer export each throw the matching message.
    - `rejects a newer version`: version 4 throws.
    - `reads an exported file`: `parseProgressFile(serializePersisted(file))` equals `file`.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/fir/import.test.ts src/desktop/fir/firSlice.test.ts src/desktop/persistence.test.ts src/desktop/store.test.ts`
Expected: FAIL, because the new modules are missing and the file-format test expects version 3.

- [ ] **Step 3: Implement** `import.ts`, `sanitize.ts`, `firSlice.ts`, the persistence changes and the store line. In `parsePersisted`, when `raw.fir` is missing, seed `fir.owned` from the sanitized `tracker.imported?.owned`.

- [ ] **Step 4: Run the tests to see them pass**

Run: the same command as Step 2.
Expected: PASS.

- [ ] **Step 5: Commit (controller)**

```bash
git add src/desktop/fir/import.ts src/desktop/fir/import.test.ts src/desktop/fir/sanitize.ts src/desktop/fir/firSlice.ts src/desktop/fir/firSlice.test.ts src/desktop/persistence.ts src/desktop/persistence.test.ts src/desktop/store.ts
git commit -m "feat(desktop): save built levels and owned counts in progress.json v3"
```

---

### Task 4: Export command (wave 1)

**Files:**
- Modify: `src-tauri/src/state_file.rs`, `src-tauri/src/lib.rs`, `src/desktop/game-files/tauri-bridge.ts`
- Test: Rust tests in `state_file.rs`

**Interfaces:**
- Produces:
  - Rust:
    - `pub fn is_plain_json_name(name: &str) -> bool`. It is true only when the name ends in `.json`, has no `/`, `\` or `:`, does not start with `.`, and is not empty.
    - `pub fn write_new(dir: &Path, name: &str, contents: &str) -> io::Result<PathBuf>`. It writes `name`, or `stem (2).json`, `stem (3).json` and so on when that exists, and never overwrites.
    - The command `export_progress(app, file_name: String, contents: String) -> Result<String, String>` writes into `app.path().download_dir()`. It returns the full path, or the error `"bad-file-name"`. It is registered in `lib.rs`.
  - TS: `exportProgress(fileName: string, contents: string): Promise<string>` in `tauri-bridge.ts`, invoking `export_progress` with `{ fileName, contents }`.

- [ ] **Step 1: Write the failing Rust tests**
  - `write_new_never_overwrites`: write `a.json` twice, and the second call returns a path ending in `a (2).json`. The first file still holds the first contents.
  - `plain_json_name_rejects_paths`: `"x.json"` is true. `"..\\x.json"`, `"C:x.json"`, `"a/b.json"`, `".json"` and `"x.txt"` are false.

- [ ] **Step 2: Run them to see them fail**

Run: the Rust command from Global Constraints.
Expected: FAIL to compile, because the functions are missing.

- [ ] **Step 3: Implement** the Rust functions, the command and its registration, then `exportProgress`.

- [ ] **Step 4: Run the tests to see them pass**

Run: the Rust command from Global Constraints.
Expected: PASS, with 2 tests more than before.

- [ ] **Step 5: Commit (controller)**

```bash
git add src-tauri/src/state_file.rs src-tauri/src/lib.rs src/desktop/game-files/tauri-bridge.ts
git commit -m "feat(desktop): add a command that exports progress to Downloads"
```

---

### Task 5: Wire FIR data into the app and the Settings dialog (wave 2)

**Files:**
- Modify: `src/desktop/shell/DesktopApp.tsx`, `src/desktop/shell/SettingsDialog.tsx`

**Interfaces:**
- Consumes:
  - `firLoaded`, `hideoutImported`, `parseHideoutViewerProgress` (Task 3)
  - `exportFileName`, `parseProgressFile`, `serializePersisted`, `PersistedFile` (Task 3)
  - `exportProgress` (Task 4)
  - `trackerLoaded` (Stage 2)
- Produces:
  - New `SettingsDialog` props:
    - `onImportHideout(progress: { built: BuiltLevels; owned: Record<string, number> }): void`
    - `onExport(): Promise<string>`, which resolves to the saved path
    - `onReplaceProgress(file: PersistedFile): void`

- [ ] **Step 1: DesktopApp.**
  - On load, dispatch `firLoaded(file.fir)` next to `trackerLoaded`.
  - The saver runs only when `canSave && tracker.loaded && fir.loaded`, and writes `{ settings, tracker: trackerData, fir: firData }`.
  - `onExport` serializes the current state and calls `exportProgress(exportFileName(new Date()), text)`.
  - `onReplaceProgress(file)`:
    - dispatch `logsDirChanged` with `file.settings`
    - dispatch `trackerLoaded(file.tracker)`
    - dispatch `firLoaded(file.fir)`
    - close the dialog

- [ ] **Step 2: SettingsDialog.** Under the Quest Viewer import, add:
  - "Import Hideout Viewer progress…": a file input that calls `parseHideoutViewerProgress`. On success it calls `onImportHideout` and shows "Imported hideout progress: N stations built." On error it shows the message in red, as the quest import does.
  - "Export progress": calls `onExport` and shows "Saved to <path>." or "Export failed: <error>".
  - "Import progress file…":
    - It calls `parseProgressFile`. On error it shows the message.
    - On success it shows "Replace all progress with this file? It has N log events, M quest marks and K built hideout stations.", with the buttons "Replace" (calls `onReplaceProgress`) and "Keep current".

- [ ] **Step 3: Check types, lint and tests**

Run: `pnpm exec tsc --noEmit -p . 2>&1 | grep src/desktop/shell`, then `pnpm exec eslint src/desktop/shell`, then `pnpm exec rstest run src/desktop/shell`
Expected: no tsc lines, no eslint errors, all tests pass.

- [ ] **Step 4: Commit (controller)**

```bash
git add src/desktop/shell/DesktopApp.tsx src/desktop/shell/SettingsDialog.tsx
git commit -m "feat(desktop): load and save FIR data, import the hideout, export progress"
```

---

### Task 6: FIR items page (wave 2)

**Files:**
- Create: `src/desktop/fir/FirPage.tsx`, `src/desktop/fir/fir.css`

**Interfaces:**
- Consumes:
  - `firRows`, `clampOwned` (Task 2)
  - `builtLevel`, `setBuiltLevel` (Task 1)
  - `ownedSet`, `builtSet`, `showNonFirSet` (Task 3)
  - `selectTrackerView` and `state.tracker.data.faction` (Stage 2)
  - the fork's `useQuestsData` (`../../features/quests/index.js`), `useHideoutData` (`../../features/hideout/index.js`) and `useItemsData` (`../../features/items/index.js`)
- Produces: `export default function FirPage()`, with no props. Nothing imports it until Task 7.

- [ ] **Step 1: Items view** (the default). A toggle at the top switches between "Items" and "Hideout".
  - Controls: a search box, and a "Show non-FIR items" checkbox bound to `fir.showNonFir`.
  - Summary line: "N items still needed".
  - Rows use MUI Accordions with `unmountOnExit`, using the same dark style as `.desktop-quests` in `src/desktop/quests/quests.css`.
    - The header shows the icon (32 px), the name, a "not FIR" chip on rows with `fir: false`, and "have / need".
    - Rows with `have === need` get the class `fir-row-done` (opacity 0.5).
    - The details list each source: its label, its conditions joined with " · ", and a number field (0 to need) that dispatches `ownedSet({ sourceId, count: clampOwned(value, need) })`.
  - Hints:
    - "Loading item and hideout data…" while items, hideout or quests are not loaded yet. It never shows an empty list as if nothing were needed.
    - "Could not load item or hideout data." when a fetch failed.
    - "Nothing left to collect." when no row is open and the search is empty.
    - "No items match." when a search finds nothing.

- [ ] **Step 2: Hideout view.**
  - One line per station, A→Z, with a select: "Not built", "Level 1" … "Level N". Its value is `builtLevel(...)`.
  - On change it runs `setBuiltLevel`, then dispatches `builtSet(result.built)`.
  - When `alsoBuilt` is not empty, it shows "Also marked built: Generator 1, Vents 1." until the next change.

- [ ] **Step 3: Check types and lint**

Run: `pnpm exec tsc --noEmit -p . 2>&1 | grep src/desktop/fir`, then `pnpm exec eslint src/desktop/fir`
Expected: no tsc lines, no eslint errors.

- [ ] **Step 4: Commit (controller)**

```bash
git add src/desktop/fir/FirPage.tsx src/desktop/fir/fir.css
git commit -m "feat(desktop): add the FIR items page"
```

---

### Task 7: FIR tab and route

**Files:**
- Modify: `src/desktop/shell/DesktopApp.tsx`, `src/desktop/shell/desktop.css` (only if the third tab needs it)

- [ ] **Step 1:**
  - DesktopApp gets a third tab button, "FIR items", which goes to `/fir`.
  - The route lazy-loads `FirPage` as the Quests page does.
  - The map picker is hidden whenever the path does not start with `/map/` (replacing `hidden={onQuests}`).
  - The Map tab is active only on `/map/...` paths.
- [ ] **Step 2: Check types, lint and the whole suite**

Run: `pnpm exec tsc --noEmit -p . 2>&1 | grep src/desktop`, then `pnpm exec eslint src/desktop`, then `pnpm exec rstest run src/desktop`
Expected: no tsc lines, no eslint errors, all tests pass.

- [ ] **Step 3: Commit**

```bash
git add src/desktop/shell/DesktopApp.tsx src/desktop/shell/desktop.css
git commit -m "feat(desktop): add the FIR items tab"
```

---

### Task 8: Check it in the running app

**Files:** none unless a check fails. A fix gets a failing test first, then its own commit.

- [ ] **Step 1:** Run `pnpm desktop:dev`. Open "FIR items" and check each of these:
  - Rows load with names and icons.
  - `have / need` matches the breakdown.
  - The non-FIR toggle adds separate "not FIR" rows from quests and the hideout.
- [ ] **Step 2:** In the Hideout view, raise one station, and check the "Also marked built" note names its prerequisites. That level's rows leave the Items list. Lower the station again: the rows come back with their owned counts.
- [ ] **Step 3:** Set an owned count. Close and reopen the app, and check the count is still there.
- [ ] **Step 4:** Export progress, and check the file appears in Downloads. Import it again through "Import progress file…", and check the confirmation's counts match.
- [ ] **Step 5:** Check the website build still works.

Run: `pnpm exec rsbuild build`
Expected: exit 0.

- [ ] **Step 6:** Full suite.

Run: `pnpm exec rstest run src/desktop src/features` and the Rust tests.
Expected: all pass.
