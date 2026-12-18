# Desktop companion, Stage 1 (map on the second screen) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Tauri window on the second monitor that shows this fork's interactive map and switches to the raid's map by itself when the game loads a raid.

**Architecture:** A second rsbuild entry (`src/desktop/`) renders the fork's existing map page inside a small shell with a `MemoryRouter`. A Rust side offers read-only file commands and saves a state file. A log follower polls the game's newest `application` log, turns lines into `raidMapLoaded` events with pure parsers, and the shell navigates to that map.

**Tech Stack:** Tauri v2 (Rust), React 19, rsbuild 2, Redux Toolkit (the fork's store, unchanged), rstest, `cargo test`.

**Spec:** `docs/superpowers/specs/2026-12-11-desktop-companion-design.md` (Stage 1, "Window", "Reading game files", "Saving progress", "Language").

## Global Constraints

- All code, identifiers, comments, commit messages and UI text in English.
- Game mode fixed to `pve`. Interface and data language fixed to `en`.
- Game folders are read-only. No command may write, move or delete anything outside the app's data folder.
- Fixtures cut from real logs must mask account, profile, session, IP and port values.
- Existing fork files change only where a task says so. The website build (`pnpm build`) keeps working.
- Work on branch `feat/desktop-companion`. No AI attribution lines in commits.
- App name "Tarkov Companion", identifier `dev.lazuria.tarkov-companion`, dev server port `1420`.
- Default logs folder: `C:\Battlestate Games\Escape from Tarkov\Logs`.

## Review Focus

1. **Logs folder missing or wrong:** the status strip says so, the map stays usable, nothing crashes. *(Task 4 test `reports missing folder`)*
2. **The game is restarted while the app runs:** a new `log_*` folder appears, and the follower moves to it and reads it from the start. *(Task 4 test `switches to a newer session`)*
3. **A line is half written when the app reads it:** it is not parsed until it is complete. *(Task 3 test `stops at last newline`)*
4. **A map the table doesn't know** (hideout, Labs, a new map): the event has `mapKey: null`, the app stays on the current map, and the status shows the raw name. *(Task 2 test `unknown bundle`, Task 5 test `unknown map keeps current`)*
5. **A log file shorter than the saved offset** (rotated or replaced): reading restarts from 0. *(Task 3 test `restarts when file shrank`)*

---

## File Structure

```
src-tauri/                         created by `tauri init`, then:
  src/lib.rs                       builder: plugins, managed state, command registration
  src/game_files.rs                read-only commands: set_read_roots, list_dir, read_appended
  src/state_file.rs                load_state / save_state (atomic, .bak) in the app data folder
  capabilities/default.json        core + window-state permissions
  tauri.conf.json                  name, identifier, window, build commands
rsbuild.desktop.config.ts          extends rsbuild.config.ts for the desktop entry
src/desktop/
  index.tsx                        entry: i18n en, pve, theme, Provider, shell
  game-files/types.ts              event and status types
  game-files/map-ids.ts            game map name → fork map key
  game-files/application-log.ts    parse application log text into events
  game-files/log-sessions.ts       pick newest session folder and its application log
  game-files/log-follower.ts       polling follower (deps injected)
  game-files/tauri-bridge.ts       typed invoke wrappers
  desktop-state.ts                 reducer for settings, raid map, log status
  persistence.ts                   load/save the state file (version 1)
  shell/DesktopApp.tsx             router, map route, navigation on raid events
  shell/StatusStrip.tsx            status line
  shell/SettingsDialog.tsx         logs folder setting
  shell/desktop.css                shell layout
```

Fork files modified: `package.json` (scripts, deps), `.gitignore` (`build-desktop/`). Task 7 may add one export to `src/modules/api-request.mjs` (conditional).

---

### Task 1: Tauri scaffold and desktop entry

**Files:**
- Create: `src-tauri/**` (via CLI), `rsbuild.desktop.config.ts`, `src/desktop/index.tsx`
- Modify: `package.json`, `.gitignore`

**Interfaces:**
- Produces: scripts `desktop:web-dev`, `desktop:web-build`, `desktop:dev`, `desktop:build`, `tauri`; desktop entry at `src/desktop/index.tsx` served on `http://localhost:1420`, built to `build-desktop/`.

- [ ] **Step 1: Prerequisites (the player runs these; they need admin rights)**

```powershell
winget install --id Rustlang.Rustup
```

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

Verify in a new terminal: `rustc --version` and `cargo --version` print versions.

- [ ] **Step 2: Add Tauri packages**

Run: `pnpm add -D @tauri-apps/cli@^2` and `pnpm add @tauri-apps/api@^2`
Expected: both in `package.json`; `pnpm tauri --version` prints `tauri-cli 2.x`.

- [ ] **Step 3: Add scripts to `package.json`**

```json
"tauri": "tauri",
"desktop:web-dev": "node scripts/update-props.mjs && rsbuild dev -c rsbuild.desktop.config.ts",
"desktop:web-build": "node scripts/update-props.mjs && rsbuild build -c rsbuild.desktop.config.ts",
"desktop:dev": "tauri dev",
"desktop:build": "tauri build"
```

- [ ] **Step 4: Create `rsbuild.desktop.config.ts`**

`mergeRsbuildConfig(baseConfig, …)` from `@rsbuild/core`, with entry `{ index: "./src/desktop/index.tsx" }`, `output.distPath.root: "build-desktop"`, `server: { port: 1420, strictPort: true }`. Add `build-desktop/` to `.gitignore`.

- [ ] **Step 5: Scaffold Tauri**

Run:
```
pnpm tauri init --ci --app-name "Tarkov Companion" --window-title "Tarkov Companion" --frontend-dist ../build-desktop --dev-url http://localhost:1420 --before-dev-command "pnpm desktop:web-dev" --before-build-command "pnpm desktop:web-build"
```
Then in `src-tauri/tauri.conf.json` set `identifier` to `dev.lazuria.tarkov-companion` and the main window to `width: 1280, height: 900, minWidth: 800, minHeight: 600`.
Run: `pnpm tauri add window-state` (adds the Rust plugin, the JS package and the capability).
Run: `pnpm tauri icon public/android-chrome-512x512.png`.

- [ ] **Step 6: Placeholder entry `src/desktop/index.tsx`**

Renders `<p>Tarkov Companion</p>` into `#root` (the shared `public/index.html` template). Task 6 replaces it.

- [ ] **Step 7: Verify**

Run: `pnpm desktop:dev`
Expected: a window titled "Tarkov Companion" shows the text. Move it to the second monitor, close it, run again, and it reopens there with the same size.
Run: `pnpm build`
Expected: the website still builds.

- [ ] **Step 8: Commit**

```bash
git add package.json pnpm-lock.yaml .gitignore rsbuild.desktop.config.ts src/desktop/index.tsx src-tauri
git commit -m "feat(desktop): scaffold Tauri app with its own rsbuild entry"
```

---

### Task 2: Parse raid map events from the application log

**Files:**
- Create: `src/desktop/game-files/types.ts`, `map-ids.ts`, `application-log.ts`, `log-sessions.ts`
- Test: `src/desktop/game-files/application-log.test.ts`, `log-sessions.test.ts`

**Interfaces:**
- Produces:
  - `type RaidMapLoaded = { type: "raidMapLoaded"; raw: string; mapKey: string | null; at: string }`. Here `raw` is the game's own name and `at` is the log timestamp as `"YYYY-MM-DDTHH:mm:ss.SSS"` (local time).
  - `type LogStatus = { state: "idle" | "watching" | "missing-folder" | "error"; session?: string; message?: string }`
  - `mapKeyFor(raw: string): string | null`
  - `parseApplicationLog(text: string): RaidMapLoaded[]` (events in file order)
  - `newestSession(names: string[]): string | null`
  - `applicationLogFile(files: string[]): string | null`

Lines to match (from real logs, masked):
```
2026-12-03 00:22:23.558|1.3.5.1.48982|Info|application|scene preset path:maps/city_preset.bundle rcid=<x>
2026-12-03 00:22:33.722|1.3.5.1.48982|Debug|application|TRACE-NetworkGameCreate profileStatus: 'Profileid=<x>, Status: Busy, RaidMode: Online, Ip=<x>, Port=<x>, Location: TarkovStreets, Sid=<x>, GameMode: deathmatch, shortId=<x>'
```
`scene preset path:maps/<bundle>.bundle` gives `raw = <bundle>`. `Location: <id>,` gives `raw = <id>`. Both produce an event. The second line is not logged for every raid.

`map-ids.ts` table (keys are fork map keys from `src/data/maps.json`):

| raw | mapKey | seen in logs |
|---|---|---|
| `customs_preset`, `bigmap` | `customs` | yes |
| `factory_day_preset`, `factory_night_preset`, `factory4_day`, `factory4_night` | `factory` | yes, except `factory4_day` |
| `shopping_mall`, `Interchange` | `interchange` | yes |
| `rezerv_base_preset`, `RezervBase` | `reserve` | yes |
| `city_preset`, `TarkovStreets` | `streets-of-tarkov` | yes |
| `shoreline_preset`, `Shoreline` | `shoreline` | yes |
| `lighthouse_preset`, `Lighthouse` | `lighthouse` | `lighthouse_preset` only |
| `woods_preset`, `Woods` | `woods` | `woods_preset` only |
| `laboratory` | `the-lab` | no |
| `Sandbox`, `Sandbox_high` | `ground-zero` | no |
| `Labyrinth` | `the-labyrinth` | no |

Ids marked "no" are expected from the game's location ids and are unconfirmed. Leave a comment saying so. Scene preset bundles for Labs, Ground Zero and Labyrinth are unknown, so they resolve to `null` until seen.

- [ ] **Step 1: Write the failing tests**

```ts
test("scene preset line", () => {
  expect(parseApplicationLog(SCENE_LINE)).toEqual([
    { type: "raidMapLoaded", raw: "city_preset", mapKey: "streets-of-tarkov", at: "2026-12-03T00:22:23.558" },
  ]);
});
test("network game line", () => {
  expect(parseApplicationLog(NETWORK_LINE)[0]).toMatchObject({ raw: "TarkovStreets", mapKey: "streets-of-tarkov" });
});
test("unknown bundle", () => {
  expect(parseApplicationLog(SCENE_LINE.replace("city_preset", "hideout_preset"))[0].mapKey).toBeNull();
});
test("ignores unrelated lines and keeps order", () => {
  expect(parseApplicationLog([SCENE_LINE, "2026-12-03 00:24:24.817|1.3.5.1.48982|Info|application|LocationLoaded:99.39", NETWORK_LINE].join("\n")).map(e => e.raw))
    .toEqual(["city_preset", "TarkovStreets"]);
});
test("handles CRLF", () => {
  expect(parseApplicationLog(SCENE_LINE + "\r\n")).toHaveLength(1);
});
```
In `log-sessions.test.ts`:
```ts
test("newest session by date, not by string order", () => {
  expect(newestSession(["log_2026.12.11_9-48-39_1.3.5.1.48982", "log_2026.12.11_14-20-44_1.3.5.1.48982", "notes.txt"]))
    .toBe("log_2026.12.11_14-20-44_1.3.5.1.48982");
});
test("no sessions", () => expect(newestSession([])).toBeNull());
test("application log, highest index", () => {
  expect(applicationLogFile(["x application_000.log", "x application_001.log", "x backend_000.log"])).toBe("x application_001.log");
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/game-files`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement the four modules with the signatures above**

- [ ] **Step 4: Run them to see them pass**

Run: `pnpm exec rstest run src/desktop/game-files`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/desktop/game-files
git commit -m "feat(desktop): parse raid map events from the game's application log"
```

---

### Task 3: Rust commands for reading game files and saving state

**Files:**
- Create: `src-tauri/src/game_files.rs`, `src-tauri/src/state_file.rs`
- Modify: `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml` (dev-dependency `tempfile`)

**Interfaces:**
- Produces (Tauri commands, camelCase args from JS):
  - `set_read_roots(roots: Vec<String>) -> Result<(), String>`. Replaces the allowed roots, kept in managed `Mutex<Vec<PathBuf>>`.
  - `list_dir(path: String) -> Result<Vec<String>, String>`. Returns entry names. The error is `"not-found"` when the path is missing and `"outside-roots"` when it isn't under a root.
  - `read_appended(path: String, offset: u64) -> Result<Appended, String>`, with `Appended { text: String, next_offset: u64 }` serialized as `{ text, nextOffset }`.
  - `load_state() -> Result<Option<String>, String>` and `save_state(contents: String) -> Result<(), String>`. The file is `progress.json` in `app_data_dir()`.
- Pure helpers with unit tests:
  - `is_inside(roots: &[PathBuf], path: &Path) -> bool`, comparing canonicalized paths
  - `read_appended_from(path: &Path, offset: u64, max: u64) -> io::Result<Appended>`
  - `write_atomic(dir: &Path, name: &str, contents: &str) -> io::Result<()>`

Rules:
- `read_appended_from` reads at most `max` bytes (8 MiB) from `offset`. If the file is shorter than `offset`, it reads from 0. It returns text only up to and including the last `\n`, decoded lossy as UTF-8, and `next_offset` = offset + bytes returned.
- `write_atomic` writes `name.tmp`, copies the existing `name` to `name.bak` if present, then renames `.tmp` over `name`.
- Nothing in `game_files.rs` opens a file for writing.

- [ ] **Step 1: Write the failing tests (`#[cfg(test)]` in each file)**

- `stops at last newline`: file `"a\nb\nhalf"`, offset 0 → text `"a\nb\n"`, next_offset 4.
- `continues from offset`: same file after appending `"line\n"` at offset 4 → text `"halfline\n"`.
- `restarts when file shrank`: offset 100 on a 4-byte file `"x\ny\n"` → text `"x\ny\n"`, next_offset 4.
- `respects max`: 10 lines of 10 bytes, max 25 → text has exactly the first 2 lines.
- `is_inside accepts child, rejects sibling and parent traversal`: root `tmp/logs`. `tmp/logs/a` is true. `tmp/other` and `tmp/logs/../other` are false.
- `write_atomic keeps backup`: write "one", then "two" → `progress.json` = "two", `progress.json.bak` = "one", no `.tmp` left.

- [ ] **Step 2: Run them to see them fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: FAIL, functions missing.

- [ ] **Step 3: Implement helpers and commands; register commands and `Mutex<Vec<PathBuf>>` state in `lib.rs`**

- [ ] **Step 4: Run them to see them pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: PASS, 6 tests.

- [ ] **Step 5: Commit**

```bash
git add src-tauri
git commit -m "feat(desktop): add read-only game file commands and atomic state file"
```

---

### Task 4: Log follower

**Files:**
- Create: `src/desktop/game-files/tauri-bridge.ts`, `src/desktop/game-files/log-follower.ts`
- Test: `src/desktop/game-files/log-follower.test.ts`

**Interfaces:**
- Consumes: Task 2 parsers and types; Task 3 commands.
- Produces:
  - `tauri-bridge.ts`: `setReadRoots(roots: string[]): Promise<void>`, `listDir(path: string): Promise<string[]>`, `readAppended(path: string, offset: number): Promise<{ text: string; nextOffset: number }>`, `loadState(): Promise<string | null>`, `saveState(contents: string): Promise<void>`, all over `invoke` from `@tauri-apps/api/core`.
  - `type FollowerDeps = { listDir: typeof listDir; readAppended: typeof readAppended }`
  - `class LogFollower { constructor(deps: FollowerDeps, logsDir: string, onEvents: (e: RaidMapLoaded[]) => void, onStatus: (s: LogStatus) => void); poll(): Promise<void>; start(intervalMs?: number): void; stop(): void }`. The default interval is 2000 ms, and a poll never overlaps the previous one.

Behaviour of `poll()`:
1. `listDir(logsDir)`. On `"not-found"`, report `{ state: "missing-folder" }`. On any other error, report `{ state: "error", message }`.
2. Pick `newestSession`. If it differs from the current one, reset the offset to 0.
3. `listDir(session)`, then `applicationLogFile`, then `readAppended(file, offset)`. Store `nextOffset`, and call `onEvents(parseApplicationLog(text))` when that list isn't empty.
4. Report `{ state: "watching", session }`.

Paths are joined with `\`.

- [ ] **Step 1: Write the failing tests, with an in-memory fake `FollowerDeps`**

- `reads the newest session from the start`: two sessions; the newest application log holds the Interchange then the Streets scene line → one `onEvents` call with both events, in order. Status is `watching` with the newest session.
- `only new text on next poll`: append one Reserve line to the fake file → the second poll emits only the Reserve event.
- `switches to a newer session`: add a newer `log_*` folder with a Customs line → the next poll emits Customs and reads that file from offset 0.
- `reports missing folder`: `listDir` rejects `"not-found"` → status `missing-folder` and `onEvents` is not called.
- `no application log yet`: the newest session holds no application log → status `watching`, no events, no throw.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/game-files/log-follower.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `tauri-bridge.ts` and `LogFollower`**

- [ ] **Step 4: Run them to see them pass**

Run: `pnpm exec rstest run src/desktop/game-files`
Expected: PASS, including Task 2 tests.

- [ ] **Step 5: Commit**

```bash
git add src/desktop/game-files
git commit -m "feat(desktop): follow the newest game session's application log"
```

---

### Task 5: Desktop state and persistence

**Files:**
- Create: `src/desktop/desktop-state.ts`, `src/desktop/persistence.ts`
- Test: `src/desktop/desktop-state.test.ts`, `src/desktop/persistence.test.ts`

**Interfaces:**
- Consumes: Task 2 types; Task 4 `loadState`, `saveState`.
- Produces:
  - `type DesktopSettings = { logsDir: string }`
  - `const DEFAULT_LOGS_DIR = "C:\\Battlestate Games\\Escape from Tarkov\\Logs"`
  - `type DesktopState = { settings: DesktopSettings; raid: { mapKey: string; raw: string; at: string } | null; lastUnknownMap: string | null; logStatus: LogStatus }`
  - `type DesktopAction = { type: "settingsLoaded" | "logsDirChanged"; settings: DesktopSettings } | { type: "raidEvents"; events: RaidMapLoaded[] } | { type: "logStatus"; status: LogStatus }`
  - `desktopReducer(state: DesktopState, action: DesktopAction): DesktopState` and `initialDesktopState: DesktopState`
  - `parsePersisted(text: string | null): DesktopSettings` and `serializePersisted(settings: DesktopSettings): string`, format `{ "version": 1, "settings": { "logsDir": "…" } }` with 1-space indent
  - `loadDesktopSettings(): Promise<DesktopSettings>`, `saveDesktopSettings(s: DesktopSettings): Promise<void>`

Rules for `raidEvents`:
- The last event with a non-null `mapKey` sets `raid`.
- If the last event of the batch has `mapKey: null`, `lastUnknownMap` takes its `raw` and `raid` stays.
- A later known event clears `lastUnknownMap`.

- [ ] **Step 1: Write the failing tests**

- `last known event wins`: events Interchange, Streets → `raid.mapKey === "streets-of-tarkov"`.
- `unknown map keeps current`: state on Reserve, events `[hideout_preset → null]` → `raid.mapKey === "reserve"`, `lastUnknownMap === "hideout_preset"`.
- `known after unknown clears it`.
- `parsePersisted(null)` and `parsePersisted("garbage")` → `{ logsDir: DEFAULT_LOGS_DIR }`.
- Round trip: `parsePersisted(serializePersisted({ logsDir: "D:\\Logs" }))` → same object.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/desktop-state.test.ts src/desktop/persistence.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement both modules**

- [ ] **Step 4: Run them to see them pass**

Run: `pnpm exec rstest run src/desktop`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/desktop/desktop-state.ts src/desktop/persistence.ts src/desktop/*.test.ts
git commit -m "feat(desktop): add desktop state reducer and settings file"
```

---

### Task 6: Shell with the map, status strip and settings

**Files:**
- Create: `src/desktop/shell/DesktopApp.tsx`, `StatusStrip.tsx`, `SettingsDialog.tsx`, `desktop.css`
- Modify: `src/desktop/index.tsx`

**Interfaces:**
- Consumes: the fork's `store` (`#src/store`), `setGameMode` from `#src/features/settings/settingsSlice`, `theme` from `src/modules/mui-theme.mjs`, `i18n` from `src/i18n.js`, `src/App.css`, the map page `src/pages/map/index.jsx` (lazy); Tasks 4 and 5.
- Produces: the running app.

Behaviour:
- **Entry** (`index.tsx`):
  - Calls `i18n.changeLanguage("en")` and `store.dispatch(setGameMode("pve"))` before rendering.
  - Renders `Provider` → `ThemeProvider` → `MemoryRouter initialEntries={["/map/customs"]}` → `DesktopApp`.
- **DesktopApp:**
  - Runs `useReducer(desktopReducer, initialDesktopState)`.
  - On mount: load the settings, call `setReadRoots([logsDir])`, then start a `LogFollower`. Restart it when `logsDir` changes, and stop it on unmount.
  - Routes: `/map/:currentMap` renders the map page inside `Suspense`; `*` navigates to `/map/<raid?.mapKey ?? "customs">`. This also catches the map popups' `/task/...` links, which have no page in Stage 1.
  - When `raid.at` changes, `navigate("/map/" + raid.mapKey)`.
  - Layout: a top bar with a single "Map" tab and a gear button that opens `SettingsDialog`; the map fills the space; `StatusStrip` sits at the bottom.
- **StatusStrip** text:
  - `Logs: watching · Raid: Interchange (shopping_mall) · 12:37`
  - `Logs: folder not found — set it in Settings`
  - `Logs: error — <message>`
  - When `lastUnknownMap` is set, it appends `· Unknown map: <raw>`.
  - The map's display name comes from the fork's maps data, falling back to `mapKey`.
- **SettingsDialog:**
  - An MUI dialog with one text field, "Game logs folder", and Save / Cancel / "Reset to default".
  - Save calls `saveDesktopSettings`, then dispatches `logsDirChanged`.

- [ ] **Step 1: Implement the shell and replace the placeholder entry**

- [ ] **Step 2: Verify with the real logs**

Run: `pnpm desktop:dev`
Expected:
- The map loads with markers.
- The status shows `Logs: watching` and the map of your last raid. On 2026-12-11 that was Interchange.
- The map has switched to that raid's map.

- [ ] **Step 3: Verify switching without touching the game folder**

1. Copy the newest `log_*` folder into a scratch folder, e.g. `%TEMP%\tc-logs\`.
2. In Settings, set the logs folder to `%TEMP%\tc-logs`.
3. Append the Task 2 `scene preset` line, with `rezerv_base_preset`, to the copied application log.

Expected: within 2 s the map switches to Reserve. Then:
- Append a `hideout_preset` line → the map stays and the status shows `Unknown map: hideout_preset`.
- Set the folder to a path that doesn't exist → the status shows "folder not found".
- "Reset to default" → back to the real logs.

- [ ] **Step 4: Run all tests**

Run: `pnpm exec rstest run src/desktop` and `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/desktop
git commit -m "feat(desktop): show the fork's map and follow the raid's map"
```

---

### Task 7: Installed build and the json.tarkov.dev check

**Files:**
- Modify (only if Step 2 fails): `src/modules/api-request.mjs`, `src/desktop/index.tsx`, `src-tauri` (http plugin)

**Interfaces:**
- Produces: an installer under `src-tauri/target/release/bundle/`.

- [ ] **Step 1: Build**

Run: `pnpm desktop:build`
Expected: the build finishes and `src-tauri/target/release/bundle/nsis/Tarkov Companion_*_x64-setup.exe` exists.

- [ ] **Step 2: Check data loading in the built app**

Run the built `src-tauri/target/release/tarkov-companion.exe` (or install it).
Expected:
- The map shows extracts and quest markers.
- The devtools console (right-click → Inspect, enabled in debug builds only; use `pnpm tauri build --debug` if needed) shows no CORS errors for `json.tarkov.dev` or `assets.tarkov.dev`.
If both hold, skip to Step 4.

- [ ] **Step 3 (only if Step 2 shows CORS errors): route requests through Tauri's HTTP plugin**

1. Run `pnpm tauri add http` and allow `https://json.tarkov.dev/*` and `https://assets.tarkov.dev/*` in the capability.
2. In `src/modules/api-request.mjs`, add `export function setFetchImplementation(fn)`. It replaces the `fetch` used by `fetchResponse`; the default stays the global `fetch`.
3. In `src/desktop/index.tsx`, call it with the plugin's `fetch`.
4. Rebuild and repeat Step 2. Make sure `pnpm build` and `pnpm test` still pass for the website.

- [ ] **Step 4: Commit**

```bash
git add -A src/modules/api-request.mjs src/desktop src-tauri package.json pnpm-lock.yaml
git commit -m "build(desktop): produce the Windows installer"
```
(Only the files Step 3 touched, if it ran; otherwise any build config changes. Skip the commit if nothing changed.)
