# Desktop Round 2, Stage 2: Everyday Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A panel beside the map lists the map's active quests, each with its own eye; pins can be ticked from the map; quests and pins lead to each other.

**Architecture:** The fork's map page stays the one drawing the map. It gets one optional prop, `companion`, through which it tells the app when a map is drawn and lets the app add to a quest pin's popup. A new `MapTab` puts the panel beside it, takes the layer control's element into the panel, and draws the pins being looked at as a layer of its own, so hidden, ticked and switched-off pins can still be shown. Who is listed, what the eye does and where an objective has pins are pure functions.

**Tech Stack:** React 19, Redux Toolkit, MUI 9, Leaflet 1.9, rstest (jsdom, testing-library). No new dependency and no Rust change.

**Spec:** `docs/superpowers/specs/2026-12-12-desktop-round-2-design.md` ("Stage 2: everyday map").

## Global Constraints

- Everything the player sees is in English. All code, comments and commit messages are in English.
- The only existing file outside `src/desktop/` that changes is `src/pages/map/index.jsx` (Task 4), in a commit of its own, as few lines as possible. Without the `companion` prop the page behaves exactly as today.
- The progress file stays at version 4. A file without the new fields loads with the panel open.
- The tracked flag never reveals or hides a pin.
- The panel is 300 px wide and starts open. "Marked as done" stays for 6 seconds.
- Nothing is ever written in the game's folders.
- Commit messages carry no AI attribution. Stage explicit paths, never `git add -A`.
- Tests: `pnpm exec rstest run src/desktop`. Types: `pnpm exec tsc --noEmit` (no error in `src/desktop`). Lint: `pnpm exec eslint src/desktop`.

## Facts checked (2026-12-12)

- In the store an objective has `maps: { id }[]` (empty: tied to no map), `zones?: { id, map: { id }, position: {x,y,z}, outline?: {x,y,z}[], top?, bottom? }[]` and `possibleLocations?: { map: { id }, positions: {x,y,z}[] }[]` with `questItem: { id, name, baseImageLink }`. These are the only pins. An item's positions have no `top` or `bottom`.
- A game position goes on the Leaflet map as `[position.z, position.x]`.
- The page draws a pin only when its map id equals the shown map's id. Night Factory and Factory have ids of their own; 12 objectives have pins on Factory or The Lab but not on the dark variant.
- Drawn maps: in `src/data/maps.json`, entries of `[].maps[]` with `projection: "interactive"`, by `key` and `altMaps[]`. These are the keys `/map/:currentMap` takes, and they equal the API's `normalizedName`.
- `mapIndex(maps)` (`quests/quest-maps.ts`) goes from a map id to its base map's `{ key, name }`.
- The page's first effect creates the Leaflet map once; a second one draws a map when `currentMap` changes and ends with `fitBounds`. `map.layerControl` is the layer control (`getContainer()` is Leaflet's). Its levels (floors) are in place when that effect ends.
- A change to the shown pins redraws every quest marker of the page, which closes an open popup.
- A marker's `popupclose` also fires when another marker's popup opens.
- The map page reads `savedMapSettings` from localStorage when it mounts; `seedMapSettings(localStorage)` runs before that, at app start.
- There are no Leaflet types in the project. TypeScript files that import it need the small declaration file of Task 3.
- `rstest` runs in jsdom, where every element measures 0×0. Leaflet works there once the map has a view (`setView`).

## Running tasks in parallel (the player asked for parallel agents)

Agents never commit: the controller commits each task's files by explicit path, and runs the full suite, `tsc` and `eslint` after each wave.

- **Wave 1 (parallel):** Tasks 1, 2 and 3+4 (one agent).
- **Wave 2 (parallel):** Tasks 5 and 6.
- **Wave 3:** Task 7.
- **Then:** Task 8, in the running app.

## Review Focus

1. **Ticking a pin of a quest whose pins are set to "Show":** the pin goes away and Undo brings it back with the same choice. *(Task 1 test `a ticked objective leaves even when its quest is shown by hand`; Task 7 test `ticking a pin shown by hand removes it, and Undo restores the choice`)*
2. **Hide all, then Show all, on a list with finished and pinless quests:** nothing is written for those, and the player's own per-objective "Hide" is kept. *(Task 2 tests `the eye leaves quests without visible pins alone` and `showing again keeps an objective hidden by hand`)*
3. **Going to a pin that is hidden, ticked, or on a layer that is off:** it shows and its popup opens. *(Task 3 test `shows a pin that the page doesn't draw`)*
4. **Switching maps, or a raid starting, while looking at pins:** the old pins are gone from the new map. *(Task 7 test `going to another map drops the pins being looked at`)*
5. **Hiding the panel and showing it again, or closing "Layers":** the layer control comes back with its state and still works. *(Task 5 test `the layer control survives closing and reopening`)*

---

## File Structure

| File | Responsibility |
|---|---|
| `src/desktop/tracker/pins.ts`, `trackerSlice.ts` | A ticked objective leaves a quest shown by hand; several pin choices in one action |
| `src/desktop/views/types.ts`, `sanitize.ts`, `viewsSlice.ts` | `MapView`: panel open, closed sections |
| `src/desktop/shell/map-defaults.ts` | Layer control never collapses; no leftovers from the Task Filter |
| `src/desktop/quests/quest-pins.ts` | Where an objective has pins, and the maps to go to |
| `src/desktop/map/map-quests.ts` | The panel's list and what the eye changes |
| `src/desktop/map/leaflet.d.ts` | The bits of Leaflet the app uses |
| `src/desktop/map/pin-popup.ts` | The app's part of a quest pin's popup |
| `src/desktop/map/focus-pins.ts`, `focus-pins.css` | The pins being looked at |
| `src/pages/map/index.jsx` | The `companion` prop |
| `src/desktop/map/MapPanel.tsx`, `PanelQuest.tsx`, `LayersHost.tsx`, `map-panel.css` | The panel |
| `src/desktop/quests/QuestRow.tsx`, `QuestsPage.tsx`, `quests.css` | 📍 buttons, "From the map" |
| `src/desktop/map/MapTab.tsx` | Puts the panel, the map page, the focus and Undo together |
| `src/desktop/shell/DesktopApp.tsx` | Routes between the two tabs |

---

### Task 1: Saved data (wave 1)

**Files:**
- Modify: `src/desktop/tracker/pins.ts`, `src/desktop/tracker/trackerSlice.ts`, `src/desktop/views/types.ts`, `src/desktop/views/sanitize.ts`, `src/desktop/views/viewsSlice.ts`, `src/desktop/shell/map-defaults.ts`
- Test: the matching `*.test.ts` files, `src/desktop/persistence.test.ts`, and the fixtures of `src/desktop/shell/DesktopApp.test.tsx`

**Interfaces:**
- Produces:
  - `pinOverridesSet(changes: { id: string; value: PinOverride | null }[])`, an action of the tracker slice; `null` removes the choice.
  - `type MapView = { panelOpen: boolean; collapsed: string[] }`; `Views.map: MapView`; default `{ panelOpen: true, collapsed: [] }`.
  - `mapViewChanged(change: Partial<MapView>)`, an action of the views slice.

- [ ] **Step 1: Write the failing tests**
  - `pins.test.ts`, `a ticked objective leaves even when its quest is shown by hand`: quest C turned in, `ticked: ["c1"]`, `pinOverrides: { C: "shown" }` → `["c2"]`. The existing test `objective override shows a ticked objective` stays as it is.
  - `trackerSlice.test.ts`, `sets and removes several pin choices at once`: from `{ a: "shown", b: "hidden" }`, the action `[{ id: "a", value: null }, { id: "c", value: "hidden" }]` → `{ b: "hidden", c: "hidden" }`.
  - `viewsSlice.test.ts`: `mapViewChanged({ panelOpen: false })` leaves `collapsed`, `quests` and `fir` alone; `sanitizeViews({})`, `sanitizeViews({ map: 3 })` and `sanitizeViews({ map: { panelOpen: "no", collapsed: "x" } })` give the default map view; `sanitizeViews({ map: { panelOpen: false, collapsed: ["layers", 1] } }).map` is `{ panelOpen: false, collapsed: ["layers"] }`.
  - `persistence.test.ts`, `a version 4 file from before the map panel keeps everything`: a version 4 file whose `views` has no `map` loads with its quest and FIR views kept and the default map view; a file with `panelOpen: false` survives `serializePersisted` then `parsePersisted`.
  - `map-defaults.test.ts`, `the app's own map settings are set at every start`: with `savedMapSettings` `{ showOnlyActiveTasks: false, expandMapLegend: false, hiddenTasks: ["q1"], hiddenLayers: ["lock"] }` and the app already seeded → `{ showOnlyActiveTasks: false, expandMapLegend: true, hiddenTasks: [], hiddenLayers: ["lock"] }`. Update the existing tests that expect `hiddenTasks: ["q1"]` or an unchanged string.
- [ ] **Step 2: Run them, see them fail for the missing behaviour**
- [ ] **Step 3: Implement.** In `pins.ts` the order is: the objective's own choice; a ticked objective is not shown; the quest's choice; the automatic rule. (So a quest set to "Show" shows its unticked objectives.) `seedMapSettings` writes `expandMapLegend: true` and `hiddenTasks: []` on every call, `showOnlyActiveTasks: true` only on the first, and keeps every other field. Update the comments that describe the old behaviour.
- [ ] **Step 4: Run `pnpm exec rstest run src/desktop`, `tsc` and `eslint`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): save the map panel's view and set several pin choices at once`

---

### Task 2: Where the pins are, and the panel's list (wave 1)

**Files:**
- Create: `src/desktop/quests/quest-pins.ts`, `src/desktop/map/map-quests.ts`
- Test: `src/desktop/quests/quest-pins.test.ts`, `src/desktop/map/map-quests.test.ts`

**Interfaces:**
- Consumes: `MapRef`, `MapIndex`, `mapIndex`, `questMaps` from `quests/quest-maps`; `QuestStatus`, `PinOverride`, `TrackerData` from `../tracker/types`.
- Produces, in `quest-pins.ts`:

```ts
export type Position = { x: number; y: number; z: number };
export type PinObjective = {
    id: string;
    questItem?: { id: string; name: string; baseImageLink?: string } | null;
    zones?: { id: string; map: { id: string }; position: Position; outline?: Position[]; top?: number; bottom?: number }[];
    possibleLocations?: { map: { id: string }; positions: Position[] }[];
};
export type Pin = { kind: "item" | "zone"; mapId: string; position: Position; outline?: Position[]; top?: number; bottom?: number };
export function objectivePins(objective: PinObjective, mapId?: string): Pin[]; // items first, then zones; all maps without mapId

export type PinMaps = Map<string, { base: MapRef; key: string }>; // by map id; only maps the app can draw
export function pinMaps(maps: { id: string; name: string; normalizedName: string }[]): PinMaps;
export type PinTarget = { key: string; name: string; mapKeys: string[] }; // key and name of the base map
export function pinTargets(objective: PinObjective, maps: PinMaps): PinTarget[]; // A→Z; mapKeys: base map first, then A→Z
export function targetMapKey(mapKeys: string[], lastMap: string): string; // lastMap when it is one of them, else the first
```

- Produces, in `map-quests.ts`:

```ts
export type PanelObjective = { id: string; description: string; optional: boolean; hasPin: boolean };
export type MapQuest = {
    id: string;
    name: string;
    active: boolean; // false: listed only because the player shows its pins by hand
    tracked: boolean;
    pins: "shown" | "hidden" | "done" | "none"; // on this very map
    objectives: PanelObjective[]; // of this map (any variant) or of no map, in the quest's order
    elsewhere: number; // the others
};
export type PanelSourceQuest = {
    id: string;
    name: string;
    map?: { id: string } | null;
    objectives: (PinObjective & { description: string; optional: boolean; maps?: { id: string }[] })[];
};
export function mapQuestList(
    quests: PanelSourceQuest[],
    input: {
        mapId: string;
        maps: MapIndex;
        statuses: Map<string, QuestStatus>;
        data: TrackerData;
        shownObjectiveIds: string[];
    },
): MapQuest[];
export type PinChange = { id: string; value: PinOverride | null };
export function eyeChanges(
    quests: PanelSourceQuest[],
    listed: MapQuest[],
    show: boolean,
    data: Pick<TrackerData, "pinOverrides" | "ticked">,
): PinChange[];
```

Rules:
- Listed: accepted or ready to turn in with the shown map's base among its `questMaps` keys, or not active but with a pin shown on this map. Tracked first, then A→Z.
- `pins`: `none` without a pin on `mapId`; `shown` when one of those pins' objectives is in `shownObjectiveIds`; otherwise `done` when they are all ticked, else `hidden`.
- `eyeChanges` writes only for listed quests whose `pins` is the opposite of `show` (`hidden` when showing, `shown` when hiding), and only changes that differ from `data.pinOverrides`:
  - hide: the quest's choice becomes `hidden` when it is active and is removed when it isn't; every own `shown` choice of its objectives is removed.
  - show: the quest's choice is removed. The player's own per-objective choices stay, unless every unticked objective with a pin has its own `hidden` choice: then those are removed too, or nothing would appear.

- [ ] **Step 1: Write the failing tests**
  - `quest-pins.test.ts`: an objective with zones on Ground Zero and Ground Zero 21+ gives one target `{ key: "ground-zero", name: "Ground Zero", mapKeys: ["ground-zero", "ground-zero-21"] }`; zones on Woods and Customs give two, A→Z; only on Night Factory gives `mapKeys: ["night-factory"]`; a map id unknown to the API list, or a map not drawn (`ground-zero-tutorial`), gives none; an objective with neither field gives `[]`; an item with two positions on one map gives two pins; `targetMapKey(["ground-zero", "ground-zero-21"], "ground-zero-21")` is the variant, and with `"woods"` the base.
  - `map-quests.test.ts`: `lists the active quests of the map, tracked first`; `variants list the base map's quests`; `an active quest of no map isn't listed`; `a quest shown by hand is listed while it has a pin here`; one test per value of `pins`; `objectives of other maps are only counted`; `the eye leaves quests without visible pins alone` (`none` and `done` quests produce no change, both ways); `hiding a quest shown by hand removes the choice`; `hiding an active quest also drops its objectives' own show`; `showing again keeps an objective hidden by hand`; `showing a quest whose pins are all hidden one by one clears them`.
  - Build the fixtures in the store's real shape (see "Facts checked").
- [ ] **Step 2: Run them, see them fail**
- [ ] **Step 3: Implement both files**
- [ ] **Step 4: Run the suite, `tsc` and `eslint`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): list a map's quests and find an objective's pins`

---

### Task 3: The pins being looked at, and the popup (wave 1)

**Files:**
- Create: `src/desktop/map/leaflet.d.ts`, `src/desktop/map/pin-popup.ts`, `src/desktop/map/focus-pins.ts`, `src/desktop/map/focus-pins.css`
- Test: `src/desktop/map/pin-popup.test.ts`, `src/desktop/map/focus-pins.test.ts`

**Interfaces:**
- Consumes: `Pin` from `../quests/quest-pins`: `{ kind: "item" | "zone"; mapId: string; position: {x,y,z}; outline?: {x,y,z}[]; top?: number; bottom?: number }`. Another agent writes that file in the same wave; use it as a type-only import.
- Produces, in `pin-popup.ts`:

```ts
export type PopupQuest = { id: string; name: string };
export type PopupObjective = {
    id: string;
    description: string;
    questItem?: { name: string; baseImageLink?: string } | null;
};
export type PopupActions = {
    isTicked: (objectiveId: string) => boolean;
    onTick: (quest: PopupQuest, objectiveId: string, ticked: boolean) => void;
    onOpenQuest: (questId: string) => void;
};
// Makes the quest's link open the Quests tab and adds the "Done" checkbox.
export function addPopupControls(
    content: HTMLElement,
    link: HTMLAnchorElement,
    quest: PopupQuest,
    objective: PopupObjective,
    actions: PopupActions,
): void;
// A whole popup, for the app's own pins: the quest's link, the item's image and name or the
// objective's text, and the controls.
export function questPopup(
    quest: PopupQuest,
    objective: PopupObjective,
    kind: "item" | "zone",
    actions: PopupActions,
): HTMLElement;
// Sets every "Done" box under `root` from `isTicked`.
export function syncDoneBoxes(root: ParentNode, isTicked: (objectiveId: string) => boolean): void;
```

- Produces, in `focus-pins.ts`:

```ts
// Draws the pins on top of the map and moves the map to them. Returns a function that removes them.
export function showFocusPins(
    map: L.Map,
    pins: Pin[],
    options: {
        title: string;
        popup: (pin: Pin) => HTMLElement;
        onLevel?: (marker: L.Marker) => void; // shows the floor of a single pin
        onGone: () => void; // the player clicked the map or closed the popup
    },
): () => void;
```

Behaviour:
- The layer is its own, in a pane `focus-pins` at z-index 660 (above the player's arrow at 652, below popups at 700). Each marker is an `L.divIcon` of 34 px holding the page's own image (`${process.env.PUBLIC_URL}/maps/interactive/quest_item.png` or `quest_objective.png`) inside a ring that pulses with a CSS animation; no animation with `prefers-reduced-motion`. A zone's outline is drawn too (color `#e5e200`, weight 1), not interactive.
- Markers get `options.position`, `top` and `bottom` like the page's own, and `onLevel` is called for a single pin once it is on the map.
- One pin: `setView` on it, without animation, at `max(current zoom, the zoom halfway between min and max)`, and its popup opens. Several: `fitBounds` with 40 px of padding, without animation, and no popup opens by itself.
- `map.on("click")` and the popup closing call `onGone` once. A popup that closes because another of these pins' popups opens doesn't count: check on the next tick that none of them is open.
- The returned function removes the layer and every listener, can be called twice, and doesn't call `onGone`.
- "Done" is a `<label>` with a checkbox carrying `data-objective-id`. Clicking the quest's link prevents the default and calls `onOpenQuest`; `target` is removed and `href` is `#`.

- [ ] **Step 1: Write the failing tests**, with a real `L.map` on a `div` in jsdom (`crs: L.CRS.Simple`, `setView([0, 0], 2)`, min 1, max 5)
  - popup: `the quest's name opens its quest`; `Done starts as ticked as the objective is and reports a change`; `syncDoneBoxes follows the ticks`; `an item's popup shows its name and image`.
  - focus: `shows a pin that the page doesn't draw` (one pin: marker on the map, popup open, center at `[z, x]`); `several pins are all in view and none opens`; `clicking the map reports once`; `opening another of the pins keeps them`; `closing the popup reports`; `removing leaves no layer and no listener and reports nothing`.
- [ ] **Step 2: Run them, see them fail**
- [ ] **Step 3: Implement.** `leaflet.d.ts` declares only what the app uses.
- [ ] **Step 4: Run the suite, `tsc` and `eslint`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): draw the pins being looked at with their own popup`

---

### Task 4: The map page's hook (wave 1, same agent as Task 3)

**Files:**
- Modify: `src/pages/map/index.jsx`

**Interfaces:**
- Produces: `function Map({ companion })`, where the optional `companion` is

```ts
type MapCompanion = {
    onMapDrawn: (map: L.Map, mapKey: string, showLevelOf: (marker: L.Marker) => void) => void;
    decoratePopup: (content: HTMLElement, link: HTMLAnchorElement, quest: object, objective: object) => void;
};
```

- [ ] **Step 1: Call `companion?.onMapDrawn(map, currentMap, activateMarkerLayer)`** as the last line of the effect that loads the base layers, after `fitBounds`.
- [ ] **Step 2: Call `companion?.decoratePopup(popupContent, link, quest, obj)`** for both kinds of quest marker, after the popup's content is complete; keep the link in a variable where the zone marker builds it inline.
- [ ] **Step 3: Add `companion` to those effects' dependencies.** The app passes the same object for the page's whole life; say so in the one comment that documents the prop.
- [ ] **Step 4: Check.** `pnpm exec eslint src/pages/map/index.jsx` is as clean as before, `pnpm exec rstest run` passes, and `git diff --stat` shows about a dozen changed lines. Without the prop nothing changes.
- [ ] **Step 5 (controller): Commit alone** `feat(map): let the desktop app follow the map and add to quest popups`

---

### Task 5: The panel (wave 2)

**Files:**
- Create: `src/desktop/map/MapPanel.tsx`, `src/desktop/map/PanelQuest.tsx`, `src/desktop/map/LayersHost.tsx`, `src/desktop/map/map-panel.css`
- Test: `src/desktop/map/MapPanel.test.tsx`

**Interfaces:**
- Consumes: `mapQuestList`, `eyeChanges`, `MapQuest` from `./map-quests`; `pinOverridesSet`, `objectiveTicked`, `questTracked` from `../tracker/trackerSlice`; `mapViewChanged` from `../views/viewsSlice` and `state.views.data.map` (`{ panelOpen, collapsed }`); `selectTrackerView` from `../tracker/selectors`; `Section` from `../shell/Section`; the default exports of `features/quests/index.js` and `features/maps/index.js`.
- Produces:

```tsx
export default function MapPanel(props: {
    mapKey: string; // the shown map, a variant included
    layers: HTMLElement | null; // the layer control's element
    onShowPins: (objectiveId: string) => void;
}): JSX.Element;
```

- `LayersHost({ element }: { element: HTMLElement })` appends the element to its own `div` in a layout effect and takes it out on cleanup.

Behaviour:
- Open: an `aside` with `aria-label="Map panel"`, 300 px wide, full height of the map, scrolling on its own. A « button, `aria-label="Hide panel"`, then a `Section` titled `Quests on ${base map name}` with the count, closed state key `quests`, and a `Section` titled `Layers`, key `layers`, count `""`. Closed: a narrow strip with » and `aria-label="Show panel"`.
- "Show all" and "Hide all" sit above the list, inside the section, each disabled when it would change nothing. Each click is one `pinOverridesSet`.
- A row: eye, star, name, state word, arrow. The eye is a button with `aria-pressed` and `aria-label` `Show pins of <name>`; for `none` and `done` there is a text "no pins" or "done" in its place and no button. The star is the Quests tab's (`aria-label` `Track <name>`). The rest of the row is one button with `aria-expanded` that opens the objectives.
- An open row lists its objectives: checkbox (as in the Quests tab, `aria-label` the description), text with ` (optional)`, and a 📍 button, `aria-label` `Go to pin: <description>`, when `hasPin`. Then `N more on other maps` when `elsewhere > 0`.
- Empty list: "No active quests on this map." While the quests load: "Loading quests…"; when they failed: "Could not load quests." (`dataState` from `../fir/data-state`, as in `QuestsPage`). The layers stay usable in all three.
- The open rows survive a tick, a star or a reorder; they are keyed by quest id.
- Dark, like the rest of the app (`--color-gunmetal-dark`, `#333` borders, quest yellow `#e5e200`). Long names wrap; nothing scrolls sideways. The layer control inside the panel loses its own frame, fixed height and scrollbar (the control writes an inline height, so the rule needs `!important`), and keeps its checkboxes' look; rules that came from `.leaflet-container` (font, line height, link color) are set again on the host.
- Also in this stylesheet, for the app only: hide the search box's Task Filter (title, its input and reset button, the list: see `src/modules/leaflet-control-map-search.js`) and the ⚙ option `#expandMapLegend`.

- [ ] **Step 1: Write the failing tests** on a real store with the data hooks mocked in the store's real shape: `lists the map's quests, tracked first, with their eyes`; `the eye hides and shows one quest`; `Hide all and Show all are one change each`; `opening a quest shows its objectives, its pins and how many are elsewhere`; `ticking in the panel ticks the objective`; `📍 asks for that objective`; `hiding the panel is remembered` (`views.data.map.panelOpen` is false and the strip shows); `the layer control survives closing and reopening` (same element, and a listener on it still fires); `the layers stay when the quests fail to load`.
- [ ] **Step 2: Run them, see them fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the suite, `tsc`, `eslint` and `pnpm exec stylelint "src/desktop/**/*.css"`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): add the panel beside the map`

---

### Task 6: The Quests tab (wave 2)

**Files:**
- Modify: `src/desktop/quests/QuestRow.tsx`, `src/desktop/quests/QuestsPage.tsx`, `src/desktop/quests/quests.css`
- Test: `src/desktop/quests/QuestsPage.test.tsx`, `src/desktop/quests/QuestsPage.real-data.test.tsx`

**Interfaces:**
- Consumes, from `./quest-pins`: `pinMaps(maps): PinMaps`, `pinTargets(objective, pinMaps): { key, name, mapKeys }[]`, types `PinMaps`, `PinObjective`.
- Produces: `QuestsPage({ fromMap, onShowPins }: { fromMap?: string; onShowPins?: (mapKeys: string[], objectiveId: string) => void })`. `fromMap` is the id of the quest whose name was clicked on the map.

Behaviour:
- Each objective shows one button per target, before its "Pins" choice: text `📍 Customs`, `aria-label` `Show on Customs: <description>`. Clicking calls `onShowPins(target.mapKeys, objective.id)`. Without `onShowPins` there are no buttons.
- With `fromMap` set to a known quest, a section "From the map" comes first (key `from-map`, always open through `locked`), whatever the filters, search and faction are. It holds that one quest with its row already open and mounted at once. Its other places in the list stay. An unknown id shows nothing extra.
- `QuestRow` gets `startOpen?: boolean`, `pinMaps: PinMaps` and `onShowPins`; `sameProps` compares them. The rows still don't re-render when another quest changes.

- [ ] **Step 1: Write the failing tests**: `an objective leads to each map it has pins on` (two maps, one with a variant: the callback gets both variant keys); `an objective without pins has no button`; `the quest from the map comes first, open, whatever the filters`; `closing sections never saves the one from the map`; in the real-data file, give the fixture a zone and check the button with the real hooks.
- [ ] **Step 2: Run them, see them fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the suite, `tsc`, `eslint`, `stylelint`; all clean. The existing test that only the changed row re-renders still passes.**
- [ ] **Step 5 (controller): Commit** `feat(desktop): go from a quest to its pins and back`

---

### Task 7: Put it together (wave 3)

**Files:**
- Create: `src/desktop/map/MapTab.tsx`
- Modify: `src/desktop/shell/DesktopApp.tsx`, `src/desktop/map/map-panel.css`
- Test: `src/desktop/map/MapTab.test.tsx`, `src/desktop/shell/DesktopApp.test.tsx`

**Interfaces:**
- Consumes: the Interfaces of Tasks 1 to 6.
- Produces:

```tsx
export type PinFocus = { objectiveId: string; token: string }; // a new token asks again, even for the same objective
export default function MapTab(props: {
    mapKey: string;
    focus: PinFocus | null;
    onShowPins: (mapKeys: string[], objectiveId: string) => void;
    onOpenQuest: (questId: string) => void;
}): JSX.Element;
```

Behaviour:
- `MapTab` lays out `MapPanel` and the lazily loaded map page side by side; the map takes the rest. It passes the page one `companion` object that never changes; `onMapDrawn` keeps `{ map, mapKey, showLevelOf }` in state, and the popup's actions read the store when they run.
- When the panel opens or closes the map is told its new size (`invalidateSize({ animate: false })`).
- Focus: once the map of `mapKey` is drawn and the quests are loaded, `showFocusPins` with the objective's pins on that map. One token is shown once: a later redraw or data refresh doesn't bring it back after the player left it. It goes on `onGone`, on a new token, on another map and on unmount. An objective without pins there: nothing happens.
- "Done" from a popup, page's or app's: dispatches `objectiveTicked`; when the objective has its own `shown` choice, that choice is removed in the same click. The pins being looked at go. "Marked as done" with an "Undo" button shows at the bottom of the map for 6 seconds; a second tick replaces it. Undo unticks and restores the removed choice. Unticking from a popup shows no message.
- Open popups follow the ticks: `syncDoneBoxes` on the map's `popupopen` and when the ticks change.
- `DesktopApp`: the map route renders `MapTab`, the quest route `QuestsPage`. `onShowPins` navigates to `/map/${targetMapKey(mapKeys, last map)}` with router state `{ focusObjective }`; `onOpenQuest` navigates to `/quests` with state `{ fromMap }`. The token is `location.key`. Anything else in the router state is ignored. Both callbacks keep their identity between renders.

- [ ] **Step 1: Write the failing tests.** `MapTab.test.tsx` mocks only the map page, with a component that creates a real `L.map`, calls `companion.onMapDrawn` when its map changes and exposes `companion.decoratePopup`. Tests: `goes to the objective's pin once the map is drawn`; `asks again with a new token, and not after a redraw`; `going to another map drops the pins being looked at`; `ticking a pin marks it done and Undo takes it back`; `ticking a pin shown by hand removes it, and Undo restores the choice`; `opening the panel tells the map its size`; `the layer control ends up in the panel`. `DesktopApp.test.tsx` (with the two pages mocked as components with buttons that call their props): `a quest's pin opens its map, keeping the variant last shown`; `a pin's quest opens the Quests tab on it`; `the Quests tab button opens it without that quest`.
- [ ] **Step 2: Run them, see them fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the whole suite, `tsc`, `eslint`, `stylelint`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): tie the map and the quests together`

---

### Task 8: In the running app (controller)

- [ ] Copy the player's `progress.json` to the scratchpad before the app runs.
- [ ] Browser pane (simulated files): each behaviour of the spec on Customs and on Factory/Night Factory; a window 900 px wide; the panel with the longest names; the ⚙ menu and the search box without their removed parts; full screen.
- [ ] Website: `pnpm exec rsbuild build`, and the map page of the normal dev build with the layer control, the Task Filter and the popups as before.
- [ ] Real app (`pnpm desktop:dev`): panel, eye, tick and Undo, both jumps; restart keeps the panel's state. Undo every change made to the player's data and compare with the copy.
- [ ] Update the spec with what was settled; push.
