# Notes and photos

Your own notes on quests, and photos on quests, objectives and any pin of the map. For example, a wiki photo of where an item is, on the pin
itself.

## What you see and do

**Notes:** open a quest in the Quests tab and click "Add note". You can use markdown: lists, bold, links, tables. "Done" shows it formatted and "Edit"
goes back. It is saved as you type.

**Photos:** click "+ Photo" and paste (Ctrl+V). It takes:

- an image, such as one copied with the Windows snipping tool;
- image files copied in Explorer, several at once;
- the address of an image on the web. From the wiki, open the photo first and copy the image's address.

A small photo opens large with a click. The arrow keys go through the others of the same place. The ✕ removes it, and "Undo" stays for 6
seconds.

**On the map,** a pin with photos has a ring. Point at it to see the first one, or click it to see all.

## Rules that matter

| You add it to | It shows |
|---|---|
| A quest | On the quest, in the Quests tab |
| An objective | On the objective, and on each of its pins |
| One pin of an objective | On that pin, and on the objective. Not on the objective's other pins |
| Any other map pin, such as an extract or a stash | On that pin |
| Your own pin | On that pin |

- **Versions of a map share photos:** one added on Night Factory also shows on Factory.
- **The app keeps its own copy of a photo,** so it stays even if the site removes it. Photos are reduced to at most 2560 pixels on the longer
  side.
- **"online only" means there is no copy,** because the site doesn't allow it. The photo needs the internet, and is gone if the site
  removes it.
- **Photos never disappear along with their place.** If a quest or pin leaves the game, or you delete your own pin, its photos go to Settings, under
  "Photos without a place". There you can look at them or remove them. If only an objective's pin is gone, its photo stays on the objective.
- **An empty note is no note.** There is no Undo for a note you erase.

## Limits

- A photo can have at most 50 MB.
- There is no drag and drop. Paste instead.
- A photo can't be moved to another place. Add it there again.
- Notes are only for quests, not for objectives or pins. The note of a quest that leaves the game is kept in the file, but not shown.
- "Photos without a place" only appears when there is one.

## In the code

| File | What it does |
|---|---|
| `src/desktop/notebook/NotesBox.tsx` | A quest's note |
| `src/desktop/notebook/places.ts` | Which photos show where (`pinPhotos`, `objectivePhotos`) |
| `src/desktop/notebook/lost-places.ts` | Photos without a place (`lostPhotos`) |
| `src/desktop/photos/add-photo.ts` | Pasting, downloading, "online only" |
| `src/desktop/photos/image-file.ts` | Size limits and conversion to WebP |
| `src/desktop/photos/PhotoStrip.tsx` | The photos of one place and "+ Photo" |
| `src/desktop/map/pin-photos.ts` | Ring and preview on pins |
| `src-tauri/src/photos.rs` | The files. At every start, those no photo uses are deleted |

Most pins have no id of their own, so a pin is known by its position, with 5 cm of tolerance (`sameSpot`). What is saved is in
[progress-file.md](../data/progress-file.md). All folders: [files-map.md](../files-map.md).

## Tests

`pnpm test src/desktop/notebook`, `pnpm test src/desktop/photos` and `src/desktop/map/pin-photos.test.ts`
