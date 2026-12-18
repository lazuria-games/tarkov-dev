# Architecture

## Layers

The Companion is a web page (React) inside a native window (Tauri). The page cannot touch the disk, so
everything outside it goes through a small set of Rust commands.

1. **Game files on disk.** The game writes logs and screenshots. The app only reads them.
2. **Rust commands** (`src-tauri/src/`). Read the game folders the page is allowed to read, and read
   and write the app's own data folder (`progress.json`, its backup, the photos).
3. **Followers** (`src/desktop/game-files/`, `src/desktop/position/`). Poll the game folders through
   the commands, turn new log lines and new screenshot names into events.
4. **Redux store** (`src/desktop/store.ts`). The website's slices (tarkov.dev data) plus the
   Companion's own slices. Quest states are computed from the stored events and the player's marks,
   never stored themselves (`src/desktop/tracker/selectors.ts`, `src/desktop/tracker/rules.ts`).
5. **Screens** (`src/desktop/shell/`, `src/desktop/map/`, `src/desktop/quests/`, `src/desktop/fir/`).
   The Map tab wraps the website's own map page (`src/pages/map/index.jsx`).
6. **Saved state.** `src/desktop/persistence.ts` writes the saved slices into one `progress.json`
   through `src/desktop/shell/ProgressSaver.tsx`, 500 ms after the last change (at most 2 s while
   changes keep coming) and before the window closes.

tarkov.dev data comes in through the website's own data layer (`src/features/*`, fetching the
json.tarkov.dev endpoints, game mode `pve`). See `docs/companion/data/tarkov-api.md`.

## Data flow

```mermaid
flowchart LR
    subgraph Game["Game (read only)"]
        Logs["Logs folder<br/>application, push-notifications"]
        Shots["Screenshots folder<br/>file names only"]
    end
    subgraph Rust["Rust commands"]
        Read["list_dir, list_files,<br/>read_appended"]
        State["load_state, save_state,<br/>keep_old_progress"]
        Photos["save_photo, clean_photos,<br/>photo:// protocol"]
        Archive["export_progress,<br/>pick_progress_file, import_photos"]
    end
    subgraph Page["React page"]
        LogF["Log follower<br/>+ log history"]
        ShotF["Screenshot follower"]
        Store["Redux store"]
        Screens["Map, Quests, FIR,<br/>Settings"]
        Saver["ProgressSaver"]
    end
    API["json.tarkov.dev<br/>(pve)"]
    Data[("App data folder<br/>progress.json, .bak, photos/")]

    Logs --> Read --> LogF -->|quest events, raid map| Store
    Shots --> Read --> ShotF -->|position, trail| Store
    API -->|src/features/*| Store
    Store --> Screens -->|marks, notes, pins...| Store
    Store --> Saver --> State --> Data
    Data --> State -->|at start| Store
    Screens --> Photos --> Data
    Screens --> Archive
```

## State

```mermaid
flowchart TB
    subgraph Website["Website slices (tarkov.dev data, not saved by the app)"]
        W["items, crafts, barters, hideout, quests, traders,<br/>maps, settings, sockets, status, season"]
    end
    subgraph Companion["Companion slices"]
        T["tracker: faction, quest events from logs, manual marks,<br/>ticked objectives, pin overrides, tracked quests, quest groups"]
        F["fir: hideout levels built, owned counts, item categories,<br/>category rules, ignored quests"]
        V["views: how each tab is grouped, filtered, collapsed"]
        N["notebook: quest notes, photo records"]
        P["pins: own pins and drawings"]
        Pos["position: screenshot status, the raid's trail"]
    end
    Saved[("progress.json")]
    T --> Saved
    F --> Saved
    V --> Saved
    N --> Saved
    P --> Saved
```

`position` is not saved: it is rebuilt from the screenshot folder. The settings part of the file
(logs folder, screenshots folder) is kept by the shell, not by a slice. The file's format is in
`docs/companion/data/progress-file.md`.

## Rust commands

All are registered in `src-tauri/src/lib.rs` and called through the typed wrappers in
`src/desktop/game-files/tauri-bridge.ts`.

| Command | File | What it does |
|---|---|---|
| `set_read_roots` | `src-tauri/src/game_files.rs` | Sets the folders the page may read (logs and screenshots) |
| `list_dir` | `src-tauri/src/game_files.rs` | Folder names in a readable folder (the logs' session folders) |
| `list_files` | `src-tauri/src/game_files.rs` | Files in a readable folder, with modified time (screenshots) |
| `read_appended` | `src-tauri/src/game_files.rs` | The complete lines added to a log since a byte offset |
| `load_state` | `src-tauri/src/state_file.rs` | Reads `progress.json` |
| `save_state` | `src-tauri/src/state_file.rs` | Writes `progress.json` atomically, keeping the old one as `progress.json.bak` |
| `keep_old_progress` | `src-tauri/src/state_file.rs` | Copies the file to `progress.v<version>.json` before a newer format replaces it |
| `save_photo` | `src-tauri/src/photos.rs` | Saves a photo the player pasted or gave by address (WebP, UUID name) |
| `clean_photos` | `src-tauri/src/photos.rs` | Deletes photos neither `progress.json` nor its backup lists |
| `export_progress` | `src-tauri/src/archive.rs` | Writes the export (.zip with progress and photos) to Downloads, never over a file |
| `pick_progress_file` | `src-tauri/src/archive.rs` | Opens a file picker and reads an export or a bare progress file |
| `import_photos` | `src-tauri/src/archive.rs` | Brings in the photos of the picked export |
| `close_window` | `src-tauri/src/closing.rs` | Closes the window once the page has saved |

Photos are shown through the `photo://` protocol registered in `src-tauri/src/lib.rs`, which only
serves names the app itself gives (a UUID plus `.webp`).

## How it sits in the website's code

- **Own entry and build.** `src/desktop/index.tsx` is the entry. `rsbuild.desktop.config.ts` reuses the
  website's `rsbuild.config.ts` and swaps the entry, the output folder (`build-desktop/`) and the dev
  server port (1420). `src-tauri/tauri.conf.json` points Tauri at both.
- **Fixed language and mode.** The entry sets English and dispatches `setGameMode("pve")`.
- **Routes.** A `MemoryRouter`: `/map/<map>`, `/quests`, `/fir`. Tabs are lazy loaded. One error boundary around
  the routes shows `src/desktop/shell/TabError.tsx` when a tab crashes, and resets when the route changes.
- **Reused from the website:** the map page, the data slices in `src/features/*`, the MUI theme, the
  loading component. The few edits made to those files are in `docs/companion/upstream-changes.md`.
- **One store.** `src/desktop/store.ts` lists the website's slices plus the Companion's;
  `src/desktop/store.test.ts` fails when the website gains a slice this list lacks.

## Safety

- The page may read only the folders given to `set_read_roots`; `src-tauri/src/game_files.rs` checks
  every path against them at the moment of reading.
- Nothing is ever written in the game's folders.
- Capabilities (`src-tauri/capabilities/`) allow only the core set, opening http and https links, and
  window state. The file dialog is used from Rust only, so the page cannot open one.
- Photo names, export names and archive entries are checked in Rust so no name can lead out of the
  app's folders; archive reads are capped in size.
- A second launch only focuses the open window (single-instance plugin), so two windows never write the
  same `progress.json`.
- `csp` is `null` in `src-tauri/tauri.conf.json`: the page loads the website's remote images and
  data. Worth revisiting if the app ever loads untrusted content.
