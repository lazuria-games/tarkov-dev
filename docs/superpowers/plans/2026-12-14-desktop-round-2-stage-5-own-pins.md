# Desktop Round 2, Stage 5: Own Pins and Drawings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** The player makes pins of their own on the map, with name, icon, group, floor, color and a line, area or circle, and edits them in the left panel.

**Architecture:** Saved pins are a new part of the progress file and of the store. Editing works on a *draft*, a plain object that pure functions change, kept in the store per map and never saved. Two Leaflet-only files draw: one the saved pins, as rows of the page's layer control; one the draft with its handles. React holds the form and the list. One hook in the Map tab joins them.

**Tech Stack:** React 19, Redux Toolkit, Leaflet 1.9, rstest (jsdom). No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-12-desktop-round-2-design.md` ("Stage 5: own pins and drawings"), mockups `2026-12-13-own-pins-mockup-edit.png` and `-saved.png` beside it.

## Global Constraints

- Everything the player sees is in English. All code, comments and commit messages are in English.
- No file of the website changes: only `src/desktop/` and `docs/`. No new dependency. Nothing copied from another program's code.
- Progress file version becomes 6. A file without pins opens with none. One bad pin never costs the others.
- Limits: line width 1 to 12 px (whole), opacity 10 to 100 % (whole), the fill is at a quarter of the edge's opacity. A line has at least 1 point after the pin, an area at least 3. New pins: `#ff5a4d`, width 4, opacity 90, filled, no shape, no group, icon `mapMarker`.
- Row names: "My pins" in each group with own pins; pins without a group in the group "Customized", last in the list. Layer keys `own_<group>` and `own_Customized`.
- Undo after Delete: 6 seconds, text "Pin deleted". Photos of a deleted pin stay, under "Photos without a place".
- The player's real `progress.json` is never used by dev runs: the probe app has its own identifier.
- Agents never commit and never add dependencies: the controller does both. Commit messages carry no AI attribution. Stage explicit paths, never `git add -A`.
- Checks: `pnpm exec rstest run src/desktop --pool.maxWorkers=1`, `pnpm exec tsc --noEmit` (no error in `src/desktop`), `pnpm exec eslint src/desktop`, `pnpm exec stylelint "src/desktop/**/*.css"`, `pnpm exec prettier --check src/desktop`. The computer is short of memory: one check at a time, agents run only their own test files.

## Facts checked in the app's window (2026-12-13)

- `map.layerControl.addOverlay(layer, "My pins", {groupKey: "Spawns", layerKey: "own_Spawns", groupName: "Spawns"})` puts a row in the page's own group. With `layer.key` set to the same key, a click on the row or the group is saved by the page in `localStorage.savedMapSettings.hiddenLayers`, and gone from there when ticked again. The page doesn't read it for our layer: we do, before adding it to the map.
- Dispatching `new CustomEvent("layerToggle", {detail: {key, checked: true}})` on the control's container makes the page forget that the row was off.
- The page's data refresh calls `removeGroupFromMap("Spawns")` and the like: our row and layer go with it. A `MutationObserver` on the control's `_overlaysList` sees it and can add both again. Rows keep the order they were added in, groups are sorted A→Z, and each group's element has `data-key`.
- Marker layers without `options.position` are left alone by the page's floor code. So own pins must not have `position`, and fade by themselves.
- A floor is a layer of the control with `options.layerType === "level"` and `options.overlay`; `options.name` is its name in `maps.json`. At most one is on the map.
- `pointer-events: none` on `.leaflet-interactive` lets clicks fall through to the map. A drag gives no `click`. A double click gives `click`, `click`, `dblclick`. A right click on a pin reaches the map's `contextmenu`, and Leaflet then stops the browser's menu.
- The map's units are the game's meters on every map (`latLng = [z, x]`); Icebreaker alone is drawn stretched, so a circle there looks oval. A circle is drawn as a polygon of 64 points.
- Full screen is the browser's: `document.fullscreenElement` is the map.
- In jsdom a Leaflet map needs `renderer: new L.SVG()` in its options (see `FakeMap` in `MapTab.test.tsx`). The real layer control can be used in tests: `import "../../modules/leaflet-control-groupedlayer.js"`.

## Running tasks in parallel (the player likes parallel agents)

- **First:** Task 1 (controller).
- **Wave 1 (parallel):** Tasks 2 and 3. **Wave 2 (parallel):** Tasks 4, 5 and 6. **Then:** Task 7, and Task 8 in the running app.

After each wave the controller runs every check, has the wave reviewed, and commits each task by explicit path.

## Review Focus

1. **tarkov.dev's data is refreshed while pins are on the map or one is being edited:** pins and rows come back, the edit doesn't notice. *(Task 4 test `rows the page throws away come back`; Task 7 test `a redraw keeps the pin being edited`)*
2. **A raid starts in the middle of an edit:** the unsaved pin waits on its map. *(Task 7 test `an unsaved pin waits on its map`)*
3. **A double click to end a line:** no second point on the same spot. *(Task 5 test `a double click ends the line without a point twice`)*
4. **Backspace or Enter typed in the Name field while drawing:** the text changes, the drawing doesn't. *(Task 5 test `keys typed in a field don't reach the drawing`)*
5. **A pin saved into a row that is turned off:** the row is turned on, so the pin doesn't vanish. *(Task 4 test `showRow turns a hidden row on for good`)*

---

## File Structure

All in `src/desktop/pins/` unless said otherwise.

| File | Responsibility |
|---|---|
| `types.ts` | The shapes below |
| `pin-icons.ts`, `own-pins.css` | The icons to choose from, and a pin's look |
| `floors.ts` | A map's floors, the one shown, showing another |
| `shape-geometry.ts` | A pin's outline, middles, distances |
| `sanitize.ts`, `pinsSlice.ts` | Saved pins: reading them, the store |
| `draft.ts` | Every change of a pin being edited |
| `own-pin-layers.ts` | Saved pins on the map and in the layer control |
| `pin-editor.ts`, `pin-editor.css` | The draft on the map: handles, drawing, choosing a spot |
| `PinForm.tsx`, `MyPins.tsx`, `pin-form.css` | The panel's fields and list |
| `PinMessages.tsx` | "Pin deleted" with Undo |
| `use-own-pins.ts` | Joins store, map and panel |
| `../map/{MapTab,MapPanel}.tsx`, `../map/{pin-place,pin-photos}.ts`, `../map/leaflet.d.ts`, `../map/map-panel.css` | Where it plugs in |
| `../persistence.ts`, `../store.ts`, `../shell/*`, `../notebook/*` | Saving, export, photos on own pins |

### Task 1: Shared types, icons, floors, geometry (controller)

**Files:** create `types.ts`, `pin-icons.ts`, `own-pins.css`, `floors.ts`, `shape-geometry.ts` with tests; modify `../map/leaflet.d.ts` (what Tasks 4 and 5 use: the layer control's `_layers`, `addOverlay`, `removeLayer`, `_overlaysList`, dragging, mouse events, `setLatLng`, `setLatLngs`, `setStyle` and so on).

**Interfaces, produces:**

```ts
// types.ts
export type Spot = { x: number; z: number }; // in the game's meters
export type PinShape =
    | { kind: "line"; points: Spot[] } // after the pin, where the line starts
    | { kind: "area"; points: Spot[] }
    | { kind: "circle"; radius: number }; // around the pin
export type ShapeKind = PinShape["kind"];
export type PinGroup = "Extracts" | "Hazards" | "Landmarks" | "Loose Loot" | "Lootable Items" | "Spawns" | "Tasks" | "Usable";
export type OwnPin = {
    id: string; map: string; // the base map's key
    name: string; icon: string; group: PinGroup | null; floor: string | null; // null: the main one
    spot: Spot; color: string; shape: PinShape | null;
    width: number; opacity: number; filled: boolean; // of the shape, kept while there is none
};
export type Draft = {
    pin: OwnPin; isNew: boolean;
    kept: { line: Spot[]; area: Spot[]; radius: number | null }; // of the kinds not chosen now
    drawing: { kind: "line" | "area"; points: Spot[]; before: PinShape | null } | null; // pin.shape is null meanwhile
};
export const PIN_GROUPS: PinGroup[]; // A→Z
export const CUSTOMIZED = "Customized";
export const MIN_POINTS: Record<"line" | "area", number>; // 1, 3
export const defaultLook: Pick<OwnPin, "icon" | "group" | "color" | "shape" | "width" | "opacity" | "filled">;
// pin-icons.ts
export type PinIcon = { id: string; name: string; path?: string; image?: string }; // a sign has a path, a map icon an image
export const PIN_ICONS: { title: string; icons: PinIcon[] }[]; // "Signs", "Spawns", "Loot", "Extracts", "Other"
export const DEFAULT_ICON = "mapMarker";
export const isPinIcon: (id: string) => boolean;
export const pinHtml: (pin: { icon: string; color: string }) => string; // the inside of .desktop-own-pin; an unknown icon gives the default
export const PIN_SIZE = 34;
// floors.ts
export const floorsOf: (mapKey: string) => string[]; // a variant's too
export const floorOf: (pin: OwnPin, floors: string[]) => string | null; // null for one the map doesn't have
export const floorLabel: (floor: string | null) => string; // null: "Ground"
export function shownFloor(map: L.Map): string | null;
export function showFloor(map: L.Map, floor: string | null): void;
// shape-geometry.ts
export const toLatLng: (spot: Spot) => L.LatLngTuple;
export const toSpot: (latLng: L.LatLng) => Spot; // to the centimeter
export const outlineOf: (spot: Spot, shape: PinShape) => Spot[]; // a line with the pin first; a circle as 64 points
export const middle: (a: Spot, b: Spot) => Spot;
export const distance: (a: Spot, b: Spot) => number;
```

Signs, in this order: `mapMarker` Marker, `flag` Flag, `star` Star, `alert` Warning, `help` Question, `eye` Lookout, `crosshairs` Target, `skull` Skull, `run` Route, `accountGroup` Squad, `treasureChest` Stash, `home` Safe place (paths from `@mdi/js`). Map icons: every PNG of `public/maps/interactive/` but the two `player-position` ones, id = file name without `.png`.

- [x] **Step 1: Failing tests**

```ts
test("every icon of the map can be chosen, once"); // reads the folder: PNG names minus player-position* equal the image ids
test("an unknown icon is drawn as the default one");
test("a variant has its base map's floors", () => expect(floorsOf("night-factory")).toEqual(floorsOf("factory")));
test("a floor the map lacks counts as the main one", () => expect(floorOf({ ...pin, floor: "9th Floor" }, ["2nd Floor"])).toBeNull());
test("showing a floor takes the other one away, and null takes both"); // real layer control with two level layers
test("a line starts at the pin, a circle keeps its distance on all 64 points");
test("a map's variants in maps.json all have a base map"); // baseMapKey(alt) === key for every altMaps entry
```

- [x] **Step 2:** Run them, see them fail.
- [x] **Step 3:** Implement.
- [x] **Step 4:** Run `pnpm exec rstest run src/desktop/pins --pool.maxWorkers=1`, expected PASS.
- [x] **Step 5: Commit** `feat(desktop): types, icons and geometry of own pins`.

### Task 2: Saving own pins, and photos that belong to them

**Files:** create `sanitize.ts`, `pinsSlice.ts` with tests; modify `../store.ts`, `../persistence.ts`, `../shell/{ProgressSaver,DesktopApp,SettingsDialog,LostPhotos}.tsx`, `../notebook/{types,places,sanitize,lost-places}.ts`, and the tests that spell out a whole progress file, store or place.

**Interfaces, consumes:** Task 1. **Produces:**

```ts
export function sanitizePins(raw: unknown): OwnPin[];
export type PinsSliceState = {
    data: OwnPin[]; loaded: boolean;
    drafts: Record<string, Draft>; // by base map; not saved
    removed: OwnPin | null; // for Undo; not saved
};
export const pinsLoaded; // OwnPin[]: drafts and removed go
export const draftSet; // { map: string; draft: Draft | null }
export const pinSaved; // OwnPin: replaces the one with its id or is added; its map's draft goes
export const pinDeleted; // id: into `removed`; a draft of it goes
export const pinRestored; export const removedPinForgotten;
// store: root.pins; PersistedFile: pins: OwnPin[]
// notebook/types.ts: PhotoPlace gains { kind: "ownPin"; pinId: string; map: string }
// lostPhotos(photos, data: { quests; maps; ownPinIds: Set<string> })
```

- [x] **Step 1: Failing tests**

```ts
test("a pin is read back as it was saved"); // one of each shape
test("what is wrong in a pin is repaired"); // name "" → "Pin"; icon, group, color unknown → defaults (group null); width 99 → 12, 0 → 1, 2.6 → 3; opacity 5 → 10; filled "x" → true; floor 3 → null; map "night-factory" → "factory"
test("a shape with too few good points is left out, the pin stays"); // line with none, area with two good ones, circle of radius 0, -1, NaN
test("a pin without a place, a map or an id, or with an id seen before, is left out");
test("raw that is no list gives none"); // undefined, 3, {}
test("a file before version 6 has no pins, and is copied before the first save"); // version 5 → keep_old_progress with 5; the next save says 6
test("saving replaces the pin with the same id in its place and drops the map's draft only");
test("a deleted pin comes back with Undo");
test("loading other progress drops drafts and Undo");
test("drafts are never written to the file");
test("a photo of an own pin is lost only while the pin doesn't exist"); // also with no quests and no maps loaded
test("the replace question counts own pins"); // "2 own pins", "1 own pin"
```

- [x] **Step 2:** See them fail.
- [x] **Step 3:** Implement. `ProgressSaver` also waits for `pins.loaded` and saves `pins.data` (not the slice). `exportCurrent`, `currentProgress` and `replaceProgress` in `DesktopApp` carry pins. `LostPhotos` titles them "Customs · <name>" as it does pins.
- [x] **Step 4:** Run the changed test files, expected PASS.
- [x] **Step 5: Commit** `feat(desktop): own pins in the progress file`.

### Task 3: Changing a draft

**Files:** create `draft.ts`, `draft.test.ts`.

**Interfaces, consumes:** Task 1. **Produces** (each returns a new draft, or the same one when nothing changes):

```ts
export function newDraft(id: string, map: string, spot: Spot, floor: string | null): Draft;
export function editDraft(pin: OwnPin): Draft;
export function withFields(draft: Draft, fields: Partial<Pick<OwnPin, "name" | "icon" | "group" | "floor" | "color" | "width" | "opacity" | "filled">>): Draft;
export function chooseShape(draft: Draft, kind: ShapeKind | null, radius: number): Draft; // radius: for a first circle
export function drawAgain(draft: Draft): Draft; // line or area: from nothing
export function addPoint(draft: Draft, spot: Spot): Draft;
export function takePointBack(draft: Draft): Draft;
export function canFinish(draft: Draft): boolean; // enough points
export function finishDrawing(draft: Draft): Draft; // same draft when not canFinish
export function cancelDrawing(draft: Draft): Draft; // back to the shape before
export function movePin(draft: Draft, spot: Spot): Draft;
export function moveAll(draft: Draft, by: Spot): Draft; // pin and shape
export function movePoint(draft: Draft, index: number, spot: Spot): Draft;
export function insertPoint(draft: Draft, index: number, spot: Spot): Draft; // before `index`
export function removePoint(draft: Draft, index: number): Draft; // never below MIN_POINTS
export function setRadius(draft: Draft, radius: number): Draft; // at least 1, to the decimeter
export function canSave(draft: Draft): boolean; // not while a drawing has too few points
export function pinToSave(draft: Draft): OwnPin; // name trimmed, "Pin" without one; a drawing with enough points is finished
```

- [x] **Step 1: Failing tests**

```ts
test("a new pin has the default look and no shape");
test("a line or an area without points starts a drawing, a circle is there at once");
test("going from area to line and back brings the area back"); // kept, also after the area was changed
test("choosing the same kind, or none without a shape, changes nothing"); // same object
test("None takes the shape off, and choosing the kind again brings it back");
test("a drawing with too few points can't be finished or saved"); // line 0, area 2
test("giving up a drawing brings the shape before back"); // also after drawAgain
test("taking back the only point leaves an empty drawing");
test("moving the pin moves a circle, the start of a line, and not an area");
test("moving all moves every point by the same");
test("a point goes in before the index, also at the end"); // index === points.length
test("the last needed point can't be removed");
test("saving trims the name, and an empty one becomes Pin");
test("saving in the middle of a drawing with enough points keeps it");
```

- [x] **Step 2:** See them fail.
- [x] **Step 3:** Implement.
- [x] **Step 4:** Run `draft.test.ts`, expected PASS.
- [x] **Step 5: Commit** `feat(desktop): editing an own pin, step by step`.

### Task 4: Saved pins on the map

**Files:** create `own-pin-layers.ts`, `own-pin-layers.test.ts`; modify `own-pins.css`, `../map/{pin-place,pin-photos}.ts` and their tests, `../map/map-panel.css` (group `Customized` last: the overlays list as a flex column, `[data-key="Customized"] { order: 1 }`).

**Interfaces, consumes:** Task 1; from Task 2 only `PhotoPlace`. **Produces:**

```ts
export type OwnPinLayers = {
    update: (pins: OwnPin[], editedId: string | null) => void; // the edited one isn't drawn, its row stays
    goTo: (id: string) => void; // shows its row and floor, moves there, opens the popup
    showRow: (group: PinGroup | null) => void; // turns the row on, for good
    stop: () => void; // layers and rows go
};
export function showOwnPins(map: L.Map, options: { floors: string[]; onEdit: (id: string) => void }): OwnPinLayers;
```

Pins in a pane at z-index 610 and shapes in one at 410 (below the page's pins). Marker options: `title` the name, `ownPin: { id, map }`, no `position`. `pinPlace` gives such a marker `{ place: { kind: "ownPin", pinId, map }, name }`, and `watchPins` also prepares one added on its own, as it does quest pins.

Popup: name in bold, "Hazards · 2nd Floor" (only the group on a map without floors, "Customized" without a group), a button "Edit". Shape: `weight` width, `opacity` opacity/100, `fillOpacity` a quarter of it, `fill` false for lines and unfilled ones, `bubblingMouseEvents: false`; a click on it opens its pin's popup.

On another floor than `shownFloor`, marker and shape get the class `desktop-off-floor` (marker 0.2, path stroke 0.2 and fill 0.02, as the page's); a click on one shows its floor first. `goTo` zooms in to at least the middle between min and max zoom, and never out. Only pins whose object changed are drawn again.

- [x] **Step 1: Failing tests** (real layer control, two level layers)

```ts
test("each group with pins gets one row My pins, pins without a group go to Customized");
test("the row goes with its last pin");
test("rows the page throws away come back, after the page's"); // removeGroupFromMap("Spawns"), then the page adds its own; ours is last in the group
test("a row turned off before stays off, and its pins off the map"); // savedMapSettings in localStorage, also damaged JSON
test("showRow turns a hidden row on for good"); // layerToggle event with { key, checked: true }, layer on the map
test("a shape is drawn with its width, opacity and fill");
test("another floor fades pin and shape, back on their floor they don't"); // also a floor the map lacks: main
test("clicking a faded pin shows its floor");
test("clicking the shape opens the pin's popup; Edit reports the pin's id");
test("a name with < and & is shown as typed"); // popup and title
test("the pin being edited isn't drawn, and its row stays");
test("a change draws only the changed pin again"); // markers of the others are the same objects
test("goTo moves there, opens the popup, and keeps a closer zoom");
test("stop leaves no layer, row, observer or listener");
// pin-photos.test.ts
test("an own pin gets its photos, also when added to a layer that is already there");
```

- [x] **Step 2:** See them fail.
- [x] **Step 3:** Implement.
- [x] **Step 4:** Run the changed test files, expected PASS.
- [x] **Step 5: Commit** `feat(desktop): own pins on the map and in its layers`.

### Task 5: Editing on the map

**Files:** create `pin-editor.ts`, `pin-editor.css`, `pin-editor.test.ts`.

**Interfaces, consumes:** Tasks 1 and 3. **Produces:**

```ts
export type PinEditor = { update: (draft: Draft) => void; stop: () => void };
export function showDraft(map: L.Map, draft: Draft, options: { onChange: (draft: Draft) => void; onCancel: () => void }): PinEditor;
export function askForSpot(map: L.Map, options: { onSpot: (spot: Spot) => void; onGiveUp: () => void }): () => void; // returns: stop asking
```

**Handles.** Everything is in one pane at z-index 665. The pin is drawn like a saved one, above its handles, and can be dragged. White squares on points (12 px), smaller half-transparent dots on the middles (a line's first middle is between pin and first point; an area also has one between last and first), one square on a circle's edge, east of the pin. Dragging shows the change at once and reports it once, at the end. Dragging a dot puts a new point there; right-click on a square removes it; dragging the shape moves all. A press on shape or handle must not move the map.

**Drawing.** The container gets the class `desktop-placing` (crosshair; other pins don't take clicks), double-click zoom is off, each click adds a point, a thin line follows the pointer. A click less than 6 px from the last point adds none. Double click and Enter finish, Backspace takes a point back, Esc gives the drawing up; without a drawing Esc is `onCancel`.

**Keys** are heard on `document`; Enter and Backspace are ignored when typed in an `input`, `select`, `textarea` or `button`, every key when its target is in a `[role="dialog"]` or was already handled (`defaultPrevented`).

**`askForSpot`:** the same class; the next click is the spot; Esc gives up. Both put everything back on stop, double-click zoom only if it was on.

- [x] **Step 1: Failing tests** (mouse events on the map's elements, as `focus-pins.test.ts` does)

```ts
test("clicks add points and report each");
test("a double click ends the line without a point twice");
test("a double click with too few points goes on drawing"); // area with two
test("Backspace, Enter and Esc work on the drawing");
test("keys typed in a field don't reach the drawing"); // Backspace and Enter in an input; Esc does
test("keys in a dialog are left alone");
test("dragging a point shows it at once and reports it once");
test("dragging a dot adds a point there; right-clicking a square removes it");
test("dragging the shape moves the pin too, and the map stays");
test("dragging a circle's handle changes its radius");
test("a drag in progress isn't disturbed by an update"); // update() with another color meanwhile
test("the last square of an area can't be removed below three");
test("asking for a spot gives the first click, Esc gives up, and both put the map back");
test("stop in the middle of a drag leaves no listener and the map movable");
```

- [x] **Step 2:** See them fail.
- [x] **Step 3:** Implement.
- [x] **Step 4:** Run `pin-editor.test.ts`, expected PASS.
- [x] **Step 5: Commit** `feat(desktop): drawing and dragging own pins`.

### Task 6: The form, the list and the message

**Files:** create `PinForm.tsx`, `MyPins.tsx`, `pin-form.css`, `PinMessages.tsx` with tests; modify `../shell/DesktopApp.tsx` (`<PinMessages />` beside `<PhotoMessages />`).

**Interfaces, consumes:** Tasks 1, 2 and 3. **Produces:**

```tsx
<PinForm draft floors={string[]} newRadius={() => number} onChange={(draft) => void} onSave onCancel onDelete />
<MyPins pins={OwnPin[]} asking={boolean} canMake={boolean} onNew onGiveUp onGoTo={(id) => void} onEdit={(id) => void} />
<PinMessages />
```

**`PinForm`**, top to bottom as in the mockup:

- Title "New pin" or "Edit pin".
- Name: focused when it opens, at most 80 characters, Enter saves.
- Icon with "Change…", which opens the icons under their titles in the panel.
- Group: "Customized" first, then `PIN_GROUPS`. Floor: only with floors, "Ground" first.
- Color: `#ff5a4d` Red, `#ff9d3b` Orange, `#e5e200` Yellow, `#57d26a` Green, `#4dd2ff` Light blue, `#6f8fff` Blue, `#c98bff` Purple, `#ffffff` White and an `<input type="color">` "Other color".
- Shape None · Line · Area · Circle. With a shape or drawing: Line width, Opacity, "Fill the area" / "Fill the circle" (not for lines), for a circle "Radius: 42 m", for line and area "Draw again".
- Save, Cancel, and Delete for a saved pin. Save is off while `canSave` is false.

Hints: line "Click the map for each point. Double-click to finish.", area "Click the map for each corner. Double-click to finish." (both also "Backspace takes the last one back."); after drawing "Drag a square to move a point, or a dot to add one. Right-click a square to remove it."; circle "Drag the square to change the size."

**`MyPins`:** "+ New pin" or, while asking, "Click the map where the pin goes." and "Cancel"; then the pins A→Z (then by id), each with icon, name (goes there) and ✎ "Edit <name>". Without pins: "No pins of your own on this map." `canMake` false (no map yet) turns "+ New pin" off.

- [x] **Step 1: Failing tests**

```ts
test("each field changes its part of the draft");
test("shape fields show only with a shape, and fill not for a line");
test("the floor is asked only on a map with floors");
test("another icon can be chosen, and the chosen one is marked"); // aria-pressed
test("Save is off while the drawing has too few points");
test("Enter in the name saves, unless it can't be saved yet");
test("Delete is there only for a saved pin");
test("the list is A→Z, and its buttons report the pin");
test("while asking for a place the list says so and can give up");
test("Pin deleted offers Undo for 6 seconds, another one starts the time again");
```

- [x] **Step 2:** See them fail.
- [x] **Step 3:** Implement with the panel's own classes (`desktop-panel-note`, `desktop-panel-all`, `desktop-panel-icon`).
- [x] **Step 4:** Run the new test files, expected PASS.
- [x] **Step 5: Commit** `feat(desktop): form and list of own pins`.

### Task 7: Joining it in the Map tab

**Files:** create `use-own-pins.ts`; modify `../map/{MapTab,MapPanel}.tsx`, `../map/map-panel.css`; tests in `MapTab.test.tsx` and `MapPanel.test.tsx`.

**Interfaces, consumes:** everything above. **Produces:**

```ts
export type OwnPinsControl = {
    pins: OwnPin[]; draft: Draft | null; floors: string[]; asking: boolean; ready: boolean;
    ask: () => void; giveUp: () => void; goTo: (id: string) => void; edit: (id: string) => void;
    change: (draft: Draft) => void; save: () => void; cancel: () => void; remove: () => void; newRadius: () => number;
};
export function useOwnPins(drawn: { map: L.Map; mapKey: string } | null, mapKey: string): OwnPinsControl;
```

- Pins and drafts go by `baseMapKey(mapKey)`.
- A right click on the map makes a new draft there unless there is one, a spot is being asked for (then it is the spot), or the map is in full screen. A new pin has the shown floor, and a UUID as id.
- `newRadius`: what is 60 px at the map's zoom now, at least 1 m.
- Editing shows the pin's floor; saving calls `showRow`.
- `MapPanel` takes the control as `ownPins`: with a draft it shows only `PinForm`, open whatever `panelOpen` says and without the « button; otherwise the section "My pins" between quests and layers (key `pins`, count = number of pins).
- The map is told its new size when the panel opens for the form and closes again.
- `MapTab.test.tsx`'s fake page gets the real layer control.

- [x] **Step 1: Failing tests**

```ts
test("a pin is made with a click, named and saved, and shows in list and map");
test("a right click makes a pin there, and none while one is being edited");
test("Cancel leaves the saved pin as it was");
test("an unsaved pin waits on its map"); // start on customs, go to woods and back; a second draft on woods
test("a redraw keeps the pin being edited"); // page.draw() in the middle
test("variants of a map share their pins"); // factory and night-factory
test("the panel opens for the form and hides again"); // panelOpen stays false in the store
test("going to another map gives up asking for a place");
test("deleting from the form offers Undo, which brings the pin back on the map");
test("replacing the progress in the middle of an edit closes the form");
test("leaving the tab in the middle of a drawing frees the map without an error");
```

- [x] **Step 2:** See them fail.
- [x] **Step 3:** Implement.
- [x] **Step 4:** Run both files, then every check, expected PASS with no failure.
- [x] **Step 5: Commit** `feat(desktop): own pins in the Map tab`.

### Task 8: In the running app, and finishing (controller)

- [x] **Step 1:** Build the probe app and make each kind of pin with the real mouse: line, area, circle, every field, floors, photos on a pin, Undo, row off and on, export and import, restart.
- [x] **Step 2:** Check: a raid starting in the middle of an edit, 800×600, Icebreaker, Factory and Night Factory, full screen, 300 pins with shapes (drag and zoom as smooth as without), a progress file of version 5.
- [x] **Step 3:** Every check passes; whole-stage review; one fix wave; scoped re-review.
- [x] **Step 4:** Mark the stage built in the spec and the steps here. Commit, push. Ask the player about the installer.

**Not tried in the running app:** export and import through the file dialog, and a live raid in the middle of an edit (changing the map by hand was tried instead). Both are covered by automatic tests only.
