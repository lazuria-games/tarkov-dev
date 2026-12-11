# Desktop Stage 2: Quest Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The desktop app tracks quest states from the game's push-notification logs and manual marks, shows a Quests tab, and draws map pins only for the objectives that matter right now.

**Architecture:** A pure push-notifications parser turns log text into `questAccepted` / `questTurnedIn` events. The Stage 1 log follower also follows that log, and a history scan reads every session's push log at start. A pure rules module turns quests, events, manual marks and an imported Quest Viewer progress into a state (with its source) per quest. A pure pins module turns those states plus ticks and overrides into the list of objective ids that get a pin. A `tracker` Redux slice in a desktop-only store holds the data. One small change to the fork's `selectQuestsWithActive` lets that list drive `quest.active` / `objective.complete`, which the unchanged map page already uses to show or hide markers.

**Tech Stack:** Same as Stage 1: React 19, Redux Toolkit, MUI, rstest (jsdom), Tauri v2.

**Spec:** `docs/superpowers/specs/2026-12-11-desktop-companion-design.md` ("Stage 2: quest tracker", "Reading game files", "Saving progress"). Stage 1 plan: `docs/superpowers/plans/2026-12-11-desktop-stage-1-map.md`.

## Global Constraints

- Everything the player sees is in English. All code, comments and commit messages are in English.
- Game mode is fixed to `pve`. Data comes only from the fork's data layer (`json.tarkov.dev`).
- Never write anything in the game's folders. Game files are read only through the Stage 1 commands `list_dir` / `read_appended`.
- Changes to existing fork files: only `src/features/quests/index.js` (one input selector and one branch). The website's behaviour must not change.
- Every quest state shows where it came from: `log`, `manual` or `inferred`.
- Between a log event and a manual mark, the most recent wins (ties go to the manual mark). Inferred states never override either.
- Pin overrides stay put when log events arrive, until the player picks "Automatic".
- Test fixtures never contain account, session or dialog ids. Task ids are public game data and are fine.
- Tests: `pnpm exec rstest run src/desktop`; Rust: `cargo test --manifest-path src-tauri/Cargo.toml` (needs `~/.cargo/bin` on PATH).

## Calls made in this plan (the spec left them to the builder)

- **No change to the map page.** The spec allowed a per-objective hide/show on the map. Instead it lives in the Quests tab, and the app turns the map's existing "only active tasks" view on at first run. That leaves one touch point instead of two.
- **A desktop-only Redux store** (`src/desktop/store.ts`) with every website slice plus `tracker`. The website store (`src/store.ts`) is not changed. A test fails if the website gains a slice that the desktop store lacks.
- **Times are epoch milliseconds** for quest events and manual marks. Log header times are parsed as local time.
- **History:** every start reads all sessions' push logs again and de-duplicates by `(type, taskId, at)`. The files are small (tens of KB).
- **Deferred to Stage 3:** export/import of the whole `progress.json`. Stage 2 only imports a Quest Viewer `quest-progress-*.json`, and keeps its `owned` counts unused for Stage 3.

## Review Focus

1. **A push-notification JSON block cut in half by a read:** it is re-read whole on the next poll, never lost and never parsed twice. *(Task 1 test `leaves an unfinished block`, Task 2 test `re-reads an unfinished push block`)*
2. **An old manual mark against a newer log event (and the reverse):** the newer one wins. *(Task 3 tests `log after manual wins`, `manual after log wins`)*
3. **A quest from the logs that the data doesn't have:** it is ignored for states and counted in the status strip. *(Task 3 test `unknown task ids are counted`)*
4. **A progress file from Stage 1 (`version: 1`) or a damaged one:** settings are kept, and the tracker starts empty instead of crashing. *(Task 5 tests `reads a version 1 file`, `drops malformed tracker fields`)*
5. **The website without the tracker:** `selectQuestsWithActive` returns exactly what it did before. *(Task 6 test `website state is unchanged`)*

---

## File Structure

```
src/desktop/
├─ game-files/
│  ├─ types.ts                 + QuestEvent, GameEvent
│  ├─ push-notifications.ts    parsePushNotifications(text) → { events, rest }
│  ├─ log-sessions.ts          + pushLogFiles(files)
│  ├─ log-follower.ts          follows the application AND push logs; emits GameEvent[]
│  └─ log-history.ts           readQuestHistory(deps, logsDir) → QuestEvent[]
├─ tracker/
│  ├─ types.ts                 TrackerData, QuestState, QuestStatus, TrackerQuest...
│  ├─ rules.ts                 questStatuses(quests, data) → { statuses, unknownEventCount }
│  ├─ pins.ts                  shownObjectiveIds(quests, statuses, data) → string[]
│  ├─ import.ts                parseQuestViewerProgress(text) → ImportedProgress
│  ├─ trackerSlice.ts          Redux slice `tracker`
│  └─ selectors.ts             selectTrackerView(state)
├─ store.ts                    desktop store = website reducers + tracker
├─ persistence.ts              version 2 file: { settings, tracker }
├─ quests/QuestsPage.tsx       Quests tab
└─ shell/…                     tabs, saver, faction + import in Settings, status counts
src/features/quests/index.js   touch point: tracker pins drive active/complete
```

---

### Task 1: Push-notifications parser

**Files:**
- Modify: `src/desktop/game-files/types.ts`
- Create: `src/desktop/game-files/push-notifications.ts`
- Test: `src/desktop/game-files/push-notifications.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type QuestEvent = { type: "questAccepted" | "questTurnedIn"; taskId: string; at: number };
  export type GameEvent = RaidMapLoaded | QuestEvent;
  export function parsePushNotifications(text: string): { events: QuestEvent[]; rest: string };
  export function questEventKey(event: QuestEvent): string; // `${type}|${taskId}|${at}`
  ```

Format (from the real logs, 1,285 blocks checked): a header line
`2026-12-07 09:45:52.575|1.3.5.1.48982|Info|push-notifications|Got notification | ChatMessageReceived`
followed by a pretty-printed JSON object that starts with `{` alone on a line. Quest messages have
`message.type` and `message.templateId: "<24-hex taskId> <key>"`:
- `type 10` and key `description` → `questAccepted`
- `type 12` and key `successMessageText` → `questTurnedIn`
- any other type/key (4/"0", 8/"2"...) → no event.

`at` = `new Date("2026-12-07T09:45:52.575").getTime()` (local time) from the block's header line. `rest` is the text from the last header whose JSON block does not parse yet (it is still being written). It is `""` when every block parsed. A block that is complete (followed by another header) but still not valid JSON is skipped, so it can't stall the reader.

- [ ] **Step 1: Write the failing tests**

Build the input with a helper `block(time, type, templateId)` that writes a header plus a JSON object with fake masked fields (`"dialogId": "<masked>"`). Tests:
- `accepted and turned in`: type 10 `"5936d90786f7742b1420ba5b description"` at 09:45:52.575, then type 12 `"5936d90786f7742b1420ba5b successMessageText"` → `[{type:"questAccepted", taskId:"5936d90786f7742b1420ba5b", at: new Date("2026-12-07T09:45:52.575").getTime()}, {type:"questTurnedIn", …}]`, `rest === ""`.
- `ignores other messages`: type 4 templateId `"… 0"` and a `ChatMessageReceived` header without a quest → no events.
- `leaves an unfinished block`: one full block, then a header plus half its JSON → one event, `rest` starts with the second header line.
- `skips a broken complete block`: a header with `{ not json`, followed by a good block → one event, `rest === ""`.
- `handles CRLF`: the same as the first test with `\r\n` line ends.
- `questEventKey` returns `"questAccepted|5936d90786f7742b1420ba5b|<ms>"`.

- [ ] **Step 2: Run the tests and see them fail**

Run: `pnpm exec rstest run src/desktop/game-files/push-notifications.test.ts`
Expected: FAIL, "Cannot find module './push-notifications'".

- [ ] **Step 3: Implement `parsePushNotifications` and add the types to `types.ts`**

Split on header lines (`/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}\.\d{3})\|[^|]*\|[^|]*\|push-notifications\|.*$/m`). The JSON of a block is the text between its header and the next header. Use `JSON.parse` in a try block; only the *last* block may go to `rest`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `pnpm exec rstest run src/desktop/game-files/push-notifications.test.ts`
Expected: 6 passed.

- [ ] **Step 5: Commit**

```bash
git add src/desktop/game-files/types.ts src/desktop/game-files/push-notifications.ts src/desktop/game-files/push-notifications.test.ts
git commit -m "feat(desktop): parse quest events from the push-notifications log"
```

---

### Task 2: Follow the push log and read the history

**Files:**
- Modify: `src/desktop/game-files/log-sessions.ts`, `src/desktop/game-files/log-follower.ts`, `src/desktop/game-files/log-follower.test.ts`
- Create: `src/desktop/game-files/log-history.ts`
- Test: `src/desktop/game-files/log-history.test.ts`, `src/desktop/game-files/log-sessions.test.ts`

**Interfaces:**
- Consumes: `parsePushNotifications`, `QuestEvent`, `GameEvent` (Task 1); Stage 1 `FollowerDeps`, `newestSession`, `applicationLogFile`.
- Produces:
  ```ts
  export function pushLogFiles(files: string[]): string[];           // log-sessions.ts, index order
  export function utf8Length(text: string): number;                  // log-follower.ts
  // LogFollower: constructor unchanged except onEvents: (events: GameEvent[]) => void
  export function readQuestHistory(deps: FollowerDeps, logsDir: string): Promise<QuestEvent[]>;
  ```

`pushLogFiles` returns the names matching `push-notifications_(\d+)\.log$`, sorted by that index. The follower keeps a second offset for the newest push file of the current session. After each read it sets `offset = nextOffset - utf8Length(rest)`, so an unfinished block is read again. A new session resets both offsets to 0, as Stage 1 did. Both kinds of events go out in one `onEvents` call per poll, in file order: application events first, then push events.

`readQuestHistory` lists every session folder that `newestSession`'s pattern accepts and sorts them oldest first. For each push file it calls `readAppended` from 0, repeating while `nextOffset` advances (files can exceed `MAX_READ`), and returns all events in order. A missing logs folder gives `[]`. A session folder that fails to list is skipped.

- [ ] **Step 1: Write the failing tests**

- `log-sessions.test.ts` → `push log files in index order`: `["x push-notifications_001.log", "x application_000.log", "x push-notifications_000.log"]` → `["x push-notifications_000.log", "x push-notifications_001.log"]`.
- `log-follower.test.ts` (reuse `fakeFiles`; add the push file to the session folder):
  - `emits quest events`: a type-10 block in the push file → one batch holding a `questAccepted`.
  - `re-reads an unfinished push block`: the poll sees a half block (no event), the file is completed, the next poll emits exactly one event.
  - The existing Stage 1 tests keep passing with `GameEvent[]` batches.
- `log-history.test.ts`:
  - `reads every session oldest first`: two sessions, each with one push file holding one event → the older session's event comes first.
  - `missing folder gives no history` → `[]`.

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm exec rstest run src/desktop/game-files`
Expected: FAIL. The new tests fail on missing exports (`pushLogFiles`, `log-history`) or on no quest events, and the Stage 1 tests still pass.

- [ ] **Step 3: Implement `pushLogFiles`, the second stream in `LogFollower`, `utf8Length` (`new TextEncoder().encode(text).length`) and `readQuestHistory`**

- [ ] **Step 4: Run them and see them pass**

Run: `pnpm exec rstest run src/desktop`
Expected: all pass (Stage 1's 28 plus the new ones).

- [ ] **Step 5: Commit**

```bash
git add src/desktop/game-files
git commit -m "feat(desktop): follow the push-notifications log and read quest history"
```

---

### Task 3: Quest state rules

**Files:**
- Create: `src/desktop/tracker/types.ts`, `src/desktop/tracker/rules.ts`
- Test: `src/desktop/tracker/rules.test.ts`

**Interfaces:**
- Consumes: `QuestEvent` (Task 1).
- Produces (`types.ts`):
  ```ts
  export type Faction = "USEC" | "BEAR";
  export type ManualState = "notStarted" | "accepted" | "turnedIn" | "failed";
  export type QuestState = "locked" | "available" | "accepted" | "readyToTurnIn" | "turnedIn" | "failed";
  export type StateSource = "log" | "manual" | "inferred";
  export type QuestStatus = { state: QuestState; source: StateSource };
  export type PinOverride = "shown" | "hidden";
  export type ImportedProgress = { done: string[]; owned: Record<string, number> };
  export type TrackerData = {
      faction: Faction;                                   // default "USEC"
      events: QuestEvent[];                               // de-duplicated, sorted by at
      marks: Record<string, { state: ManualState; at: number }>;
      ticked: string[];                                   // objective ids
      pinOverrides: Record<string, PinOverride>;          // quest id or objective id
      imported: ImportedProgress | null;
  };
  export const emptyTrackerData: TrackerData;
  // The fields the rules read from the store's quest objects (state.quests.data.tasks).
  export type TrackerQuest = {
      id: string;
      factionName: string;                                // "Any" | "USEC" | "BEAR"
      taskRequirements: { task: { id: string }; status: string[] }[];
      failConditions: { type: string; task?: string; status?: string[] }[];
      objectives: { id: string; optional: boolean }[];
  };
  ```
- Produces (`rules.ts`):
  ```ts
  export function questStatuses(quests: TrackerQuest[], data: TrackerData):
      { statuses: Map<string, QuestStatus>; unknownEventCount: number };
  ```

Rules, in order (they follow the spec and `_MINION/databuilder/quest_viewer.js`):
1. **Direct state.** For each quest, take its latest log event (`questAccepted` → accepted, `questTurnedIn` → turnedIn) and its manual mark, and keep the later one by `at`. A tie goes to the manual mark. Source is `log` or `manual`. Events for ids missing from `quests` are skipped and counted in `unknownEventCount`.
2. **Cascade.** From every quest whose direct state is accepted or turnedIn, and from every `imported.done` id, walk `taskRequirements` whose status is exactly "must complete": it includes `"complete"` and includes neither `"active"` nor `"failed"`. Every reached quest without a direct state becomes turnedIn / `inferred`. Imported ids themselves are turnedIn / `inferred` too, unless they have a direct state. Do not walk into a quest of the other faction.
3. **Failed.** A quest without a direct or cascaded state whose `failConditions` include `{type:"taskStatus", task: X, status contains "complete"}`, where X is turnedIn after steps 1–2, becomes failed / `inferred`.
4. **Ready.** An accepted quest (any source) whose every non-optional objective is in `ticked` becomes readyToTurnIn and keeps its source.
5. **The rest** (no state yet, or manual `notStarted`): available if every `taskRequirements` entry is met, otherwise locked. Source is `manual` for a `notStarted` mark and `inferred` otherwise. An entry is met when any of its statuses holds for the required quest: `complete` → turnedIn; `active` → accepted, readyToTurnIn or turnedIn; `failed` → failed. A requirement on a quest of the other faction counts as met. A quest of the other faction (`factionName` neither "Any" nor `data.faction`) is always locked / `inferred`.

- [ ] **Step 1: Write the failing tests**

Use a small fixture of hand-written quests: `A` (no requirements), `B` (requires A complete), `C` (requires B complete, two objectives, one optional), `D` (fails if A complete), `E` (BEAR only), `F` (requires A `["active","complete"]`). Tests:
- `untouched quests`: A available, B locked; both `inferred`.
- `log accepted`: an accepted event for B → B accepted / `log`; A turnedIn / `inferred` (cascade).
- `log after manual wins`: manual B turnedIn at 100, log accepted at 200 → accepted / `log`.
- `manual after log wins`: log accepted at 100, manual notStarted at 200 → available / `manual` (A is not cascaded, because B's direct state is notStarted).
- `tie goes to manual`: both at 100 → manual.
- `fail condition`: A turnedIn → D failed / `inferred`.
- `active requirement`: A accepted → F available; A untouched → F locked.
- `ready to turn in`: C accepted with only the non-optional objective ticked → readyToTurnIn.
- `other faction`: with faction USEC, E is locked and is not cascaded into.
- `imported done`: `imported.done = ["B"]` → B and A turnedIn / `inferred`. A log event for B at any time still wins over the import.
- `unknown task ids are counted`: an event for `"ffffffffffffffffffffffff"` → `unknownEventCount === 1`, no status for it.

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm exec rstest run src/desktop/tracker/rules.test.ts`
Expected: FAIL, "Cannot find module './rules'".

- [ ] **Step 3: Implement `types.ts` and `rules.ts`**

- [ ] **Step 4: Run them and see them pass**

Run: `pnpm exec rstest run src/desktop/tracker/rules.test.ts`
Expected: 11 passed.

- [ ] **Step 5: Commit**

```bash
git add src/desktop/tracker/types.ts src/desktop/tracker/rules.ts src/desktop/tracker/rules.test.ts
git commit -m "feat(desktop): work out quest states from logs, marks and prerequisites"
```

---

### Task 4: Which objectives get a pin

**Files:**
- Create: `src/desktop/tracker/pins.ts`
- Test: `src/desktop/tracker/pins.test.ts`

**Interfaces:**
- Consumes: `TrackerQuest`, `QuestStatus`, `TrackerData` (Task 3).
- Produces:
  ```ts
  export function shownObjectiveIds(
      quests: TrackerQuest[], statuses: Map<string, QuestStatus>, data: TrackerData,
  ): string[]; // sorted
  ```

For each objective, the first rule that applies decides:
1. the objective's own override;
2. its quest's override;
3. automatic: shown when the quest is accepted or readyToTurnIn and the objective is not ticked.

- [ ] **Step 1: Write the failing tests**

- `accepted quest shows unticked objectives`: C accepted with objective c1 ticked → `["c2"]`.
- `other states show nothing`: available, locked, turnedIn and failed quests → `[]`.
- `quest override shows a turned-in quest`: `pinOverrides[C] = "shown"` with C turned in → both objectives.
- `objective override beats quest override`: quest shown, c1 hidden → `["c2"]`.
- `objective override shows a ticked objective`: C accepted, c1 ticked, `pinOverrides[c1] = "shown"` → `["c1","c2"]`.

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm exec rstest run src/desktop/tracker/pins.test.ts`
Expected: FAIL, "Cannot find module './pins'".

- [ ] **Step 3: Implement `shownObjectiveIds`**

- [ ] **Step 4: Run them and see them pass**

Expected: 5 passed.

- [ ] **Step 5: Commit**

```bash
git add src/desktop/tracker/pins.ts src/desktop/tracker/pins.test.ts
git commit -m "feat(desktop): decide which quest objectives get a map pin"
```

---

### Task 5: Tracker slice, Quest Viewer import and the version 2 progress file

**Files:**
- Create: `src/desktop/tracker/trackerSlice.ts`, `src/desktop/tracker/import.ts`
- Modify: `src/desktop/persistence.ts`, `src/desktop/persistence.test.ts`
- Test: `src/desktop/tracker/trackerSlice.test.ts`, `src/desktop/tracker/import.test.ts`

**Interfaces:**
- Consumes: `TrackerData`, `emptyTrackerData`, `ManualState`, `PinOverride`, `Faction`, `ImportedProgress` (Task 3); `QuestEvent`, `questEventKey` (Task 1).
- Produces:
  ```ts
  // trackerSlice.ts — slice name "tracker"
  export type TrackerSliceState = { data: TrackerData; loaded: boolean; shownObjectiveIds: string[] };
  export const trackerReducer;
  export const {
      trackerLoaded,        // (data: TrackerData) → loaded = true
      logEventsReceived,    // (events: QuestEvent[]) → merged, de-duplicated by questEventKey, sorted by at
      questMarked,          // ({ questId: string; state: ManualState | null; at: number }) → null removes the mark
      objectiveTicked,      // ({ objectiveId: string; ticked: boolean })
      pinOverrideSet,       // ({ id: string; value: PinOverride | null }) → null removes it
      factionSet,           // (faction: Faction)
      progressImported,     // (imported: ImportedProgress)
      pinsComputed,         // (ids: string[])
  } = trackerSlice.actions;
  // import.ts
  export function parseQuestViewerProgress(text: string): ImportedProgress; // throws Error with an English message
  // persistence.ts (replaces the Stage 1 API)
  export type PersistedFile = { settings: DesktopSettings; tracker: TrackerData };
  export function parsePersisted(text: string | null): PersistedFile;
  export function serializePersisted(file: PersistedFile): string;     // { version: 2, settings, tracker }
  export function loadPersisted(): Promise<PersistedFile>;
  export function savePersisted(file: PersistedFile): Promise<void>;
  ```

`parseQuestViewerProgress` accepts what `quest_viewer.js` exports: `{ version: 1, done: string[], owned: { [deliveryId]: positive integer } }`. It throws `"Not a JSON file."`, `"Not a Quest Viewer progress file."` or `"Unsupported progress version: <v>."`. `done` keeps only strings; `owned` keeps only positive integers. Stage 1 code that called `loadDesktopSettings` / `saveDesktopSettings` moves to the new API in Task 7. Until then the old two functions stay as thin wrappers, so the app keeps building.

`parsePersisted` rules: `null` or bad JSON → defaults. A `version: 1` file → its settings plus `emptyTrackerData`. In `tracker`, each field that has the wrong shape falls back to its default on its own:
- `faction`: one of `"USEC"`, `"BEAR"`
- `events`: entries with a known `type`, a 24-hex `taskId` and a number `at`
- `marks`: entries with a known state and a number `at`
- `ticked`: strings
- `pinOverrides`: `"shown"` or `"hidden"`
- `imported`: as `parseQuestViewerProgress` would keep it

- [ ] **Step 1: Write the failing tests**

- `trackerSlice.test.ts`:
  - `merges and de-duplicates events`: the same event twice, plus an older one → 2 events, sorted.
  - `questMarked null removes the mark`.
  - `objectiveTicked toggles`.
  - `pinOverrideSet null removes it`.
  - `trackerLoaded sets loaded`.
- `import.test.ts`:
  - `reads a Quest Viewer export`.
  - `rejects bad JSON` (message `"Not a JSON file."`).
  - `rejects another file` (`{version:1, done: []}` without owned → `"Not a Quest Viewer progress file."`).
  - `rejects another version`.
  - `drops bad owned counts` (`{a: 2, b: -1, c: "x"}` → `{a: 2}`).
- `persistence.test.ts`:
  - Keep Stage 1's fallback tests on the new API.
  - Add `reads a version 1 file` (`{version:1, settings:{logsDir:"D:\\Logs"}}` → logsDir kept, tracker empty).
  - Add `drops malformed tracker fields` (`events: "x"`, `faction: "SCAV"` → defaults, valid `ticked` kept).
  - Add `round trip` (serialize, then parse → equal).

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm exec rstest run src/desktop`
Expected: the new files fail on missing modules and the persistence tests fail on missing exports. Earlier tests pass.

- [ ] **Step 3: Implement the slice, the import parser and the version 2 persistence**

- [ ] **Step 4: Run them and see them pass**

Run: `pnpm exec rstest run src/desktop`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/desktop/tracker src/desktop/persistence.ts src/desktop/persistence.test.ts
git commit -m "feat(desktop): keep tracker progress and import Quest Viewer progress"
```

---

### Task 6: Desktop store and the quests selector touch point

**Files:**
- Create: `src/desktop/store.ts`, `src/desktop/tracker/selectors.ts`
- Modify: `src/features/quests/index.js` (`selectQuestsWithActive` only)
- Test: `src/desktop/store.test.ts`, `src/desktop/tracker/quests-selector.test.ts`

**Interfaces:**
- Consumes: `trackerReducer`, `TrackerSliceState` (Task 5); `questStatuses` (Task 3); `shownObjectiveIds` (Task 4).
- Produces:
  ```ts
  // store.ts
  const desktopStore; export default desktopStore;   // every reducer of src/store.ts + tracker
  export type DesktopRootState = ReturnType<typeof desktopStore.getState>;
  // selectors.ts (createSelector, memoized)
  export const selectTrackerView: (state: DesktopRootState) => {
      statuses: Map<string, QuestStatus>; shownObjectiveIds: string[]; unknownEventCount: number;
  }; // reads state.quests.data.tasks and state.tracker.data
  ```
- Contract with the fork (written as a comment at the touch point): when `state.tracker?.shownObjectiveIds` is an array, `selectQuestsWithActive` sets `objective.complete = !shown.has(objective.id)` and `quest.active = quest.objectives.some(o => shown.has(o.id))`. When it is `undefined` (the website), nothing changes. The map then draws `active-quest-marker` exactly for shown objectives, and the "only active tasks" view hides the rest.

- [ ] **Step 1: Write the failing tests**

- `store.test.ts` → `desktop store has every website slice`: `Object.keys(websiteStore.getState())` are all in `desktopStore.getState()`, plus `"tracker"`.
- `quests-selector.test.ts`: build a plain state object with `quests.data.tasks` (two quests: q1 with objectives o1, o2 and q2 with o3, each using the fields the selector reads: `trader:{id}`, `objectives`, `taskRequirements: []`, `traderRequirements: []`, `startRewards`/`finishRewards`/`failureOutcome` with `skillLevelReward: []`), `traders.data: []`, `items.data: { handbook: {} }` and `settings: { gameMode: "pve", pve: { completedQuests: [], failedQuests: [], objectivesCompleted: [], useTarkovTracker: false } }`.
  - `website state is unchanged`: no `tracker` key → every quest active, every objective `complete: false` (what the selector returns today).
  - `tracker pins drive active and complete`: `tracker.shownObjectiveIds = ["o2"]` → q1 active, o1 complete, o2 not complete, q2 not active, o3 complete.

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm exec rstest run src/desktop/store.test.ts src/desktop/tracker/quests-selector.test.ts`
Expected: FAIL. The store module is missing, and the pins test fails because the selector ignores `tracker`.

- [ ] **Step 3: Implement**

`src/desktop/store.ts` imports the same reducers as `src/store.ts` and adds `tracker: trackerReducer`, with the same middleware options. In `src/features/quests/index.js`:
- add the input selector `const selectTrackerPins = (state) => state.tracker?.shownObjectiveIds;` with the contract comment;
- add it to `selectQuestsWithActive`'s inputs;
- set `objective.complete` and `quest.active` from it when it is an array.

No other line in the file changes.

- [ ] **Step 4: Run them and see them pass**

Run: `pnpm exec rstest run src/desktop` and `pnpm exec rstest run src/features`
Expected: all pass. The website's own tests are unchanged.

- [ ] **Step 5: Commit (the touch point gets its own commit, as the spec asks)**

```bash
git add src/desktop/store.ts src/desktop/store.test.ts src/desktop/tracker/selectors.ts
git commit -m "feat(desktop): add the desktop store and tracker view selector"
git add src/features/quests/index.js src/desktop/tracker/quests-selector.test.ts
git commit -m "feat(quests): let the desktop tracker decide which objectives are active"
```

---

### Task 7: Wire the tracker into the app

**Files:**
- Modify: `src/desktop/index.tsx`, `src/desktop/shell/DesktopApp.tsx`, `src/desktop/shell/SettingsDialog.tsx`, `src/desktop/shell/StatusStrip.tsx`, `src/desktop/shell/status-text.test.ts`, `src/desktop/desktop-state.ts` (events now `GameEvent[]`; only `raidMapLoaded` events change `raid`)
- Create: `src/desktop/shell/map-defaults.ts`
- Test: `src/desktop/shell/map-defaults.test.ts`, `src/desktop/desktop-state.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces:
  ```ts
  export function seedMapSettings(storage: Storage): void; // map-defaults.ts
  export function statusText(state: DesktopState, mapName: (key: string) => string,
      quests?: { accepted: number; unknownEvents: number }): string;
  ```

Behaviour:
- `index.tsx` uses `desktopStore` instead of `#src/store` and calls `seedMapSettings(localStorage)` before rendering. When `savedMapSettings` is missing, it writes the map page's defaults with `showOnlyActiveTasks: true`. An existing value is left alone, because the player may have turned the view off.
- `DesktopApp`:
  - Loads `loadPersisted()` once and dispatches `settingsLoaded` and `trackerLoaded`.
  - Then, for each logs folder: `setReadRoots`, `readQuestHistory` → `logEventsReceived`, and starts the follower. Follower batches are split: `raidMapLoaded` events go to the desktop reducer, quest events to `logEventsReceived`.
  - Calls `useQuestsData()` so quests load even before the map is opened.
  - Dispatches `pinsComputed(view.shownObjectiveIds)` when `selectTrackerView`'s list changes (by content).
  - Saves `{ settings, tracker.data }` with `savePersisted` 500 ms after the last change, and only after loading finished.
- `SettingsDialog`:
  - Adds a "Faction" select (USEC/BEAR), which dispatches `factionSet`.
  - Adds an "Import Quest Viewer progress…" file input. It reads the file with `File.text()`, runs `parseQuestViewerProgress`, and dispatches `progressImported`. A parse error shows under the button in red.
  - Save no longer writes the file itself, because the saver does.
- Status strip: after the raid part, add `Quests: <accepted> accepted`. When `unknownEvents > 0`, add `· <n> log events for unknown quests`.

- [ ] **Step 1: Write the failing tests**

- `map-defaults.test.ts`:
  - `seeds only-active on first run`: an empty `localStorage` → stored `showOnlyActiveTasks === true` and `hiddenTasks` deep-equals `[]`.
  - `keeps the player's setting`: an existing value with `showOnlyActiveTasks: false` is unchanged.
- `status-text.test.ts`: add `quest counts` → `"Logs: watching · Quests: 3 accepted · 2 log events for unknown quests"`.
- `desktop-state.test.ts`: add `quest events don't move the map`: a batch with only a `questAccepted` leaves `raid` and `lastUnknownMap` as they were.

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm exec rstest run src/desktop`
Expected: the three new tests fail.

- [ ] **Step 3: Implement the wiring above**

- [ ] **Step 4: Run them and see them pass**

Run: `pnpm exec rstest run src/desktop` and `pnpm exec tsc --noEmit -p . 2>&1 | grep src/desktop`
Expected: all pass; no type errors in `src/desktop`.

- [ ] **Step 5: Commit**

```bash
git add src/desktop
git commit -m "feat(desktop): track quests from the logs and drive map pins"
```

---

### Task 8: Quests tab

**Files:**
- Create: `src/desktop/quests/QuestsPage.tsx`, `src/desktop/quests/quest-list.ts`, `src/desktop/quests/quests.css`
- Modify: `src/desktop/shell/DesktopApp.tsx` (a "Quests" tab next to "Map", route `/quests`)
- Test: `src/desktop/quests/quest-list.test.ts`

**Interfaces:**
- Consumes: `selectTrackerView` (Task 6); `questMarked`, `objectiveTicked`, `pinOverrideSet` (Task 5); `useQuestsData()` for names, trader names and objective descriptions.
- Produces:
  ```ts
  export type QuestFilter = "all" | "active" | QuestState;   // "active" = accepted or readyToTurnIn
  export function questGroups(
      quests: { id: string; name: string; trader: { name?: string }; factionName: string }[],
      statuses: Map<string, QuestStatus>,
      options: { filter: QuestFilter; search: string; faction: Faction },
  ): { trader: string; quests: string[] }[]; // traders A→Z, quests A→Z, quest ids
  ```

`questGroups` drops quests of the other faction, keeps those matching the filter whose name contains the search (case-insensitive, trimmed), and drops empty traders.

The page has:
- a top row with a state filter (default "active") and a search box;
- per trader, a heading;
- per quest, a collapsed row showing its name, a state badge with the source (`Accepted · log`), a "State" select (Automatic / Not started / Accepted / Turned in / Failed → `questMarked`, Automatic = `null`, `at: Date.now()`), and a "Pins" select (Automatic / Show / Hide → `pinOverrideSet`);
- inside an expanded quest, one checkbox per objective (description, "(optional)" when optional) and the same Pins select per objective.

Labels: states read "Locked", "Available", "Accepted", "Ready to turn in", "Turned in", "Failed"; sources read "log", "manual", "inferred". When the tracker has no events, no marks and no import, a one-line hint at the top says: "No quest history yet. Play with the app open, or import Quest Viewer progress in Settings."

- [ ] **Step 1: Write the failing tests**

`quest-list.test.ts`:
- `groups by trader A to Z`.
- `active filter keeps accepted and ready`.
- `search ignores case and spaces`.
- `drops the other faction`.
- `drops empty traders`.

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm exec rstest run src/desktop/quests`
Expected: FAIL, missing module.

- [ ] **Step 3: Implement `questGroups`, then the page and the tab**

- [ ] **Step 4: Run them and see them pass; lint**

Run: `pnpm exec rstest run src/desktop` and `pnpm exec eslint src/desktop`
Expected: all pass; no lint errors.

- [ ] **Step 5: Commit**

```bash
git add src/desktop
git commit -m "feat(desktop): add the Quests tab"
```

---

### Task 9: Check it in the running app

**Files:** none unless a check fails.

- [ ] **Step 1: Start the app**

Run (background, with the cargo PATH prefix): `pnpm desktop:dev`
Expected: the window opens on the last raid's map, and the status strip shows `Quests: <n> accepted`, where n is the number of quests accepted in your real logs but not turned in.

- [ ] **Step 2: Compare against the logs**

Pick one quest with a type-10 event and no type-12 event in the real push logs. Expected: the Quests tab shows it as `Accepted · log`, and its objectives on its map are drawn, unless ticked. Pick one quest with a type-12 event. Expected: `Turned in · log`, and no pins.

- [ ] **Step 3: Manual controls**

- Tick an objective of an accepted quest. Expected: its pin disappears from the map.
- Set that quest's Pins to Hide. Expected: all its pins go.
- Set it back to Automatic. Expected: the unticked pins return.
- Restart the app. Expected: the ticks and overrides are still there (`progress.json` is `version: 2`).

- [ ] **Step 4: Website still builds**

Run: `pnpm exec rsbuild build`
Expected: exit 0.

- [ ] **Step 5: Commit fixes, if any were needed**

```bash
git add <the files the fixes touched>
git commit -m "fix(desktop): <what the check found>"
```
