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

**You have an export:** use "Import progress file…". It is the safest way: a .zip has the photos too.

If the app says at the top that `progress.json` was made by a newer version, just update the app. If it says the file could not be used or
read, do steps 1 to 4 below first, then open the app and import. It starts empty, which
is expected. While that message shows, nothing you do or import is kept, and an export made then doesn't have your progress.

**You don't:** the app keeps two kinds of copies in its own folder.

| File | What it is |
|---|---|
| `progress.json` | The current progress |
| `progress.json.bak` | The save just before the current one. Good when `progress.json` is damaged |
| `progress.v6.json`, with any number | Your progress just before an update changed the file's format |

1. **Close the app.** While it is open, it saves over these files.
2. Press Win+R, paste `%APPDATA%\dev.lazuria.tarkov-companion` and press Enter.
3. **Copy the whole folder,** with its `photos` folder, somewhere else, such as the Desktop. **Keep this copy:** the app deletes photos that
   its progress doesn't list.
4. Rename `progress.json` to `progress-broken.json`. If Explorer shows no `.json` endings, turn on View > Show > File name extensions first.
5. Make a copy of the file you want back and name the copy `progress.json`.
6. Open the app and check your quests, notes and pins.

An older file doesn't list newer photos, so they don't come back with it. Their images are still in the copy you made.

Don't open and close the app to "see if it comes back". It saves soon after it opens, so a good `progress.json.bak`, and then your photos, can be
lost in a few starts.

## Rules that matter

- **The app saves by itself,** half a second after a change and once more when it closes.
- **If the progress file can't be read, nothing is saved over it.** A message at the top says so, and stays there.
- **"Import progress file…" always makes a backup first.** If the backup fails, the import stops and nothing changes.
- **The two older tools' imports make no backup.** They act at once and can't be undone, so export first.
- **An import doesn't undo what the game's logs say.** Quests you accepted or turned in after the export stay that way.
- **A .json file has no photos.** Only the .zip brings them.
- **Importing from Quest Viewer** brings its finished quests, in place of those from an earlier Quest Viewer import, and its counts. A count
  you already have for the same need is replaced. What the logs or you said about a quest still wins.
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
| progress.json could not be read: … | Windows couldn't open the file. Restart the app. If it stays, follow "Bringing back lost progress" |
| Replaced, but not saved: … | The import only lasts until the app closes. Follow "You have an export", above |
| The photos could not be brought in, nothing was replaced: … | Try again, or use another export |
| The file is no longer there. / The app no longer knows which file you picked. Pick it again. | Pick it again |
| Progress not saved: … | The last save failed. The app tries again at the next change, and when it closes |

## Limits

- There is no merge: "Import progress file…" replaces everything but what the logs say.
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
