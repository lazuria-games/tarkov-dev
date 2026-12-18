# Own pins and drawings

Mark your own places on a map: a stash, a route, an area to avoid.

## What you see and do

**Make a pin:** right-click the map where it goes, or click "+ New pin" in the panel and then the map. The panel becomes a form:

- **Name.** Left empty, it becomes "Pin".
- **Icon** and **Color.** There are signs and the map's own icons.
- **Group:** the part of Layers it belongs to, such as Extracts or Loose Loot. Without one it goes under "Customized".
- **Floor,** on maps that have floors.
- **Shape:** None, Line, Area or Circle, with line width, opacity and fill.

Nothing is kept until you click "Save". "Cancel" gives up.

**Find, edit and copy:** "My pins", in the panel, lists the pins of the map. The name takes you to the pin, ✎ edits it and ⧉ copies it. The pin itself has
Edit and Copy too. For a copy, click where it goes. It opens as a new pin, with everything from the first one except its photos and floor: the
floor is the one on screen.

**Delete:** edit the pin and click "Delete". "Undo" stays for 6 seconds.

**Draw a line or an area:**

| Action | What it does |
|---|---|
| Click | Adds a point. A line starts at the pin |
| Double-click or Enter | Finishes |
| Backspace | Takes the last point back |
| Esc | Gives up the drawing. Again, gives up the edit |

**Change what is drawn:**

| Action | What it does |
|---|---|
| Drag a square | Moves a point, or changes the size of a circle |
| Drag a dot | Adds a point there |
| Right-click a square | Removes the point |
| Drag the shape | Moves the shape and the pin |
| Drag the pin | Moves the pin alone. A circle goes along, and a line keeps starting at it |
| "Draw again" | Starts the line or area over |

## Rules that matter

- **An unsaved pin waits for you.** You can go to another map or tab and come back to it. It is lost when the app closes or
  when you import a progress file.
- **One pin at a time on each map.** Save or cancel it before starting another.
- **Changing the shape loses nothing during the edit.** Go from Line to Circle and back, and your line is still there.
- **A pin's photos stay when you delete it.** They go to "Photos without a place" in Settings, and "Undo" puts them back on the pin.
- **Versions of a map share pins.** One made on Factory is also on Night Factory.
- **Each group in Layers has a "My pins" line** for yours. Saving a pin turns that line on, so you always see what you saved.
- **If a floor leaves the map, its pins go to the ground floor.** They aren't lost.

## Limits

- Pins can't be made in full screen. Editing or copying one leaves full screen.
- An area needs at least 3 corners.
- A pin belongs to one map and can't be moved to another.

## In the code

| File | What it does |
|---|---|
| `src/desktop/pins/use-own-pins.ts` | Joins saved pins, map and panel |
| `src/desktop/pins/draft.ts` | The pin being edited, without the map: every change is a function here |
| `src/desktop/pins/pin-editor.ts` | Mouse and keys on the map |
| `src/desktop/pins/own-pin-layers.ts` | Draws saved pins and their rows in Layers |
| `src/desktop/pins/PinForm.tsx` | The form |
| `src/desktop/pins/pin-icons.ts` | The icons that can be chosen |
| `src/desktop/pins/pinsSlice.ts` | Saved pins, unsaved ones and Undo |

What is saved is in [progress-file.md](../data/progress-file.md). All folders: [files-map.md](../files-map.md).

## Tests

`pnpm test src/desktop/pins`
