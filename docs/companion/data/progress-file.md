# The progress file

Everything the player has done in the app lives in one file plus a folder of photos. Losing it means
losing marks, counts, notes, photos and pins, so **back it up before running code that changes its
format** (the dev app included).

## Where it lives

`%APPDATA%\dev.lazuria.tarkov-companion\` (the folder is named after the app's identifier in
`src-tauri/tauri.conf.json`):

| File | What it is |
|---|---|
| `progress.json` | The current progress |
| `progress.json.bak` | The previous save, kept by every write |
| `progress.v<N>.json` | A copy of a version N file, made once before a newer app first saves over it (numbered, like `progress.v<N> (2).json`, when that name holds something else) |
| `photos/<uuid>.webp` | The photos; their records are in `progress.json` |

The dev app reads and writes the same folder as the installed app. An app started from a Claude session
sees a private copy of AppData instead; the player's real files are the ones PowerShell shows (see
`docs/companion/dev-guide.md`).

## Shape

Written by `serializePersisted` in `src/desktop/persistence.ts`, as indented JSON:

```json
{
  "version": 7,
  "settings": { "logsDir": "C:\\Battlestate Games\\Escape from Tarkov\\Logs", "screenshotsDir": null },
  "tracker": {
    "faction": "USEC",
    "events": [{ "type": "questAccepted", "taskId": "5936d90786f7742b1420ba5b", "at": 1765000000000 }],
    "marks": { "<questId>": { "state": "turnedIn", "at": 1765000000000 } },
    "ticked": ["<objectiveId>"],
    "pinOverrides": { "<objectiveId>": "hidden" },
    "imported": null,
    "tracked": ["<questId>"],
    "groups": { "labels": [{ "id": "<id>", "name": "Raid night" }], "assigned": { "<questId>": ["<id>"] } }
  },
  "fir": {
    "built": { "<stationId>": 2 },
    "owned": { "<objectiveId or hideout requirement id>": 3 },
    "showNonFir": false,
    "categories": { "labels": [], "assigned": {} },
    "rules": { "<categoryId>": [{ "kind": "trader", "id": "<traderId>" }] },
    "ignoredQuests": ["<questId>"]
  },
  "views": { "quests": { "groupBy": "map", "...": "..." }, "graph": { "open": true, "height": 400 },
             "fir": { "groupBy": "category", "split": "category", "hidden": [], "collapsed": [] },
             "map": { "panelOpen": true, "collapsed": [] } },
  "notes": { "<questId>": "markdown text" },
  "photos": [{ "id": "<uuid>", "place": { "kind": "quest", "questId": "<questId>" }, "placeName": "Debut", "addedAt": 1765000000000 }],
  "pins": [{ "id": "<id>", "map": "customs", "name": "Stash 1", "icon": "...", "group": null, "floor": null,
             "spot": { "x": 0, "z": 0 }, "color": "#ff0000", "shape": null, "width": 3, "opacity": 100, "filled": false }]
}
```

The exact types are in each feature's `types.ts`:

| Part | Type | File |
|---|---|---|
| `settings` | `DesktopSettings` | `src/desktop/persistence.ts` |
| `tracker` | `TrackerData` | `src/desktop/tracker/types.ts` |
| `fir` | `FirData` | `src/desktop/fir/types.ts` |
| `views` | `Views` | `src/desktop/views/types.ts` |
| `notes`, `photos` | `Notebook`, `Photo`, `PhotoPlace` | `src/desktop/notebook/types.ts` |
| `pins` | `OwnPin` | `src/desktop/pins/types.ts` |

Quest states are **not** stored: they are computed from `events`, `marks` and the quest requirements
(`src/desktop/tracker/rules.ts`). A mark of `"notStarted"` undoes an accept or turn-in from the logs.

## Versions

The current version is 7 (`FILE_VERSION` in `src/desktop/persistence.ts`).

| Version | Added |
|---|---|
| 1 | Settings only (round 1, stage 1) |
| 2 | Tracker |
| 3 | The fir part (before it, owned counts imported from Quest Viewer stay in `tracker.imported`) |
| 4 | Tracked quests, labels (quest groups, FIR categories), views |
| 5 | Notes and photos |
| 6 | Own pins |
| 7 | FIR category rules, ignored quests, FIR filters |

How each kind of file is handled:

- **No file:** start with the defaults.
- **Older version:** read it, filling what is missing with defaults, and copy it to
  `progress.v<N>.json` (`keep_old_progress`) before the first save. If that copy fails, the app refuses
  the file and saves nothing.
- **Newer version, or not JSON:** refused with a message; the app then never saves, so the file is not
  lost.
- **A part with the wrong shape:** each `sanitize.ts` repairs what it can and drops the rest, field by
  field, so one bad field never costs the whole file.

## Saving

`src/desktop/shell/ProgressSaver.tsx` writes 500 ms after the last change (at most 2 s while changes
keep coming), and once more before the window closes (`src-tauri/src/closing.rs` waits for it).
`save_state` writes `progress.json.tmp`, copies the current file to `progress.json.bak`, then renames, so
after a power cut the file is either the old one or the new one (`src-tauri/src/state_file.rs`).

## Photos

- Pasted as an image or copied from a pasted web address, converted to WebP (`src/desktop/photos/image-file.ts`)
  and saved as `<uuid>.webp` by `save_photo`. Up to 50 MB each.
- A photo from a site that refuses copying is kept as its address only (`onlineOnly`).
- The page shows them through the `photo://` protocol, which serves only names the app gives.
- At start, before photos can be added, `clean_photos` deletes the files neither `progress.json` nor
  its backup lists. If either file cannot be read, nothing is deleted.
- A photo whose quest or pin is gone is not deleted: it is listed in Settings under "Photos without a place"
  (`src/desktop/shell/LostPhotos.tsx`).

## Export and import

- **Export** (Settings): `tarkov-companion-progress-YYYY-MM-DD.zip` in the Downloads folder, never over
  an existing file (a number is added). It holds `progress.json` and `photos/<uuid>.webp` for each
  listed photo (`src-tauri/src/archive.rs`). Photos that cannot be read are counted and reported, never
  stop the export.
- **Import** (Settings): a .zip export or a bare `progress.json`. Nothing in the file is trusted: names
  and sizes are checked in Rust, the progress must have a version and a settings part, and a newer
  version is refused. The player sees what will be replaced (and how many photos are missing) before
  confirming (`src/desktop/shell/progress-transfer.ts`), and the current progress is exported to Downloads
  before it is replaced.
- **Older tools:** Settings can also import Quest Viewer progress (`src/desktop/tracker/import.ts`) and
  Hideout Viewer progress (`src/desktop/fir/import.ts`).
