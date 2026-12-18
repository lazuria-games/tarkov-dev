# Files map

Where things live in the Companion's code. For how they fit together, see
`docs/companion/architecture.md`.

## Conventions

- Tests sit next to the file they test: `x.ts` and `x.test.ts`. Screen tests are `.test.tsx`; a few
  use data shaped like tarkov.dev's through the real hooks and store (`*.real-data.test.tsx`).
- A feature folder usually has `types.ts` (shapes and empty values), a `*Slice.ts` (Redux state and
  actions), `sanitize.ts` (reads its part of `progress.json`, repairing or dropping what has the wrong
  shape), components (`PascalCase.tsx`) and their `.css` beside them.
- Pure logic (rules, layouts, parsing) is kept out of components, in `kebab-case.ts` files, so it can be
  tested without rendering.
- Code reads tarkov.dev data from the website's slices (`src/features/*`) through narrow types of only
  the fields it needs (for example `FirQuest` in `src/desktop/fir/types.ts`).

## Root of `src/desktop/`

| File | What it holds |
|---|---|
| `src/desktop/index.tsx` | Entry: English, game mode `pve`, map settings seeded, router and store |
| `src/desktop/store.ts` | The one Redux store: website slices plus the Companion's |
| `src/desktop/persistence.ts` | `progress.json`: its shape, version, reading (with older versions) and writing |
| `src/desktop/desktop-state.ts` | Status of the followers (logs, raid) shown in the status strip |

## `src/desktop/shell/` — the app frame

Feature page: [settings-export-import.md](features/settings-export-import.md).

- **Screens:** `src/desktop/shell/DesktopApp.tsx` (tab bar, routes, followers started, banners),
  `src/desktop/shell/SettingsDialog.tsx`, `src/desktop/shell/StatusStrip.tsx`,
  `src/desktop/shell/TabError.tsx`, `src/desktop/shell/LostPhotos.tsx` (photos whose quest or pin is
  gone), `src/desktop/shell/Section.tsx` and `src/desktop/shell/LazyRow.tsx` (building blocks of the
  long lists).
- **Rules:** `src/desktop/shell/ProgressSaver.tsx` (when progress is written),
  `src/desktop/shell/use-follow-raid.ts` (move to the raid's map once per raid),
  `src/desktop/shell/map-defaults.ts` (map page settings forced at every start),
  `src/desktop/shell/web-address.ts` and `src/desktop/shell/open-link.ts` (which links may open).
- **Data in:** `src/desktop/shell/progress-transfer.ts` (what an import is about to replace).

## `src/desktop/game-files/` — reading the game's logs

Feature page: [raid-follow.md](features/raid-follow.md).

- **Data in:** `src/desktop/game-files/log-sessions.ts` (session folder and file names),
  `src/desktop/game-files/application-log.ts` (raid map loaded, raid ended),
  `src/desktop/game-files/push-notifications.ts` (quest accepted, turned in),
  `src/desktop/game-files/map-ids.ts` (game map names to the website's map keys).
- **Followers:** `src/desktop/game-files/log-follower.ts` (polls the newest session),
  `src/desktop/game-files/log-history.ts` (reads every session at start to rebuild quest history).
- **Bridge:** `src/desktop/game-files/tauri-bridge.ts`, the typed wrappers of every Rust command.

## `src/desktop/tracker/` — quest state

Feature page: [quest-tracker.md](features/quest-tracker.md).

- **Rules:** `src/desktop/tracker/rules.ts` (a quest's state from log events, manual marks and its
  requirements; where "locked", "available" and "inferred" come from),
  `src/desktop/tracker/pins.ts` (which objectives get a pin: override, ticked, quest state),
  `src/desktop/tracker/selectors.ts` (the computed view the screens read).
- **State:** `src/desktop/tracker/trackerSlice.ts`, `src/desktop/tracker/types.ts`.
- **Data in:** `src/desktop/tracker/sanitize.ts`, `src/desktop/tracker/import.ts` (Quest Viewer
  import).

## `src/desktop/quests/` — the Quests tab

Feature page: [quests-tab.md](features/quests-tab.md).

- **Screens:** `src/desktop/quests/QuestsPage.tsx`, `src/desktop/quests/QuestRow.tsx`,
  `src/desktop/quests/QuestFilters.tsx`.
- **Rules:** `src/desktop/quests/quest-list.ts` (grouping and filters),
  `src/desktop/quests/quest-maps.ts` (which maps a quest is on; map variants count as their base map),
  `src/desktop/quests/quest-pins.ts` (the pins of a quest's objectives).

### `src/desktop/quests/graph/` — the quest graph

Feature page: [quest-graph.md](features/quest-graph.md).

- **Screens:** `src/desktop/quests/graph/GraphPanel.tsx`, `src/desktop/quests/graph/GraphCanvas.tsx`
  (Cytoscape, loaded only when the panel is open).
- **Rules:** `src/desktop/quests/graph/quest-graph.ts` (nodes and edges from quest requirements and
  loyalty gates), `src/desktop/quests/graph/graph-layout.ts` (bands per trader),
  `src/desktop/quests/graph/graph-focus.ts` (what lights up around a chosen quest),
  `src/desktop/quests/graph/graph-style.ts`, `src/desktop/quests/graph/graph-colors.ts`.
- **Data:** `src/desktop/quests/graph/gate-levels.ts`, the loyalty level of each finished-quests
  counter (not in tarkov.dev's data).

## `src/desktop/fir/` — the FIR items tab

Feature page: [fir.md](features/fir.md).

- **Screens:** `src/desktop/fir/FirPage.tsx`, `src/desktop/fir/FirSectionView.tsx`,
  `src/desktop/fir/FirRowView.tsx`, `src/desktop/fir/FirFilterMenu.tsx`,
  `src/desktop/fir/CategoryRulesEditor.tsx`, `src/desktop/fir/IgnoredQuestsList.tsx`.
- **Rules:** `src/desktop/fir/needs.ts` (which FIR items are still needed and how many; money never
  listed), `src/desktop/fir/hideout.ts` (station levels built), `src/desktop/fir/categories.ts` (the
  page's sections), `src/desktop/fir/origin.ts` (grouping by origin),
  `src/desktop/fir/rules.ts` (category rules), `src/desktop/fir/membership.ts` (which of the player's
  categories a row is in: by hand or by rule).
- **State:** `src/desktop/fir/firSlice.ts`, `src/desktop/fir/types.ts`,
  `src/desktop/fir/data-state.ts` (loading and error states of the data the page needs).
- **Data in:** `src/desktop/fir/sanitize.ts`, `src/desktop/fir/import.ts` (Hideout Viewer import).

## `src/desktop/labels/` — the player's groups and categories

Feature page: [quests-tab.md](features/quests-tab.md), [fir.md](features/fir.md).

Shared by quest groups and FIR categories (each keeps its own set).

- **Rules:** `src/desktop/labels/labels.ts` (names allowed, create, rename, delete).
- **Screens:** `src/desktop/labels/LabelChips.tsx`, `src/desktop/labels/LabelPicker.tsx`,
  `src/desktop/labels/ManageLabelsDialog.tsx`, `src/desktop/labels/NewLabelField.tsx`.

## `src/desktop/views/` — how each tab is arranged

Grouping, filters, collapsed sections, graph height, map panel open: `src/desktop/views/types.ts`,
`src/desktop/views/viewsSlice.ts`, `src/desktop/views/sanitize.ts`.

## `src/desktop/map/` — the Map tab

Feature page: [map.md](features/map.md).

- **Screens:** `src/desktop/map/MapTab.tsx` (wraps the website's map page), `src/desktop/map/MapPanel.tsx`
  and `src/desktop/map/PanelQuest.tsx` (the sidebar of the map's quests), `src/desktop/map/PinPhotos.tsx`,
  `src/desktop/map/LayersHost.tsx`.
- **Rules:** `src/desktop/map/map-quests.ts` (the sidebar's quests, tracked first; show or hide their
  pins), `src/desktop/map/pin-popup.ts` (controls added to pin popups, such as ticking an objective),
  `src/desktop/map/pin-place.ts` (what a pin is, for its photos), `src/desktop/map/focus-pins.ts` and
  `src/desktop/map/go-to.ts` (jumping to pins).
- **Types:** `src/desktop/map/leaflet.d.ts` (Leaflet ships none).

## `src/desktop/pins/` — own pins and drawings

Feature page: [own-pins.md](features/own-pins.md).

- **Screens:** `src/desktop/pins/MyPins.tsx`, `src/desktop/pins/PinForm.tsx`,
  `src/desktop/pins/PinBadge.tsx`, `src/desktop/pins/PinMessages.tsx`.
- **Rules:** `src/desktop/pins/draft.ts` (editing a pin step by step), `src/desktop/pins/pin-editor.ts`
  (drawing and dragging on the map), `src/desktop/pins/shape-geometry.ts` (lines, areas, circles in game
  meters), `src/desktop/pins/floors.ts`, `src/desktop/pins/own-pin-layers.ts`,
  `src/desktop/pins/pin-icons.ts`, `src/desktop/pins/use-own-pins.ts`.
- **State and data in:** `src/desktop/pins/pinsSlice.ts`, `src/desktop/pins/types.ts`,
  `src/desktop/pins/sanitize.ts`.

## `src/desktop/notebook/` and `src/desktop/photos/` — notes and photos

Feature page: [notes-photos.md](features/notes-photos.md).

- **Notes:** `src/desktop/notebook/NotesBox.tsx`, `src/desktop/notebook/notebookSlice.ts`,
  `src/desktop/notebook/sanitize.ts`.
- **What a photo belongs to:** `src/desktop/notebook/types.ts` (`PhotoPlace`),
  `src/desktop/notebook/places.ts` (when two pins count as one place),
  `src/desktop/notebook/lost-places.ts` (photos whose place is gone).
- **Adding and showing photos:** `src/desktop/photos/add-photo.ts` (a pasted image or address),
  `src/desktop/photos/image-file.ts` (size and type checks, conversion to WebP),
  `src/desktop/photos/photo-source.ts`, `src/desktop/photos/PhotoStrip.tsx`,
  `src/desktop/photos/PhotoViewer.tsx`, `src/desktop/photos/PhotoMessages.tsx`.

## `src/desktop/position/` — position from screenshots

Feature page: [position.md](features/position.md).

- **Data in:** `src/desktop/position/screenshot-follower.ts` (polls the folder),
  `src/desktop/position/screenshot-name.ts` (position and heading from a file name).
- **Rules:** `src/desktop/position/trail.ts` (the raid's screenshots, oldest first),
  `src/desktop/position/use-player-position.ts` (player arrow, trail, moving to the raid's map).
- **State:** `src/desktop/position/positionSlice.ts`, `src/desktop/position/types.ts`.

## `src/desktop/docs-check/`

`src/desktop/docs-check/doc-paths.ts` and its test: `pnpm test` fails when these docs name a path, or link
a page, that no longer exists.

## Rust: `src-tauri/`

| File | What it holds |
|---|---|
| `src-tauri/src/lib.rs` | App setup: plugins, the `photo://` protocol, command list |
| `src-tauri/src/main.rs` | Starts the app |
| `src-tauri/src/game_files.rs` | Read roots and reading the game's folders: `set_read_roots`, `list_dir`, `list_files`, `read_appended` |
| `src-tauri/src/state_file.rs` | The app's data folder, atomic writes: `load_state`, `save_state`, `keep_old_progress` |
| `src-tauri/src/photos.rs` | Photo files: `save_photo`, `clean_photos`, the protocol's answers |
| `src-tauri/src/archive.rs` | Export and import (.zip): `export_progress`, `pick_progress_file`, `import_photos` |
| `src-tauri/src/closing.rs` | Closing only after the page saved: `close_window` |
| `src-tauri/tauri.conf.json` | Window, build commands, installer |
| `src-tauri/capabilities/` | What the page is allowed to call |
| `src-tauri/Cargo.toml` | Rust crates |

Rust tests are inside the files that have logic (`#[cfg(test)]` in game_files, state_file, photos, archive), run with `cargo test` in `src-tauri/`.

## Where do I change…

| Question | Start here |
|---|---|
| A quest's pins don't hide when it's turned in | `src/desktop/tracker/pins.ts`, then `src/desktop/tracker/rules.ts` |
| A quest shows the wrong state | `src/desktop/tracker/rules.ts` |
| The game wrote a new kind of log line | `src/desktop/game-files/push-notifications.ts` or `src/desktop/game-files/application-log.ts` |
| A raid's map isn't recognized | `src/desktop/game-files/map-ids.ts` |
| Position from a screenshot is wrong | `src/desktop/position/screenshot-name.ts` |
| An FIR item is missing or counted wrong | `src/desktop/fir/needs.ts` |
| An item lands in the wrong FIR category | `src/desktop/fir/rules.ts`, `src/desktop/fir/membership.ts` |
| Add a field to the progress file | the feature's `types.ts` and `sanitize.ts`, then `src/desktop/persistence.ts` (bump the version; back up first) |
| How the quest graph is laid out | `src/desktop/quests/graph/graph-layout.ts` |
| A new Rust command | the right file in `src-tauri/src/`, `src-tauri/src/lib.rs`, a wrapper in `src/desktop/game-files/tauri-bridge.ts` |
| Something on the website's map page itself | `src/pages/map/index.jsx`, and note it in `docs/companion/upstream-changes.md` |
