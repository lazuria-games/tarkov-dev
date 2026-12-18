# Tech stack

Versions are the ranges written in `package.json` and `src-tauri/Cargo.toml`; the lock files
(`pnpm-lock.yaml`, `src-tauri/Cargo.lock`) hold the exact ones.

## Desktop shell (Rust)

| Technology | Version | What it does here | Why |
|---|---|---|---|
| Tauri | `tauri` 2.13, `@tauri-apps/cli` and `@tauri-apps/api` ^2.13 | Window, Rust commands the page calls, installer | Small native app around a web page, so the website's React code is reused as is |
| Rust | edition 2024, rust-version 1.92 | The commands in `src-tauri/src/` | Tauri's language; reads game files and writes the progress file outside the web sandbox |
| tauri-plugin-single-instance | 2 | A second launch focuses the open window | One app writing one progress file |
| tauri-plugin-window-state | 2 (+ `@tauri-apps/plugin-window-state` ~2.5) | Remembers window size and place | The app lives on a second screen |
| tauri-plugin-opener | 2 (+ `@tauri-apps/plugin-opener` ~2.7) | Opens web links (wiki, tarkov.dev) in the browser | Links must not open inside the app |
| tauri-plugin-dialog | 2 | File pickers for export and import | Called from Rust only; the page has no dialog permission |
| tauri-plugin-log | 2 | Logs in debug builds | Debugging the dev app |
| serde, serde_json | 1.0 | JSON in and out of commands | Standard |
| zip | 9 (deflate only) | The export file (progress plus photos) | One file to back up or move |
| tempfile | 3 (dev only) | Rust tests | Tests write to throwaway folders |
| NSIS | bundle target in `src-tauri/tauri.conf.json` | The Windows installer | Installer for this PC only |

## App (TypeScript and React)

| Technology | Version | What it does here | Why |
|---|---|---|---|
| React | ^19.3 | Every screen | The website is React |
| Redux Toolkit, react-redux | ^2.13, ^9.3 | App state in slices (`src/desktop/store.ts`) | The website's data layer (`src/features/*`) is Redux already |
| React Router | ^8.5 | Tabs as routes (`/map/<map>`, `/quests`, `/fir`) | Reuses the website's map page route |
| Leaflet | ^1.9 | The interactive map, quest pins, own pins and drawings | The website's map is Leaflet |
| Cytoscape | ^3.35 | The quest dependency graph | Layout and pan or zoom for about 500 quests |
| MUI (`@mui/material`), `@mdi/js` | ^9.5, ^7.4 | Dialogs, inputs, icons | Already in the website |
| react-markdown, remark-gfm | ^10.1, ^4.0 | Quest notes in markdown | Added for the app: renders the notes as React elements, with tables and task lists |
| react-error-boundary | ^6.1 | A tab that crashes shows an error instead of a blank app | Already in the website |
| react-intersection-observer | ^11.0 | Long lists draw rows only when visible (`LazyRow`) | Quest and FIR lists are long |
| TypeScript | ^6.0 | All Companion code (`.ts`, `.tsx`) | The website is mostly JavaScript; new code is typed |

## Build and tests

| Technology | Version | What it does here | Why |
|---|---|---|---|
| rsbuild | ^2.2 | Builds the page; `rsbuild.desktop.config.ts` swaps entry, output folder and port | The website's bundler |
| rstest with jsdom, Testing Library | ^0.12; ^16.3 | Unit and screen tests (`*.test.ts(x)` next to the code) | The website's test runner (`rstest.config.ts`) |
| ESLint, Prettier, Stylelint | ^10.13, ^3.9, ^17.16 | Lint and format, run on commit by husky and lint-staged | The website's setup |
| pnpm | 12.4 (`packageManager` in `package.json`) | Packages and scripts | The website's package manager |
| Node | >= 24 | Scripts, dev server, tests | `engines` in `package.json` |
