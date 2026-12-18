# Settings, export and import

The folders the app reads, your faction, and how to keep your progress safe. Opens with "⚙ Settings" in the top bar.

## What you see and do

| Setting | What it is |
|---|---|
| Game logs folder | Where the game writes its logs. Change it if the game isn't in the usual folder |
| Screenshots folder | Where the game saves screenshots |
| Faction | BEAR or USEC. Quests of the other one are left out |

These three only change when you click "Save". "Reset to default" puts the usual folders back in the fields, and still needs "Save".

**Export progress** saves everything in one .zip in your Downloads folder: quests, FIR items, notes, photos, pins and settings. Do it before anything
risky, and now and then. It never replaces an older export.

**Import progress file…** replaces everything with an export:

1. Pick the file. Nothing changes yet.
2. The app shows what the file has and what you have now. Compare them.
3. Click "Replace", or "Keep current" to give up.
4. The app first exports your current progress to Downloads, then replaces it, and tells you where that copy is.

**Import Quest Viewer progress…** and **Import Hideout Viewer progress…** bring in what you had in the older tools.

**Photos without a place** appears here when a photo's quest or pin is gone ([notes-photos.md](notes-photos.md)).

## Bringing back lost progress

**You have an export:** use "Import progress file…". It is the safest way.

**You don't:** the app keeps two kinds of copies in its own folder.

| File | What it is |
|---|---|
| `progress.json` | The current progress |
| `progress.json.bak` | The save just before the current one. Good when `progress.json` is damaged |
| `progress.v6.json`, with any number | Your progress just before an update changed the file's format |

1. **Close the app.** While it is open, it saves over these files.
2. Press Win+R, paste `%APPDATA%\dev.lazuria.tarkov-companion` and press Enter.
3. **Copy the whole folder** somewhere else, such as the Desktop. If anything goes wrong, you still have it.
4. Rename `progress.json` to `progress-broken.json`.
5. Make a copy of the file you want back and name the copy `progress.json`.
6. Open the app and check your quests, notes and pins.

Don't open and close the app to "see if it comes back": `progress.json.bak` is replaced at every save, so a good copy can be lost in seconds.

## Rules that matter

- **The app saves by itself,** half a second after a change and once more when it closes.
- **If the progress file can't be read, nothing is saved over it.** A message at the top says so, and stays there.
- **Nothing is replaced without a backup.** If the export before an import fails, the import stops and nothing changes.
- **A .json file has no photos.** Only the .zip brings them.
- **Importing from Quest Viewer** adds its finished quests and its counts. What the logs or you said about a quest still wins.
- **Importing from Hideout Viewer** replaces your station levels and adds its counts. A count you already have for the same need is replaced.
- **The app only reads the game's folders.** It never changes anything there.

## When it says no

| Message | What it means, and what to do |
|---|---|
| This file is not a progress export from this app, or it is damaged. | Pick another file |
| Made by a newer version of the app (file version …). | Update the app first |
| A photo in the file is damaged. / A photo in the file is too large. | Nothing was replaced. Use another export |
| The file changed after you picked it. Pick it again. | Pick it again |
| Backup export failed, nothing was replaced: … | Usually a full disk or a blocked Downloads folder. Fix that and try again |
| Could not use progress.json: … | The file is damaged. Follow "Bringing back lost progress" |
| progress.json was made by a newer version of the app. … | Update the app |
| Progress not saved: … | The last save failed. The app tries again at the next change, and when it closes |

## Limits

- There is no merge: an import replaces everything.
- There is no automatic backup other than the copies above. Exports are up to you.
- The folders are typed in, there is no button to choose them.

## In the code

| File | What it does |
|---|---|
| `src/desktop/shell/SettingsDialog.tsx` | The dialog and the steps of an import |
| `src/desktop/shell/progress-transfer.ts` | Checks a picked file, and the messages above |
| `src/desktop/persistence.ts` | Reads and writes the progress, older versions included |
| `src/desktop/shell/ProgressSaver.tsx` | When it saves |
| `src-tauri/src/archive.rs` | The .zip |
| `src-tauri/src/state_file.rs` | Safe writing, and the copies |

The whole format is in [progress-file.md](../data/progress-file.md). All folders: [files-map.md](../files-map.md).

## Tests

`src/desktop/persistence.test.ts`, `src/desktop/shell/SettingsDialog.test.tsx`,
`src/desktop/shell/progress-transfer.test.ts`, and `cargo test` in `src-tauri/`
