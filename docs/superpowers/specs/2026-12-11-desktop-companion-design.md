# Desktop companion app: design

Date: 2026-12-11 · Status: approved 2026-12-11 · Repo: this fork (`lazuria-games/tarkov-dev`, branch `custom`)

## Intent

A Windows desktop app (Tauri) that sits on the player's second monitor while they play Escape from
Tarkov in **PvE**. It shows the raid's map with the pins that matter right now, keeps track of quests
and hideout on its own as far as it can, and lists the found-in-raid (FIR) items worth keeping.

All game data comes from tarkov.dev through this fork's existing data layer (`src/features/*`, which
reads `json.tarkov.dev`). The app follows the game only by reading files the game itself writes
(logs and screenshots), so the player never has to alt-tab to keep it up to date.

The old Map Assistant (its maps, pins and notes) is **not** used. The player ruled it out.

## Goals, in build order

Each stage is usable on its own and gets its own plan.

1. **Map on the second screen.** An app window with the fork's interactive map. When a raid loads,
   the app switches to that raid's map by itself.
2. **Quest tracker.** Accepting a quest shows its pins; completing it or turning it in hides them.
   The player can always hide or show a quest or a single objective by hand.
3. **FIR list.** One list of the FIR items still needed for quests and the hideout, with how many the
   player already has set aside.
4. **Position from screenshots.** Taking an in-game screenshot shows where the player is and which way
   they face, and draws the path taken during the raid.

## Non-goals

- An overlay on top of the game. Maybe later; nothing here should rule it out.
- Reading what is *inside* a screenshot image (OCR, quest lists, inventory).
- TarkovTracker sync, PvP and other game modes: the app is fixed to `pve`.
- The rest of the website's pages (ammo, barters, traders...) in the app.
- Distribution: an installer for this PC only. No auto-update, no code signing.
- Anything from the old Map Assistant.

## Anti-goals (a failure even if it works)

- Touching the game in any way other than reading its log and screenshot files: no process or memory
  access, no input injection, no files written in game folders.
- A quest or pin state that changes silently with no way to see why. Every state shows where it came
  from (log, manual, inferred).
- Losing the player's marks, owned counts or overrides.
- Counting a non-FIR item toward an FIR need.
- Making upstream merges painful: changes to existing fork files stay few and small (see "Touch points").

## Facts found (2026-12-11)

**Fork**
- React 19, rsbuild, Redux Toolkit, React Router, Leaflet. MIT license. `gameMode` already defaults to `pve`.
- `src/pages/map/index.jsx` (2,283 lines) draws quest pins (`quest_item`, `quest_objective` layers).
  Each pin gets `active-quest-marker` when `quest.active && !objective.complete`, else
  `inactive-quest-marker`. A "show only active tasks" setting hides inactive ones. Manual hiding exists
  **per quest only** (`savedMapSettings.hiddenTasks`, in `localStorage`).
- `selectQuestsWithActive` (`src/features/quests/index.js`) sets `quest.active` and `objective.complete`
  from `settings[gameMode].completedQuests`, `failedQuests` and `objectivesCompleted`. Without
  TarkovTracker turned on, every quest counts as active.
- The map already draws the player (`settings.playerPosition = { map, position: {x,y,z}, rotation }`),
  with a rotated arrow, and pans to it. Today that is fed by TarkovMonitor through a websocket.
- Map data has no game location id (`nameId`) field.

**Game logs** (`C:\Battlestate Games\Escape from Tarkov\Logs`)
- One folder per game launch: `log_<yyyy.mm.dd_H-mm-ss>_<version>`, each holding files like
  `<date> <version> push-notifications_000.log`, `application_000.log`, `backend_000.log`.
  Files grow while the game runs. 141 folders exist, the oldest from 2026-11-23.
- `push-notifications`: quest messages carry a `"type"` and a `"templateId": "<taskId> <key>"`.
  - `type: 10` with `description` means the quest was **accepted**.
  - `type: 12` with `successMessageText` means it was **turned in**.
  - The task ids match `json.tarkov.dev/pve/tasks`: 137 different quests matched. No message about a
    single objective being completed was found, and no failed-quest message was seen.
- Raid map: `application` logs `scene preset path:maps/<bundle>` when a raid loads (e.g.
  `shopping_mall`, `rezerv_base_preset`). Other logs carry the game's location id, e.g.
  `"location": "RezervBase"`, `TarkovStreets`, `bigmap`, `Interchange`, `factory4_night`.
- The logs hold account and session ids. They must never be copied into fixtures, exports or the repo
  unmasked.

**Screenshots**
- The folder is `Documents\Escape from Tarkov\Screenshots`, confirmed by the player. The game's
  screenshot key is Print Screen.
- The file name holds the position and the rotation:
  `YYYY-MM-DD[HH-MM]_x, y, z_qx, qy, qz, qw_<n> (<k>).png`. Verified on 2026-12-11 with two raid
  screenshots. One taken in the main menu is named `YYYY-MM-DD[HH-MM] (<k>).png`, without a position.

**Existing logic to reuse** (`_MINION/databuilder/`)
- `quest_viewer.js` (604 lines) and `hideout_viewer.js` (323 lines): plain JS with `node:test` tests.
  They already compute FIR needs, per-source owned counts, "any of a list" deliveries, prerequisite
  cascades and USEC/BEAR filtering. Their comments are in Portuguese and must be translated when ported
  (all code and comments in English).
- Their progress lives in a `file://` page's `localStorage`, which the app cannot read, but both can
  export it: `quest-progress-YYYY-MM-DD.json`, `hideout-progress-YYYY-MM-DD.json`.

**Machine**
- Node 26, pnpm 12 and WebView2 are installed. Rust and the MSVC build tools are not.

## Approaches considered

| | How | Trade-off |
|---|---|---|
| **A. App inside the fork (chosen)** | New `src/desktop/` entry and `src-tauri/` in this repo, reusing the store, hooks and map page | Reuses the 2k-line map page and all data code; a few upstream files get small changes, so merges can conflict |
| B. Separate project importing the fork | Path aliases into the fork's `src` | No upstream conflicts, but aliases, i18n and React versions must be kept in step, and the map page could not be patched |
| C. Copy the data layer | Independent project | Loses upstream fixes; the map page would be rewritten |

The player picked A.

## Design

### Shape

```
tarkov-dev/
├─ src-tauri/                 Tauri v2 app: window, file access, watchers
├─ src/desktop/
│  ├─ index.tsx               entry: Provider(store) + i18n + router + shell
│  ├─ shell/                  window layout, tabs, status strip, settings
│  ├─ game-files/             log and screenshot parsers (pure) + bridge to Tauri events
│  ├─ tracker/                quest and hideout progress slice, rules (pure), persistence
│  ├─ fir/                    FIR aggregation (ported viewer logic) + screen
│  └─ quests/                 quest tracker screen
├─ rsbuild.desktop.config.ts  extends rsbuild.config.ts; entry src/desktop/index.tsx; output build-desktop/
└─ package.json               scripts: desktop:dev, desktop:build
```

The website (`src/index.jsx`, `App.jsx`) is untouched and keeps building as before.

### Touch points in existing fork files

Keep these small and in one commit each, so a conflicting upstream merge is easy to redo:

- `src/features/quests/index.js`: let quest `active` and objective `complete` come from the tracker when
  the desktop app runs. The website's behaviour stays the same.
- `src/pages/map/index.jsx`: per-objective manual hide/show next to the existing per-quest one, and the
  "only tracked quests" view on by default in the app. Optionally a trail layer for Stage 4.
- `package.json`, `.gitignore`: scripts, Tauri dependencies, `build-desktop/`, `src-tauri/target/`.

### Window

One window, remembered on its monitor with its size (window-state plugin). Three tabs and a status strip:

```
┌ Map │ Quests │ Items ───────────────────────────── ⚙ ┐
│                                                      │
│   (tab content)                                      │
│                                                      │
└ Logs: watching · Raid: Interchange · Last print 12:41 ┘
```

The settings panel holds the logs folder, the screenshots folder (both pre-filled with the defaults),
the faction (USEC) and import/export of progress.

### Reading game files

- Read-only access, limited to the logs folder and the screenshots folder.
- On start: read every existing log folder in date order to rebuild history, then follow the newest
  one, reading only the bytes appended since the last read. A new launch folder is picked up when it
  appears.
- The screenshots folder is watched for new files. If it does not exist, the status strip says so and
  the app starts watching when it appears.
- Parsers are pure functions that turn text into events:
  - `raidMapLoaded { locationId, at }`
  - `raidEnded { at }`, from the application log's `PrepareSelectedProfileLocally` line (it follows
    the end of every finished raid in the player's logs, and repeats in the menu)
  - `questAccepted { taskId, at }`
  - `questTurnedIn { taskId, at }`
  - `screenshotTaken { file, position, rotation, at }`
- Events are de-duplicated by `(type, id, at)` and kept in the progress file. History therefore
  survives if the game deletes old log folders.

### Stage 1: map

- The Map tab renders the fork's map page for the current map.
- On `raidMapLoaded`, the app brings the Map tab to the front and switches to that map. Each
  `locationId` is mapped to a fork map key. Picking a map by hand still works.

### Language

Everything is in English, as in the game (the player's choice).

- **Interface:** English. The desktop entry sets the fork's i18n to `en` instead of detecting the
  system language. New strings go in the `en` translation files.
- **Game data:** quest, item, trader and map names are fetched in `en`.

### Stage 2: quest tracker

**States:** locked → available → accepted → ready to turn in → turned in. A quest can also be failed.

"Available" means every prerequisite quest is turned in and the quest matches the player's faction.
The player's level and trader loyalty are not tracked (same call as `quest_viewer.js`).

**Where a quest's state comes from:**
1. Log: `questAccepted` makes the quest accepted. `questTurnedIn` makes it turned in.
2. Manual: the player sets a quest's state by hand.
3. Inferred: a quest that is accepted or turned in implies its prerequisites were turned in (cascade,
   as in `quest_viewer.js`). Turning in a quest marks quests failed when the data's `failConditions` say
   so.

Between a log event and a manual mark, **the most recent one wins**, so an old manual mark never
blocks a later turn-in from the logs. Inferred states never override either.

Log events for task ids missing from the data are ignored and counted in the status strip.

**Objectives:** the player ticks them by hand, because the logs don't report them. When every
non-optional objective is ticked, the quest becomes "ready to turn in".

**Pins:**
- **Shown:** objectives of accepted quests that aren't ticked.
- **Hidden:** objectives of quests in any other state, and ticked objectives.
- **Manual override:** a manual hide or show on a quest or objective wins over the automatic rule until
  the player picks "back to automatic". Unlike state marks, these overrides stay put when new log
  events arrive.
- **Ticking objectives:** an objective is a plain checkbox. Counts like "kill 5" are not tracked.

**Quests tab:**
- Quests grouped by trader, with a state filter and search.
- Each quest lists its objectives with checkboxes, the pin visibility override and a badge saying where
  its state came from.

**First run:**
- Rebuild history from the logs.
- Offer to import a `quest-progress-*.json` file. Its done quests count as turned in, marked
  inferred, and its owned counts are kept.

### Stage 3: FIR list

**What counts:**
- **Quests:** `giveItem` objectives with `foundInRaid` from every quest of the player's faction that is
  not turned in, including quests not yet unlocked.
- **Hideout:** FIR item requirements of hideout levels not yet built.
- A toggle also shows non-FIR needs (quest `giveItem` deliveries without `foundInRaid`, and the hideout's
  non-FIR requirements), on their own rows, never summed with FIR ones. (Player's change, 2026-12-11.)
- Paired FIR `findItem` objectives and quest items are left out. "Any of a list" deliveries get their
  own rows, as in `quest_viewer.js`.

**Rows and counts:**
- One row per item: have / need, with a breakdown by source (each quest delivery, each hideout level).
- Owned counts are kept per source, as the viewers do.

**Hideout:** the player marks built levels by hand, with the prerequisite cascade. Offer to import a
`hideout-progress-*.json` file.

**Reused logic:** the viewers' logic is ported to ES modules/TypeScript under `src/desktop/`, with their
tests moved to rstest. Item names and icons come from the fork's items data.

### Stage 4: position from screenshots

Gate: confirm the file name format with a real in-game screenshot first.

- On `screenshotTaken`, the app parses the position and turns the rotation quaternion into a heading.
  It sets `settings.playerPosition` using the map of the last `raidMapLoaded`, and the map draws the
  arrow and pans to it.
- Positions from the same raid are joined into a trail. The next `raidMapLoaded` clears it.
- Screenshots taken after `raidEnded` (menu, hideout) are not part of the raid. Its arrow and trail
  stay on the map until the next raid.
- The screenshot file itself is never moved, renamed or deleted.

### Saving progress

- One `progress.json` in the app's data folder (`%APPDATA%\<app id>`). It holds:
  - quest overrides and ticked objectives
  - log events
  - built hideout levels and owned counts
  - settings (folders, faction)
  - UI choices
- `version` field. Atomic write (temp file, keep `.bak`, rename).
- Export/import of the whole file from the settings panel.

### Data from tarkov.dev

Through the fork's `apiRequest` against `json.tarkov.dev` with `gameMode: "pve"`. Whether
`json.tarkov.dev` accepts requests from the Tauri origin is untested. If it doesn't, the requests go
through Tauri's HTTP plugin instead of `fetch`.

### Testing

- Pure modules get unit tests with the fork's rstest: log parser, screenshot name parser, tracker
  rules, FIR aggregation.
- Fixtures are cut from real logs with account and session ids masked.
- UI is checked by hand in `desktop:dev`.

## Prerequisites on this PC

Rust (`rustup`) and Visual Studio Build Tools with the C++ workload, before Stage 1.

## Calls made without the player (correct if wrong)

- Quest state: the most recent of log and manual wins. Pin visibility overrides stay until reset.
- "Available" ignores player level and trader loyalty.
- Objectives are plain checkboxes, without counts.
- A raid loading brings the Map tab to the front.
- Turned-in quests and built hideout levels drop out of the FIR list together with their owned counts.
- Progress lives in one file in the app's data folder, with history copied out of the logs.

## Left to the builder

- Rust commands versus Tauri's fs plugin for watching and tailing files.
- The router in the desktop entry, which must work when served from Tauri's custom protocol.
- The `locationId` → fork map key table, from `json.tarkov.dev` map data if it has the id, else a
  hand-written table checked against the ids seen in the logs.
- The least invasive way to feed tracker state into `selectQuestsWithActive`.
- Which `prebuild` scripts the desktop build needs. The website's include steps the app doesn't need,
  such as the contributors list and the sitemap.
- Styling, using the fork's MUI theme and look.

## Risks

- The game's log format can change with a patch. Parsers fail loudly in the status strip, never
  silently.
- The game could change the screenshot name format with a patch, as with the logs.
- CORS from the Tauri origin is untested (HTTP plugin fallback).
- Upstream changes to the map page or the quests selector may conflict with the touch points.
