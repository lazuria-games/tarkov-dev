# Decisions

Settled choices and why. They are not reopened without the player. Each one links the spec that holds
the full discussion; the specs are in `docs/superpowers/specs/`.

Sources: R1 = `docs/superpowers/specs/2026-12-11-desktop-companion-design.md`,
R2 = `docs/superpowers/specs/2026-12-12-desktop-round-2-design.md`,
FIR = `docs/superpowers/specs/2026-12-17-fir-planning-design.md`,
DOCS = `docs/superpowers/specs/2026-12-17-companion-docs-design.md`.

## Product

| Decision | Why | Date | Source |
|---|---|---|---|
| A desktop app on the second screen, not an overlay | Nothing between the player and the game; an overlay stays a maybe-later | 2026-12-11 | R1 |
| PvE only, fixed in the app | The player plays PvE; one mode keeps data and logic simple | 2026-12-11 | R1 |
| UI and game data in English | The player's choice (they turned down a Portuguese UI); matches the game | 2026-12-11 | R1 |
| The old Map Assistant is not used (maps, pins, notes) | The player ruled it out | 2026-12-11 | R1 |
| The game is followed only through its own log and screenshot files | No risk to the game or the account; no process, memory or input | 2026-12-11 | R1 |
| Every quest or pin state shows where it came from (log, manual, inferred) and can be changed by hand | No state may change silently | 2026-12-11 | R1 |
| Quest state: the most recent of log and manual wins; pin overrides stay until reset | Logs can be missing or late; the player keeps the last word | 2026-12-11 | R1 |
| "Available" ignores player level and trader loyalty | Those are not in the logs | 2026-12-11 | R1 |
| Objectives are plain checkboxes, without counts | The logs say nothing about objectives | 2026-12-11 | R1 |
| A raid loading moves the app to its map, once per raid | The map that matters now, while still letting the player look elsewhere | 2026-12-11 | R1 |
| Never count a non-FIR item toward an FIR need | The whole point of the FIR list | 2026-12-11 | R1 |
| Installer for this PC only: no auto-update, no code signing | One user | 2026-12-11 | R1 |

## Architecture

| Decision | Why | Date | Source |
|---|---|---|---|
| The app lives inside this fork (`src/desktop/`, `src-tauri/`) | Reuses the 2,000-line map page and all data code; costs a few small upstream edits (see `docs/companion/upstream-changes.md`) | 2026-12-11 | R1 |
| Tauri | Small native window around the website's React code | 2026-12-11 | R1 |
| Game data only from the json.tarkov.dev endpoints, never GraphQL | GraphQL is deprecated for this project | 2026-12-11 | R1 |
| One progress file in the app's data folder, with quest history copied out of the logs | One place to back up; history survives the game deleting old logs | 2026-12-11 | R1 |
| The app never saves over a file it cannot read, including a newer version | Saving would destroy the player's progress | 2026-12-12 | R2 stage 1 |
| An older file is copied to `progress.v<N>.json` before the first save in a new format | The older app can still be opened on its own file | 2026-12-12 | R2 |
| One app at a time (single instance) | Two windows would write over each other's progress and delete each other's photos | 2026-12-13 | commit d18fa3a6 |
| No new map-drawing library for own pins | leaflet-draw and geoman bring their own toolbars or slow the map's thousands of pins | 2026-12-13 | R2 stage 5 |
| Cytoscape for the quest graph | MIT, no dependencies, already used by the earlier Quest Flowchart graph | 2026-12-13 | R2 stage 4 |
| Loyalty levels of quest gates hard-coded from the wiki | json.tarkov.dev does not give them | 2026-12-13 | R2 stage 4 |

## Organizing

| Decision | Why | Date | Source |
|---|---|---|---|
| Labels rather than folders: a quest or item can be in several groups | Fits "Raid night" and "Kappa" at once; a quest is then listed once per group | 2026-12-12 | R2 stage 1 |
| Quests tab starts grouped by map; FIR page by category | Builder's call, kept | 2026-12-12 | R2 stage 1 |
| A turned-in quest keeps its star | It has no pins by then; the "Active" filter leaves it out | 2026-12-12 | R2 stage 1 |
| Map: a panel beside the map, not over it | Nothing covers the map; it loses about 300 px while open | 2026-12-12 | R2 stage 2 |
| Quest graph: the camera moves in the full graph, rather than redrawing a part | The whole is always there | 2026-12-13 | R2 stage 4 |
| Own pins: edited in the panel, shown live on the map | The whole drawing stays in view | 2026-12-13 | R2 stage 5 |
| Variants of a map share their own pins | Factory and Night Factory are the same place | 2026-12-13 | R2 stage 5 |
| FIR categories by live rules (worked out at every render), not one-off assignment | Planning in blocks that stay right as the hideout and quests move on | 2026-12-17 | FIR |
| A row in a player category always shows the whole item | The player's choice (the GPU example in the spec) | 2026-12-17 | FIR |
| Only quests can be ignored on the FIR page, not hideout levels | Scope kept small | 2026-12-17 | FIR |

## Photos and export

| Decision | Why | Date | Source |
|---|---|---|---|
| Photos are files in the app's folder; the export is a .zip with progress and photos | `progress.json` stays small (photos inside it would mean ~25 MB rewritten per click) and photos are not lost with the computer | 2026-12-12 | R2 stage 3 |
| Photos of a pin or quest that is gone are kept, under Settings → Photos without a place | Never lose the player's data by side effect | 2026-12-12 | R2 stages 3 and 5 |

## Process

| Decision | Why | Date | Source |
|---|---|---|---|
| Each stage gets a design approved by the player, then a plan | The player decides what gets built | 2026-12-11 | R1 |
| No merge into `custom` before the player's real raid test | A simulated raid passed; the real one has not been done yet | 2026-12-12 | the player, in conversation |
| Back up the player's `progress.json` before code that changes its format runs | Format changes are where data can be lost | 2026-12-12 | the player, in conversation |
| Docs in `docs/companion/` for the player and Claude; `pnpm test` checks their paths | So the docs stay true | 2026-12-17 | DOCS |
