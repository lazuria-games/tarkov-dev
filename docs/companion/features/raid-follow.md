# Raid follow

When a raid loads, the app goes to its map by itself.

## What you see and do

Nothing to do. As the raid loads, the app opens the Map tab on the right map, whatever tab you were on. After that you can look
at anything else: it won't pull you back until the next raid or your next screenshot.

The status strip in the top bar says how things are going. If it is cut off, point at it to read it all.

| Message | What it means, and what to do |
|---|---|
| Logs: starting | The app just opened. Wait a moment |
| Logs: watching | All good |
| Logs: folder not found — set it in Settings | The game isn't in the usual folder. Choose its Logs folder in Settings |
| Logs: error — … | The folder couldn't be read. The app tries again every 2 seconds |
| Raid: Customs (bigmap) · 21:40 | The last raid: its map, the name the game gives it, and when it started |
| Unknown map: … | The app doesn't know this name. It stays on the map it shows. Pick the map by hand, and tell Claude the name |
| Screenshots: folder not found yet | Normal if you never took one. The game creates the folder with the first |
| Screenshots: error — … | The folder couldn't be read. The app tries again by itself |
| Last screenshot 21:52 | Your position was read from it |
| 1 screenshot without a position | It was taken in this raid, but its name has no position |
| Quests: 7 accepted | How many quests are accepted or ready to turn in |
| 1 log event for an unknown quest | The game named a quest that tarkov.dev doesn't have. Nothing to do |

The strip changes color when there is a problem with the logs, or an error with the screenshots.

## Rules that matter

- **It moves only while the raid loads.** The game names the map up to twice then, and the app follows each time. After that, only the
  next raid or a new screenshot moves it.
- **Opening the app in the middle of a raid works:** it reads the current game session from its beginning, and goes to the last raid's
  map.
- **It only reads the game's newest session,** every 2 seconds.

## Limits

- **Labs, Ground Zero and Labyrinth aren't confirmed.** The game writes two names for each map. For these three, the app doesn't know
  the first one. The second is a known name that had not been seen in your logs when the list was made, on 2026-12-11. So the
  strip may say "Unknown map" for a moment, or for the whole raid.
- The app doesn't know day from night: Factory always opens as Factory.

## In the code

| File | What it does |
|---|---|
| `src/desktop/game-files/log-follower.ts` | Reads what the game adds to its logs |
| `src/desktop/game-files/application-log.ts` | Finds a raid's map and its end |
| `src/desktop/game-files/map-ids.ts` | The game's map names. **A new name goes here** |
| `src/desktop/desktop-state.ts` | The current raid and the unknown map |
| `src/desktop/shell/use-follow-raid.ts` | Moves the app, once per raid |
| `src/desktop/shell/StatusStrip.tsx` | The messages above (`statusText`) |

The log lines are in [game-files.md](../data/game-files.md). All folders: [files-map.md](../files-map.md).

## Tests

`pnpm test src/desktop/game-files`, `src/desktop/shell/use-follow-raid.test.tsx` and
`src/desktop/shell/status-text.test.ts`
