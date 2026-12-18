# Desktop Stage 4: Position From Screenshots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Taking an in-game screenshot shows on the map where the player is and which way they face, and joins the raid's screenshots into a trail.

**Architecture:** A follower polls the screenshots folder through a new read-only Rust command that returns file names and write times. Pure functions turn the names written since the raid loaded into trail points, so nothing new is saved and a restart mid-raid rebuilds the trail. A hook feeds the last point to the fork's existing `settings.playerPosition` (arrow and pan) and the whole trail to a small `position` slice, which the map page draws as a line.

**Tech Stack:** Same as Stages 1–3: React 19, Redux Toolkit, MUI, Leaflet, rstest (jsdom), Tauri v2.

**Spec:** `docs/superpowers/specs/2026-12-11-desktop-companion-design.md` ("Stage 4: position from screenshots", "Reading game files", "Window", anti-goals).

## Global Constraints

- Everything the player sees is in English. All code, comments and commit messages are in English.
- Never write, move, rename or delete anything in the game's folders, the screenshots folder included. Only names and write times are read; image contents are never opened.
- The only existing fork file outside `src/desktop/` and `src-tauri/` that changes is `src/pages/map/index.jsx` (Task 3), in a commit of its own. The website's behaviour stays the same.
- A position is never drawn on a map the app isn't sure of.
- TarkovMonitor is GPL-3.0 and this fork is MIT: do not copy code from it. The formula and pattern below are our own.
- Tests: `pnpm exec rstest run src/desktop`. Rust: `export PATH="$(cygpath -u "$USERPROFILE")/.cargo/bin:$PATH" && cargo test --manifest-path src-tauri/Cargo.toml`.

## Facts checked (2026-12-11)

- The screenshots folder is `C:\Users\Jan\Documents\Escape from Tarkov\Screenshots` (confirmed by the player). The real names the player took there confirmed the expected format (Task 0).
- The game's `MakeScreenshot` key is `SysReq` (Print Screen).
- `set_read_roots` resolves a folder only once. A folder created after the app starts is refused as `outside-roots`, because Windows resolves it to a `\\?\` path later. Task 1 fixes this.
- The map page already draws the arrow from `settings.playerPosition = { map, position, rotation }`, adds the map's own rotation, and pans to it. That value is kept in `localStorage`, so an old one survives a restart.
- When the game loads a map the app doesn't know, `DesktopState.raid` keeps the **previous** raid and `lastUnknownMap` is set.

## Calls made in this plan (the spec left them to the builder)

- **Which screenshots belong to the raid:** those whose file was written at or after `raid.at`. The name has minutes only, so the file's write time gives the order.
- **Nothing is saved.** The trail is recomputed from the folder, so `progress.json` gains only the folder setting and stays at version 3. This departs from the spec's "Reading game files", which keeps every event in the progress file: that protects quest history from deleted logs, while a trail only matters during its raid.
- **A new screenshot brings the raid's map to the front**, as a raid loading does. The player took it to see where they are.
- **The trail's line can be turned off** in the map's layer list, under "Landmarks" → "Player trail".
- **"Clear" on the arrow** removes the arrow until the next screenshot. The trail stays.
- **Default folder:** the Windows Documents folder plus `Escape from Tarkov\Screenshots`, asked from Windows, so a moved Documents folder works. The setting is saved as `null` while it is the default.
- **After a raid ends** nothing is cleared; the spec clears on the next raid. A screenshot taken in the menu is ignored if its name has no position. *Changed by the final review, see the end.*

## Running tasks in parallel (the player asked for parallel agents)

Every task in a wave touches only its own files. Agents never commit: the controller commits each task's files by explicit path.

- **Gate:** Task 0, with the player. Nothing else starts before it passes.
- **Before wave 1:** the controller writes `src/desktop/position/types.ts` as in "Shared types" and commits it.
- **Wave 1 (parallel):** Tasks 1, 2, 3, 4 and 5. After Task 5, `tsc` reports errors in `DesktopApp.tsx` until Task 6; that is expected.
- **Then:** Task 6 (wiring), then Task 7 (checks in the running app).
- The controller runs the full suite, `tsc` and `eslint` after each wave.

## Review Focus

1. **The screenshots folder doesn't exist when the app starts and appears later:** the status strip says so, and watching starts by itself. *(Task 1 test `is_inside_accepts_a_root_created_later`; Task 4 test `starts watching when the folder appears`)*
2. **A raid on a map the app doesn't know, after a raid on a known one:** no arrow and no trail, instead of a position on the wrong map. *(Task 6 test `an unknown map draws nothing`)*
3. **Looking far up or down when taking the screenshot:** the heading is still right. *(Task 2 test `heading ignores how far up or down the player looks`)*
4. **Restarting the app:** mid-raid, the trail comes back; with no raid, the arrow left over in `localStorage` is cleared. *(Task 6 tests `existing screenshots of the raid rebuild the trail`, `a leftover arrow is cleared at start`)*
5. **The player looks at another map after a screenshot:** later polls don't pull them back; only a new screenshot does. *(Task 6 test `the same screenshot never navigates twice`)*

---

## File Structure

```
src/desktop/position/
├─ types.ts                  shared types (controller)
├─ screenshot-name.ts        file name → position and heading (pure)
├─ trail.ts                  files + raid start → trail (pure)
├─ positionSlice.ts          the trail the map page draws
├─ screenshot-follower.ts    polls the folder
└─ use-player-position.ts    feeds the arrow, the trail and the navigation
src/desktop/                 persistence.ts, desktop-state.ts, store.ts, shell/* (changed)
src-tauri/src/game_files.rs  list_files command, folder check fix
src/pages/map/index.jsx      trail line
```

## Shared types

`src/desktop/position/types.ts`:

```ts
// A file in the screenshots folder. `modified` is its write time in epoch milliseconds.
export type ScreenshotFile = { name: string; modified: number };

export type Point = { x: number; y: number; z: number };

// `rotation` is the heading in degrees, clockwise, 0 to 360, as settings.playerPosition takes it.
export type TrailPoint = { file: string; at: number; position: Point; rotation: number };

// `map` is the fork's map key. Null means there is nothing to draw.
export type Trail = { map: string; points: TrailPoint[] } | null;

export type ScreenshotStatus = { state: "idle" | "watching" | "missing-folder" | "error"; message?: string };
```

---

### Task 0: Gate, real screenshots (controller and player)

- [x] Passed on 2026-12-11. Two screenshots from one spot on Reserve matched the pattern in Task 2, with headings 217° and 297° after a right turn of about 90° done by hand. A main menu screenshot has no position in its name. The real names are in Task 2's tests.

### Task 1: Read-only folder listing (Rust)

**Files:**
- Modify: `src-tauri/src/game_files.rs`, `src-tauri/src/lib.rs`, `src/desktop/game-files/tauri-bridge.ts`

**Interfaces:**
- Produces: `listFiles(path: string): Promise<ScreenshotFile[]>` and `defaultScreenshotsDir(): Promise<string>` in `tauri-bridge.ts`. `listFiles` rejects with `"not-found"` or `"outside-roots"`, like `listDir`.

- [ ] **Step 1: Write the failing tests** in `game_files.rs`:

```rust
#[test]
fn is_inside_accepts_a_root_created_later() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().join("Screenshots"); // kept as given: it doesn't exist yet
    let roots = vec![root.clone()];
    assert!(!is_inside(&roots, &root));
    fs::create_dir_all(&root).unwrap();
    assert!(is_inside(&roots, &root));
}

#[test]
fn list_files_skips_folders_and_reports_write_times() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir(dir.path().join("sub.png")).unwrap();
    fs::write(dir.path().join("a.png"), "x").unwrap();
    let files = list_files_in(dir.path()).unwrap();
    assert_eq!(files.len(), 1);
    assert_eq!(files[0].name, "a.png");
    assert!(files[0].modified > 1_600_000_000_000);
}
```

- [ ] **Step 2:** Run `cargo test`. Expected: it doesn't compile, `list_files_in` is missing. With a stub returning an empty list, both tests fail.
- [ ] **Step 3: Implement.**
  - `is_inside`: resolve each root with `canonicalize()` at check time. A root that can't be resolved matches nothing.
  - `#[derive(Serialize)] pub struct ListedFile { pub name: String, pub modified: u64 }`, with `modified` in epoch milliseconds.
  - `pub fn list_files_in(dir: &Path) -> io::Result<Vec<ListedFile>>`: regular files only, sorted by name. Skip an entry whose metadata can't be read.
  - `#[tauri::command] pub fn list_files(path: String, state: State<'_, ReadRoots>) -> Result<Vec<ListedFile>, String>`: uses `check_readable` first, like `list_dir`. Register it in `lib.rs`.
  - `tauri-bridge.ts`: `listFiles` invokes `list_files`. `defaultScreenshotsDir` joins `documentDir()` from `@tauri-apps/api/path` with `Escape from Tarkov\Screenshots`. `core:default` already allows it.
- [ ] **Step 4:** Run `cargo test`. Expected: 12 passed.
- [ ] **Step 5: Commit** `feat(desktop): list screenshot files read-only, accept folders created later`

### Task 2: File name and trail (pure)

**Files:**
- Create: `src/desktop/position/screenshot-name.ts`, `src/desktop/position/trail.ts`
- Test: `src/desktop/position/screenshot-name.test.ts`, `src/desktop/position/trail.test.ts`

**Interfaces:**
- Produces:
  - `headingOf(q: { x: number; y: number; z: number; w: number }): number`
  - `parseScreenshotName(name: string): { position: Point; rotation: number } | null`
  - `raidTrail(files: ScreenshotFile[], raidAt: string): { points: TrailPoint[]; withoutPosition: number }`

- [ ] **Step 1: Write the failing tests**

```ts
// screenshot-name.test.ts
test("reads position and heading from real names", () => {
    // Taken on Reserve from one spot, the second after turning right.
    const first = parseScreenshotName(
        "2026-12-11[23-57]_-141.41, -5.40, 62.44_-0.00307, -0.94826, -0.00454, 0.31745_11.76 (0).png",
    );
    const second = parseScreenshotName(
        "2026-12-11[23-58]_-141.27, -5.39, 62.43_0.01311, 0.52521, 0.00809, -0.85083_11.77 (0).png",
    );
    expect(first?.position).toEqual({ x: -141.41, y: -5.4, z: 62.44 });
    expect(first?.rotation).toBeCloseTo(217.02, 1);
    expect(second?.rotation).toBeCloseTo(296.63, 1);
});
test("the part after the rotation is optional, and small numbers may use an exponent", () => {
    const parsed = parseScreenshotName("2026-12-11[22-47]_1.00, 2.00, 3.00_0.0, 1E-05, 0.0, 1.0 (12).png");
    expect(parsed?.position).toEqual({ x: 1, y: 2, z: 3 });
});
test("a name without a position gives null", () => {
    expect(parseScreenshotName("2026-12-11[23-58] (0).png")).toBeNull(); // taken in the main menu
    expect(parseScreenshotName("notes.png")).toBeNull();
});
test("headings run clockwise from 0 to 360", () => {
    expect(headingOf({ x: 0, y: 0, z: 0, w: 1 })).toBeCloseTo(0, 1);
    expect(headingOf({ x: 0, y: 1, z: 0, w: 0 })).toBeCloseTo(180, 1);
    expect(headingOf({ x: 0, y: -0.70711, z: 0, w: 0.70711 })).toBeCloseTo(270, 1);
});
test("heading ignores how far up or down the player looks", () => {
    // Turned 45°, looking 60° down.
    expect(headingOf({ x: 0.46194, y: 0.33141, z: -0.19134, w: 0.8001 })).toBeCloseTo(45, 1);
});

// trail.test.ts; `shot(x)` builds a valid name at position x, 0, 0 facing 0°.
const raidAt = "2026-12-11T22:45:22.000";
const start = Date.parse(raidAt);
test("keeps only this raid's screenshots, oldest first", () => {
    const { points } = raidTrail(
        [
            { name: shot(3), modified: start + 9000 },
            { name: shot(1), modified: start - 1 },
            { name: shot(2), modified: start },
        ],
        raidAt,
    );
    expect(points.map((point) => point.position.x)).toEqual([2, 3]);
    expect(points[0].at).toBe(start);
});
test("counts this raid's png files without a position and ignores other files", () => {
    const files = [
        { name: "menu.png", modified: start + 1 },
        { name: "old.png", modified: start - 1 },
        { name: "desktop.ini", modified: start + 1 },
    ];
    expect(raidTrail(files, raidAt)).toEqual({ points: [], withoutPosition: 1 });
});
```

- [ ] **Step 2:** Run `pnpm exec rstest run src/desktop/position`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement.** `<n>` is `-?\d+(?:\.\d+)?(?:E[+-]?\d+)?`:

```ts
// <yyyy-mm-dd>[<hh-mm>]_<x>, <y>, <z>_<qx>, <qy>, <qz>, <qw>[_<extra>] (<k>).png
/^\d{4}-\d{2}-\d{2}\[\d{2}-\d{2}\]_(<n>), (<n>), (<n>)_(<n>), (<n>), (<n>), (<n>)(?:_[^ ]+)? \(\d+\)\.png$/

// The game's y axis points up: the heading is the angle of the forward direction on the ground.
const degrees = (Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) * 180) / Math.PI;
return (degrees + 360) % 360;
```

  In `raidTrail`, ties in `modified` are ordered by name.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(desktop): read position and heading from screenshot names`

### Task 3: Trail line on the map

**Files:**
- Create: `src/desktop/position/positionSlice.ts`
- Modify: `src/desktop/store.ts`, `src/pages/map/index.jsx` (next to the player position effect, about line 2170)
- Test: `src/desktop/position/positionSlice.test.ts`

**Interfaces:**
- Produces: `positionReducer` with state `{ trail: Trail }`, starting as `{ trail: null }`; action `trailSet(trail: Trail)`; store key `position`.

- [ ] **Step 1: Write the failing test**

```ts
test("trailSet replaces the trail", () => {
    const trail = { map: "customs", points: [] };
    const state = positionReducer(undefined, trailSet(trail));
    expect(state.trail).toEqual(trail);
    expect(positionReducer(state, trailSet(null)).trail).toBeNull();
});
```

- [ ] **Step 2:** Run `pnpm exec rstest run src/desktop/position/positionSlice.test.ts`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement the slice** and add it to `store.ts`.
- [ ] **Step 4: Draw the line.** In `map/index.jsx`, read `useSelector((state) => state.position?.trail)`. Comment that only the desktop app has this slice, as `selectTrackerPins` does in `src/features/quests/index.js`. Add one effect, depending on `[mapData, playerTrail, addLayer, tMaps]`, with the same guards as the player position effect:
  - Return early, changing nothing, when `playerTrail` is `undefined` (the website).
  - Remove the layer `"player-trail"`.
  - Draw only when `playerTrail?.map === mapData.key` and there are at least 2 points: one `L.polyline(points.map((point) => pos(point.position)), { color: "#e5c07b", weight: 3, opacity: 0.8, interactive: false })` in an `L.layerGroup()`, plus an `L.circleMarker` of radius 3 in the same colour, also not interactive, at every point but the last. The arrow marks the last one.
  - Add it with `addLayer(layer, "player-trail", "Landmarks", tMaps("Player trail"))`.
- [ ] **Step 5:** Run `pnpm exec rstest run src/desktop src/features`. Expected: PASS.
- [ ] **Step 6: Commit** the map page alone: `feat(map): draw the desktop app's player trail`. Then the slice and store: `feat(desktop): keep the raid's trail in the store`

### Task 4: Screenshots folder follower

**Files:**
- Create: `src/desktop/position/screenshot-follower.ts`
- Test: `src/desktop/position/screenshot-follower.test.ts`

**Interfaces:**
- Consumes: the type of Task 1's `listFiles`, declared locally as `(path: string) => Promise<ScreenshotFile[]>`.
- Produces: `class ScreenshotFollower(listFiles, dir: string, onFiles: (files: ScreenshotFile[]) => void, onStatus: (status: ScreenshotStatus) => void)` with `poll(): Promise<void>`, `start(intervalMs = 2000): void` and `stop(): void`.

- [ ] **Step 1: Write the failing tests** with a fake `listFiles`:

```ts
test("starts watching when the folder appears", async () => {
    // listFiles rejects "not-found", then resolves [file]
    await follower.poll();
    expect(statuses).toEqual([{ state: "missing-folder" }]);
    await follower.poll();
    expect(statuses[1]).toEqual({ state: "watching" });
    expect(received).toEqual([[file]]);
});
test("reports files only when the list changed", async () => {
    // the same two files on both polls, then a third file
    expect(received.length).toBe(2);
});
test("reports other errors", async () => {
    // listFiles rejects "outside-roots"
    expect(statuses).toEqual([{ state: "error", message: "outside-roots" }]);
});
test("a poll that ends after stop reports nothing", async () => {
    // stop() is called while listFiles is pending
    expect(received).toEqual([]);
    expect(statuses).toEqual([]);
});
```

- [ ] **Step 2:** Run the test file. Expected: FAIL, module missing.
- [ ] **Step 3: Implement.** Two lists are equal when every name and write time matches. The first successful poll always reports, even an empty list. Timer and overlap guard work as in `LogFollower`.
- [ ] **Step 4:** Run the test file. Expected: PASS.
- [ ] **Step 5: Commit** `feat(desktop): follow the screenshots folder`

### Task 5: Screenshots folder setting

**Files:**
- Modify: `src/desktop/persistence.ts`, `src/desktop/desktop-state.ts`, `src/desktop/shell/SettingsDialog.tsx`
- Test: `src/desktop/persistence.test.ts`, `src/desktop/desktop-state.test.ts`, `src/desktop/shell/SettingsDialog.test.tsx`

**Interfaces:**
- Produces:
  - `DesktopSettings = { logsDir: string; screenshotsDir: string | null }`; `null` means the default folder.
  - `DesktopState` gains `screenshotStatus: ScreenshotStatus`, starting as `{ state: "idle" }`, and the action `{ type: "screenshotStatus"; status: ScreenshotStatus }`.
  - `SettingsDialog` gains the prop `defaultScreenshotsDir: string`, which is `""` when unknown.

- [ ] **Step 1: Write the failing tests**
  - `persistence.test.ts`, `reads the screenshots folder`: `"E:\\Shots"` is kept; a missing, blank or non-text value gives `null`.
  - `desktop-state.test.ts`, `screenshot status is kept`: the action sets `screenshotStatus` and leaves `logStatus` alone.
  - `SettingsDialog.test.tsx`:
    - `saves the default screenshots folder as null`: with `screenshotsDir: null` the field "Screenshots folder" shows `defaultScreenshotsDir`, and Save sends `screenshotsDir: null`.
    - `saves a custom screenshots folder`: typing `E:\Shots` and Save sends `screenshotsDir: "E:\\Shots"`.
    - `replace exports the current progress before replacing it` also expects the screenshots field to show the replaced file's folder.
  - Add `screenshotsDir: null` to the settings in the existing tests.
- [ ] **Step 2:** Run the three files. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - The file version stays 3: older files simply lack the field.
  - The new field sits under "Game logs folder", with the helper text "The app only reads file names in this folder; it never changes anything in it."
  - A blank value, or one equal to the default, is saved as `null`. "Reset to default" resets both folders.
- [ ] **Step 4:** Run the three files. Expected: PASS.
- [ ] **Step 5: Commit** `feat(desktop): add the screenshots folder setting`

### Task 6: Wire it into the app

**Files:**
- Create: `src/desktop/position/use-player-position.ts`
- Modify: `src/desktop/shell/DesktopApp.tsx`, `src/desktop/shell/StatusStrip.tsx`
- Test: `src/desktop/position/use-player-position.test.tsx`, `src/desktop/shell/status-text.test.ts`

**Interfaces:**
- Consumes: everything above, and `setPlayerPosition` from `src/features/settings/settingsSlice`.
- Produces:
  - `usePlayerPosition(raid: DesktopState["raid"], lastUnknownMap: string | null, files: ScreenshotFile[]): ScreenshotInfo`
  - `type ScreenshotInfo = { last: number | null; withoutPosition: number }`, exported from the hook's file.
  - `statusText(state, mapName, quests?, screenshots?: ScreenshotInfo)`

- [ ] **Step 1: Write the failing tests.** The hook runs in a probe component inside `MemoryRouter` and a `Provider` with the settings and position reducers, as `use-follow-raid.test.tsx` does:
  - `a new screenshot sets the arrow, the trail and the map`: `playerPosition` is `{ map: "customs", position, rotation }`, the trail has the point, and the location is `/map/customs`.
  - `existing screenshots of the raid rebuild the trail`: three files on the first render give three points, and the arrow is at the last.
  - `a leftover arrow is cleared at start`: `playerPosition` is set before mounting, with no raid, and becomes `null`.
  - `the next raid clears the arrow and the trail`: a new `raid` with a later `at` gives `null` for both.
  - `an unknown map draws nothing`: `lastUnknownMap` is set while `raid` still holds the previous raid and a new file exists; both are `null`, and the location doesn't change.
  - `the same screenshot never navigates twice`: after going to `/map/woods`, a render with an equal file list stays there.
  - `status-text.test.ts`, `screenshots in the strip`:
    - Watching with a screenshot: `Last screenshot 12:41`. Watching without one: nothing is added.
    - Missing folder: `Screenshots: folder not found yet`.
    - Error: `Screenshots: error — <message>`.
    - `withoutPosition` 1 or 2: `1 screenshot without a position`, `2 screenshots without a position`.
- [ ] **Step 2:** Run both files. Expected: FAIL.
- [ ] **Step 3: Implement the hook.** With no raid, or with `lastUnknownMap` set, the trail is `null`. The hook remembers the last point's file name. It dispatches `setPlayerPosition` and navigates only when that name changes, and always dispatches once on mount.
- [ ] **Step 4: Wire `DesktopApp`:**
  - Ask `defaultScreenshotsDir()` once at start. If it fails, report it as the screenshot status; the logs keep working.
  - Pass `[logsDir, screenshotsDir]` to the one `setReadRoots` call in the log effect, which then starts both followers and stops both on cleanup. Two separate calls would overwrite each other.
  - Wait for the default folder before starting. The folder in use is `settings.screenshotsDir ?? default`; with neither, only the log follower starts.
  - Call `useFollowRaid` before `usePlayerPosition`, and pass the result to `StatusStrip`. The strip's problem colour also covers a screenshot `error`, but not a missing folder, which is normal before the first screenshot.
- [ ] **Step 5:** Run `pnpm exec rstest run src/desktop src/features`, `pnpm exec tsc --noEmit -p .` and eslint on the changed files. Expected: all pass, with no `src/desktop` type errors.
- [ ] **Step 6: Commit** `feat(desktop): show the player's position and trail from screenshots`

### Task 7: Check in the running app (controller and player)

- [ ] **Step 1:** `pnpm desktop:dev`. With Task 0's screenshots older than any new raid, expected: no arrow, and the strip shows no error.
- [ ] **Step 2:** In a raid, the player takes a screenshot at a place easy to recognise, turns 90° right and takes another, then walks and takes a third. Expected: the map comes to the front within about 2 seconds, the arrow is at the right place and turns with the player, and a line joins the places.
- [ ] **Step 3:** Restart the app mid-raid. Expected: the arrow and the trail come back.
- [ ] **Step 4:** Load the next raid. Expected: both are gone.
- [ ] **Step 5:** List the screenshots folder again. Expected: every file is still there with the same name and write time.
- [ ] **Step 6:** Run the full suite, the Rust tests and `pnpm exec rsbuild build`. Expected: all pass, and the build exits 0.

---

## Changes from the final review

Where these differ from the tasks above, these hold.

- **The raid ends.** The application log's `PrepareSelectedProfileLocally` line gives a `raidEnded` event, and `DesktopState.raid` gains `endedAt`. `raidTrail(files, raidAt, endedAt)` leaves out files written later, so a hideout or menu screenshot never lands on the raid's map. The finished raid's arrow and trail stay until the next raid. Checked in the player's logs: the line follows 91 of the 93 raids that started (in the other two the log just stops), and on 2026-12-11 it falls between the last screenshot with a position (23:58:05) and the one from the menu (23:58:48).
- **`useFollowRaid` compares the raid's time and map,** not the object, so a raid ending or a log replay doesn't move the app.
- **Raid events are reported before the push-notifications log is read,** so a failed read can't lose them.
- **The trail is drawn above the map's icons,** in its own pane, as a `#ffd60a` line with a dark outline. Under the icons it couldn't be seen. On the desktop the arrow sits above the trail; the website's arrow is unchanged.
- **The status strip** shows its full text as a tooltip, and equal statuses no longer re-render the app.
