# The game's files

The app follows the game only by **reading** two folders. It never writes there, never touches the
game's process or memory, and never sends input. Both folders can be changed in Settings.

**Privacy:** the logs hold account and session ids. Never copy log text into fixtures, exports or the
repo without masking them.

## Logs

Default folder: `C:\Battlestate Games\Escape from Tarkov\Logs` (`DEFAULT_LOGS_DIR` in
`src/desktop/persistence.ts`).

- One folder per game launch: `log_<yyyy.mm.dd>_<H-mm-ss>_<game version>`. The hour is not
  zero-padded, so folders are sorted by parsed time, not by name (`src/desktop/game-files/log-sessions.ts`).
- Inside, among others: `<session> application_<index>.log` (the highest index is the current one) and
  `<session> push-notifications_<index>.log` (read in index order).
- Every line starts `<date> <time>|<game version>|<level>|<log name>|<message>`.

### Quest events: push-notifications

A notification is a header line followed by a pretty-printed JSON object
(`src/desktop/game-files/push-notifications.ts`). Quest messages carry `"type"` and
`"templateId": "<taskId> <key>"`:

| `type` | key | Meaning |
|---|---|---|
| 10 | `description` | Quest **accepted** |
| 12 | `successMessageText` | Quest **turned in** |

The task ids match json.tarkov.dev `pve/tasks`. No message for a single objective done, and none for a
failed quest, has been seen: objectives are ticked by
hand. A quest counts as failed when the player says so. One with no state yet also does when another quest
named in its fail conditions is turned in (`src/desktop/tracker/rules.ts`).

### Raid events: application log

`src/desktop/game-files/application-log.ts` reads:

| Message | Event |
|---|---|
| `scene preset path:maps/<bundle>.bundle` | Raid map loaded (e.g. `shopping_mall`, `rezerv_base_preset`) |
| `TRACE-NetworkGameCreate ... Location: <id>,` | Raid map loaded (e.g. `bigmap`, `RezervBase`, `TarkovStreets`) |
| `PrepareSelectedProfileLocally ProfileId:` | Raid ended (also written now and then in the menu) |

`src/desktop/game-files/map-ids.ts` turns bundle names and location ids into the website's map keys.
Some ids are marked "unconfirmed" (known game ids not yet seen in this player's logs), and the bundles
of Labs, Ground Zero and Labyrinth are unknown. Those three move the app only if their unconfirmed id turns
out right.

### How logs are followed

- **At start**, `src/desktop/game-files/log-history.ts` reads the quest events of every session folder,
  oldest first, so quest states are rebuilt from the whole history.
- **While running**, `src/desktop/game-files/log-follower.ts` polls the newest session every 2 s and
  reads only the bytes added since the last poll (`read_appended`). A file that got shorter is read
  again from the start; a notification whose JSON is not finished yet is read again next time.
- Events are kept in `tracker.events` of `progress.json`, so history survives the game deleting old log
  folders.

## Screenshots

Default folder: `Documents\Escape from Tarkov\Screenshots` (`defaultScreenshotsDir` in
`src/desktop/game-files/tauri-bridge.ts`). Only file names are read, never the images.

A screenshot taken in a raid is named with the player's position and rotation
(`src/desktop/position/screenshot-name.ts`):

```
<yyyy-mm-dd>[<hh-mm>]_<x>, <y>, <z>_<qx>, <qy>, <qz>, <qw>[_<extra>] (<k>).png
```

- `x, y, z` are the position in game meters; `y` points up, so the map uses `x` and `z`.
- `qx, qy, qz, qw` are a rotation quaternion; the heading is the forward direction on the ground.
- Numbers may have a sign, decimals and, for tiny values, an exponent (`1.2E-05`).
- Menu screenshots have no position and are ignored.

`src/desktop/position/screenshot-follower.ts` polls the folder every 2 s and reports the list when it
changes; `src/desktop/position/trail.ts` keeps the screenshots taken during the current raid, oldest
first, which draw the player arrow and the trail. Screenshots after the raid's end are ignored. Whether a
hideout screenshot carries a position has not been checked.

## Fragile after a game update

Look here first when quests or raids stop being followed:

1. The log line formats: the header regex in `src/desktop/game-files/push-notifications.ts`, the line
   regex in `src/desktop/game-files/application-log.ts`.
2. The quest message types and keys (10 / `description`, 12 / `successMessageText`).
3. New maps or renamed bundles: `src/desktop/game-files/map-ids.ts`.
4. Session folder and file names: `src/desktop/game-files/log-sessions.ts`.
5. The screenshot name pattern: `src/desktop/position/screenshot-name.ts`.
