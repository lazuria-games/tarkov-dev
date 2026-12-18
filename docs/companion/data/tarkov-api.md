# tarkov.dev data

All game data comes from **json.tarkov.dev**, through the website's own data layer. The app never
calls the GraphQL API (`api.tarkov.dev/graphql`): it is deprecated for this project.

## How it is fetched

- `src/modules/api-request.mjs` fetches `https://json.tarkov.dev/<path>`, plus `<path>_<lang>` for
  translations, with `cache: "no-cache"` so unchanged data comes back as a 304.
- Each slice in `src/features/*` has a `do-fetch-*.mjs` that builds the path from the game mode, for
  example `src/features/quests/do-fetch-quests.mjs`.
- The game mode is always `pve`: `src/desktop/index.tsx` dispatches `setGameMode("pve")` at start.
  The language is always English.

## Endpoints the Companion uses

| Path | Slice | Used for |
|---|---|---|
| `pve/tasks` | `src/features/quests/` | Quests, objectives, requirements, quest pins on the map; task ids match the game's log ids |
| `pve/maps` | `src/features/maps/` | Map names, keys, layers and floors, extracts and other map pins |
| `pve/items` | `src/features/items/` | Items and their handbook categories (FIR page, quest items) |
| `pve/traders` | `src/features/traders/`, also fetched with items | Trader names and order (quest grouping, graph bands, category rules) |
| `pve/hideout` | `src/features/hideout/` | Stations and level requirements (FIR needs for the hideout) |

Each also fetches its `_en` translation file. The store also holds the website's other slices (barters,
crafts, season, status), which the Companion's screens do not rely on.

## What does not come from tarkov.dev

- **Loyalty gates in the quest graph.** json.tarkov.dev names the game's finished-quests counters
  (`variableId`) but not the loyalty level each one stands for. Those levels were taken from the
  official wiki on 2026-12-03 and live in `src/desktop/quests/graph/gate-levels.ts`. A counter missing
  there only leaves the level out of the gate's name.
- **The map images** are the website's own, in `public/maps/`.
