# Upstream changes

The Companion lives in its own folders (`src/desktop/`, `src-tauri/`), but a few of the website's own
files had to change. These are the files that can conflict when pulling from upstream
(`the-hideout/tarkov-dev`). Each change is written so the website behaves exactly as before: every hook
checks for something only the desktop store has.

The list is `git diff custom..HEAD` outside `src/desktop/`, `src-tauri/`, `docs/` and `CLAUDE.md`.
Keep it in step when one of these files changes again.

## `src/pages/map/index.jsx`

The website's map page, reused whole by the Map tab.

- **`companion` prop.** `Map({ companion })`: only the desktop app passes it. The page calls
  `companion.onMapDrawn(map, currentMap, activateMarkerLayer)` after drawing a map, and
  `companion.decoratePopup(popupContent, questLink, quest, objective)` for each quest pin popup (where
  the app adds ticking and photos).
- **Tracked quests.** Reads `state.tracker?.data.tracked`; pins of tracked quests get the
  `tracked-quest-marker` class, a larger icon (34 px instead of 24) and a higher z-index.
- **Player trail.** Reads `state.position?.trail` and draws it as a "Player trail" layer under
  Landmarks, in its own pane under the player arrow (`getPlayerPane`).
- **Popup link.** The quest link element is created before being appended, so the app can decorate it.

**When pulling upstream:** this file is about 2,300 lines and changes often upstream. Keep the
`companion` calls in the map-drawn effect and in both quest pin loops (items and zones), keep the
effect dependencies (`trackedQuests`, `companion`, `hasPlayerTrail`), and run the Map tab tests
(`pnpm test src/desktop/map`).

## `src/pages/map/index.css`

Adds `.tracked-quest-marker` (a yellow ring), with no transform since Leaflet positions markers with
it.

## `src/features/quests/index.js`

`selectQuestsWithActive` reads `state.tracker?.shownObjectiveIds`. When it is an array (desktop only),
`quest.active` and `objective.complete` follow the tracker's choice of which objectives get a pin,
instead of the website's own settings. On the website it is undefined and nothing changes.

**When pulling upstream:** if this selector's inputs change, keep `selectTrackerPins` as the last input
and the two `pinned ?` branches.

## `package.json` and `pnpm-lock.yaml`

- Scripts: `tauri`, `desktop:prepare-data`, `desktop:web-dev`, `desktop:web-build`, `desktop:dev`,
  `desktop:build`.
- Dependencies: `@tauri-apps/cli` (dev), `@tauri-apps/api`, `@tauri-apps/plugin-opener`,
  `@tauri-apps/plugin-window-state`, `cytoscape`, `react-markdown`, `remark-gfm`.

**When pulling upstream:** take upstream's versions, keep these lines, then `pnpm install` to rebuild the
lock file rather than merging it by hand.

## `.gitignore`

Adds `build-desktop/`, the desktop build's output.

## `rsbuild.desktop.config.ts` (new)

The desktop build: merges the website's `rsbuild.config.ts` and swaps the entry
(`src/desktop/index.tsx`), the output folder and the dev server port (1420). It breaks only if upstream
renames or restructures `rsbuild.config.ts`.

## Syncing from upstream

The remotes are `origin` (`lazuria-games/tarkov-dev`, the fork) and `upstream`
(`the-hideout/tarkov-dev`). `custom` is the fork's own branch; the Companion is on
`feat/desktop-companion` and is not merged into `custom` before the real raid test.

1. `git fetch upstream`
2. Bring upstream's changes into `custom` (merge `upstream/main`), resolving any conflict in the files
   above as described.
3. Merge `custom` into `feat/desktop-companion`.
4. `pnpm install`, then `pnpm test`, `pnpm typecheck`, `pnpm lint`, and open the dev app's Map tab.
