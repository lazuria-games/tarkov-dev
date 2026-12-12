# Desktop Round 2, Stage 1: Organize Quests and FIR Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player arranges quests by map, trader or their own groups, stars the quests they track, and sees FIR items by category.

**Architecture:** One small pure module (`labels/`) holds named labels and what they are attached to; the tracker slice uses it for quest groups and the FIR slice for item categories. Pure functions turn the quests and FIR rows into sections, and both pages render those sections with the same collapsible component. View choices live in a new `views` slice, saved in `progress.json` with the rest.

**Tech Stack:** React 19, Redux Toolkit, MUI 9, Leaflet, rstest (jsdom, testing-library). No new dependency and no Rust change.

**Spec:** `docs/superpowers/specs/2026-12-12-desktop-round-2-design.md` ("Stage 1: organize quests and FIR").

## Global Constraints

- Everything the player sees is in English. All code, comments and commit messages are in English.
- The only existing files outside `src/desktop/` that change are `src/pages/map/index.jsx` and `src/pages/map/index.css` (Task 8), in a commit of their own. The website's behaviour stays the same.
- The tracked flag never reveals or hides a pin.
- A progress file from version 1, 2 or 3 loads without losing anything.
- Deleting a label never removes a quest, an item or a count.
- Commit messages carry no AI attribution. Stage explicit paths, never `git add -A`.
- Tests: `pnpm exec rstest run src/desktop`. Types: `pnpm exec tsc --noEmit` (no error in `src/desktop`). Lint: `pnpm exec eslint src/desktop`.

## Facts checked (2026-12-12)

- Quests in the store have `trader: { id, name }`, `map?: { id } | null`, and `maps: { id }[]` on every objective (empty when none). No objective has a pin on a map missing from those fields.
- Map data (`useMapsData()` from `src/features/maps/index.js`) has `{ id, name, normalizedName }`. Variants: `night-factory`, `ground-zero-21`, `ground-zero-tutorial`, `the-lab-dark`.
- An item's `handbookCategories` is `{ id }[]`, most specific first (`Electronics`, `Barter items`). `useHandbookData()` from `src/features/items/index.js` gives `handbookCategories: { id, name, normalizedName, parent? }[]`. Every item needed by a quest or the hideout has one.
- Keys go `Customs > Mechanical keys > Keys`; the top one has `normalizedName: "keys"`.
- 10 of the 43 deliveries that accept several items mix categories.
- React events from a portal (MUI Popover, Menu) bubble to the React parent, so a click inside one opened from an accordion header also toggles the accordion unless it is stopped.

## Running tasks in parallel (the player asked for parallel agents)

Agents never commit: the controller commits each task's files by explicit path, and runs the full suite, `tsc` and `eslint` after each wave.

- **Before wave 1:** the controller writes "Shared types" and commits them.
- **Wave 1 (parallel):** Tasks 1, 3, 4 and 8.
- **Wave 2 (parallel):** Tasks 2 and 5. Both use Task 1's functions.
- **Wave 3 (parallel):** Tasks 6 and 7.
- **Then:** Task 9, in the running app.

## Review Focus

1. **Deleting a group while the list is filtered by it, or a filter left on a trader or map that is gone:** the filter counts as "All" instead of leaving the page empty. *(Task 3 test `a filter on something that no longer exists counts as all`)*
2. **Filtering by Customs while grouped by map:** only the Customs section, even for quests that are also on Woods. *(Task 3 test `filtering by the grouped map keeps only its section`)*
3. **The player's current version 3 file:** events, marks, ticks, owned counts and built levels all load, and the new parts start empty. *(Task 2 test `a version 3 file keeps everything and starts without labels`)*
4. **Typing a space or Enter in a quest row's "new group" box:** the text is typed, and the row neither opens nor closes. *(Task 6 test `naming a group in a row does not open it`)*
5. **Two groups with the same name, or a blank one:** refused with a message, nothing is created. *(Task 1 test `refuses blank and repeated names`; Task 5 test `says why a name is refused`)*

---

## File Structure

| File | Responsibility |
|---|---|
| `src/desktop/labels/types.ts` | `Label`, `LabelSet` |
| `src/desktop/labels/labels.ts` | Create, rename, delete, toggle and sanitize labels (pure) |
| `src/desktop/labels/LabelChips.tsx` | A target's labels, with the popover that edits them |
| `src/desktop/labels/ManageLabelsDialog.tsx` | Create, rename and delete labels |
| `src/desktop/labels/labels.css` | Styles of both |
| `src/desktop/views/types.ts` | `QuestView`, `FirView`, `Views`, `defaultViews` |
| `src/desktop/views/viewsSlice.ts`, `sanitize.ts` | Saved view choices |
| `src/desktop/shell/Section.tsx`, `section.css` | Collapsible section, used by both pages |
| `src/desktop/quests/quest-maps.ts` | Which maps a quest belongs to |
| `src/desktop/quests/quest-list.ts` | Filters and sections of the Quests tab |
| `src/desktop/quests/QuestFilters.tsx`, `QuestRow.tsx` | Split out of `QuestsPage.tsx` |
| `src/desktop/fir/categories.ts` | Sections of the FIR page |

## Shared types (controller, before wave 1)

`src/desktop/labels/types.ts`:

```ts
export type Label = { id: string; name: string };

// Labels the player made, and the labels of each target (a quest id, an item id or a FIR row key).
export type LabelSet = { labels: Label[]; assigned: Record<string, string[]> };
export const emptyLabelSet: LabelSet = { labels: [], assigned: {} };
```

`src/desktop/views/types.ts`:

```ts
import type { QuestFilter } from "../quests/quest-list";

export type QuestGroupBy = "map" | "trader" | "group" | "none";
export type QuestView = {
    groupBy: QuestGroupBy;
    state: QuestFilter;
    map: string; // "all", "any" (quests without a map) or a map key
    trader: string; // "all" or a trader id
    group: string; // "all", "none" (quests without a group) or a group id
    trackedOnly: boolean;
    firOnly: boolean;
    collapsed: string[]; // section keys
};

export type FirGroupBy = "category" | "custom" | "none";
export type FirView = { groupBy: FirGroupBy; collapsed: string[] };

export type Views = { quests: QuestView; fir: FirView };
export const defaultViews: Views = {
    quests: {
        groupBy: "map",
        state: "active",
        map: "all",
        trader: "all",
        group: "all",
        trackedOnly: false,
        firOnly: false,
        collapsed: [],
    },
    fir: { groupBy: "category", collapsed: [] },
};
```

```bash
git add src/desktop/labels/types.ts src/desktop/views/types.ts
git commit -m "feat(desktop): add the label and view types"
```

---

### Task 1: Labels (wave 1)

**Files:**
- Create: `src/desktop/labels/labels.ts`
- Test: `src/desktop/labels/labels.test.ts`

**Interfaces:**
- Consumes: `Label`, `LabelSet`, `emptyLabelSet` from `./types`; `isPlainObject` from `../tracker/import`.
- Produces. None of them changes the set it receives; a refused change returns that same set.
  - `MAX_LABEL_NAME = 40`
  - `labelNameError(set: LabelSet, name: string, exceptId?: string): string | null`: `"Enter a name."`, `"Use at most 40 characters."`, `"That name is already in use."` or `null`. Names are trimmed and compared ignoring case.
  - `createLabel(set: LabelSet, id: string, name: string): LabelSet`
  - `renameLabel(set: LabelSet, id: string, name: string): LabelSet`
  - `deleteLabel(set: LabelSet, id: string): LabelSet`
  - `toggleLabel(set: LabelSet, targetId: string, labelId: string): LabelSet`
  - `labelsOf(set: LabelSet, targetId: string): Label[]`, A→Z
  - `sanitizeLabelSet(raw: unknown): LabelSet`

- [ ] **Step 1: Write the failing tests.** Base set: labels `{ id: "g1", name: "Kappa" }` and `{ id: "g2", name: "Raid night" }`; `assigned: { q1: ["g1", "g2"], q2: ["g2"] }`.
  - `creates a label with its name trimmed`: `createLabel(emptyLabelSet, "g9", "  Solo ")` gives labels `[{ id: "g9", name: "Solo" }]`.
  - `refuses blank and repeated names`: `labelNameError(base, "  ")` is `"Enter a name."`; `(base, "kappa")` is `"That name is already in use."`; 41 characters give `"Use at most 40 characters."`. `createLabel(base, "g9", " KAPPA ")` is `base` itself.
  - `a label can be renamed to its own name in another case`: `renameLabel(base, "g1", "KAPPA")` renames it; `renameLabel(base, "g1", "raid night")` is `base` itself.
  - `deleting a label takes it off every target`: `deleteLabel(base, "g2")` gives labels `[g1]` and `assigned` `{ q1: ["g1"] }`, without a `q2` key.
  - `toggles a label on and off`: toggling `g1` on `q2` gives `["g2", "g1"]`; toggling `g2` off `q2` removes the `q2` key; toggling unknown `"gx"` returns `base` itself.
  - `lists a target's labels A to Z`: `labelsOf` on `q1` with `assigned.q1` as `["g2", "g1"]` gives Kappa, Raid night; an unknown target gives `[]`.
  - `drops damaged labels`: raw `labels` holding `g1`, a second entry with id `g1`, `{ id: 3, name: "x" }`, `{ id: "g3", name: " " }` and `{ id: "g4", name: "kappa" }`, with `assigned: { q1: ["g1", "g1", "gx"], q2: ["gx"], q3: "g1" }`, gives labels `[{ id: "g1", name: "Kappa" }]` and `assigned` `{ q1: ["g1"] }`. `sanitizeLabelSet("x")` gives `emptyLabelSet`.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/labels/labels.test.ts`
Expected: FAIL, "Cannot find module './labels'".

- [ ] **Step 3: Implement `labels.ts`** with the signatures above.

- [ ] **Step 4: Run the tests to see them pass**

Run: `pnpm exec rstest run src/desktop/labels/labels.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit (controller)**

```bash
git add src/desktop/labels/labels.ts src/desktop/labels/labels.test.ts
git commit -m "feat(desktop): add the player's own labels"
```

---

### Task 2: Saved data (wave 2)

**Files:**
- Create: `src/desktop/views/sanitize.ts`, `src/desktop/views/viewsSlice.ts`
- Modify: `src/desktop/tracker/types.ts`, `tracker/trackerSlice.ts`, `tracker/sanitize.ts`, `src/desktop/fir/types.ts`, `fir/firSlice.ts`, `fir/sanitize.ts`, `src/desktop/persistence.ts`, `src/desktop/store.ts`, `src/desktop/shell/DesktopApp.tsx`, `src/desktop/shell/SettingsDialog.tsx`
- Test: `src/desktop/views/viewsSlice.test.ts` (new), `tracker/trackerSlice.test.ts`, `fir/firSlice.test.ts`, `persistence.test.ts`, `shell/SettingsDialog.test.tsx`. In `fir/needs.test.ts`, only the `fir()` fixture gains `categories: emptyLabelSet`, for the types.

**Interfaces:**
- Consumes: Task 1's functions, the shared types.
- Produces:
  - `TrackerData` gains `tracked: string[]` and `groups: LabelSet`. `FirData` gains `categories: LabelSet`. `emptyTrackerData` and `emptyFirData` start them empty.
  - Tracker actions: `questTracked({ questId: string; tracked: boolean })`, `questGroupCreated({ id: string; name: string })`, `questGroupRenamed({ id: string; name: string })`, `questGroupDeleted(id: string)`, `questGroupToggled({ targetId: string; labelId: string })`.
  - FIR actions: `itemCategoryCreated`, `itemCategoryRenamed`, `itemCategoryDeleted`, `itemCategoryToggled`, with the same payloads as the group ones.
  - `viewsSlice`: state `{ data: Views; loaded: boolean }`; actions `viewsLoaded(Views)` (sets `loaded`), `questViewChanged(Partial<QuestView>)`, `firViewChanged(Partial<FirView>)`; exports `viewsReducer`. The store gains `views: viewsReducer`.
  - `sanitizeViews(raw: unknown): Views`: each field falls back on its own to `defaultViews`. `map`, `trader` and `group` accept any non-empty string, `collapsed` keeps its strings.
  - `PersistedFile` gains `views: Views`. `FILE_VERSION` becomes 4.

- [ ] **Step 1: Write the failing tests**
  - `trackerSlice.test.ts`:
    - `tracks and untracks a quest`: tracking `q1` twice keeps one entry; untracking empties the list.
    - `a group can be created, put on a quest, renamed and deleted`: after each action, `data.groups` matches what Task 1's functions give.
  - `firSlice.test.ts`:
    - `deleting an item category keeps the owned counts`: with `owned: { r: 2 }` and a category on item `bolts`, `itemCategoryDeleted` leaves `owned` unchanged and `categories` empty.
  - `viewsSlice.test.ts`:
    - `changes only the given fields`: `questViewChanged({ groupBy: "trader" })` keeps the other quest fields and the `fir` part.
    - `falls back field by field`: `sanitizeViews({ quests: { groupBy: "x", state: "failed", map: 3, trackedOnly: "yes", collapsed: ["map:customs", 1] }, fir: null })` gives the defaults with `state: "failed"` and `collapsed: ["map:customs"]`.
  - `persistence.test.ts`:
    - `a version 3 file keeps everything and starts without labels`: a version 3 file with one event, one mark, one tick, one pin override, `imported`, `built`, `owned` and `showNonFir: true` gives all of them back, plus `tracked: []`, empty `groups` and `categories`, and `defaultViews`.
    - `drops damaged tracked quests`: `tracked: ["q1", 2, "q1"]` gives `["q1"]`.
    - In the existing tests: add the new parts to the fixtures, `file format` expects `version: 4` and `views: defaultViews`, `round trip` gets a tracked quest, a group, a category and a non-default view, and `rejects a newer version` uses version 5.
  - `SettingsDialog.test.tsx`: the summary in `the replace prompt names what the current progress would lose` ends with `, 2 owned counts, 1 tracked quest, 1 quest group, 0 item categories`. The `current` fixture gets `tracked: ["q1"]` and one group.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop`
Expected: FAIL only in the five files above.

- [ ] **Step 3: Implement.** Reducers assign the result of Task 1's functions to `state.data.groups` and `state.data.categories`. `sanitizeTrackerData` and `sanitizeFirData` use `sanitizeLabelSet`. In `DesktopApp.tsx`, the views load, save, export and get replaced together with `tracker` and `fir`, and saving also waits for `views.loaded`.

- [ ] **Step 4: Run the tests and types**

Run: `pnpm exec rstest run src/desktop && pnpm exec tsc --noEmit`
Expected: all tests PASS; no `tsc` error in `src/desktop`.

- [ ] **Step 5: Commit (controller)**

```bash
git add src/desktop/views src/desktop/tracker src/desktop/fir/types.ts src/desktop/fir/firSlice.ts src/desktop/fir/firSlice.test.ts src/desktop/fir/needs.test.ts src/desktop/fir/sanitize.ts src/desktop/persistence.ts src/desktop/persistence.test.ts src/desktop/store.ts src/desktop/shell/DesktopApp.tsx src/desktop/shell/SettingsDialog.tsx src/desktop/shell/SettingsDialog.test.tsx
git commit -m "feat(desktop): save tracked quests, groups, item categories and views"
```

---

### Task 3: Quest filters and sections (wave 1)

**Files:**
- Create: `src/desktop/quests/quest-maps.ts`
- Modify: `src/desktop/quests/quest-list.ts` (keep `questGroups` and its tests; Task 6 removes them)
- Test: `src/desktop/quests/quest-maps.test.ts`, `src/desktop/quests/quest-sections.test.ts`

**Interfaces:**
- Consumes: `LabelSet`, `QuestView`, `QuestStatus`, `Faction` (types only).
- Produces, in `quest-maps.ts`:
  - `type MapRef = { key: string; name: string }`; `type MapIndex = Map<string, MapRef>` (by map id)
  - `mapIndex(maps: { id: string; name: string; normalizedName: string }[]): MapIndex`. A variant points at its base map: `night-factory` → `factory`; `ground-zero-21` and `ground-zero-tutorial` → `ground-zero`; `the-lab-dark` → `the-lab`. If the base map is missing from the data, the variant keeps its own key and name.
  - `questMaps(quest: { map?: { id: string } | null; objectives: { maps?: { id: string }[] }[] }, index: MapIndex): MapRef[]`, A→Z, without repeats. An id missing from the index gives `{ key: "unknown", name: "Unknown map" }`.
- Produces, in `quest-list.ts`:
  - `type SectionQuest = { id: string; name: string; factionName: string; trader: { id: string; name?: string }; map?: { id: string } | null; objectives: { type: string; foundInRaid?: boolean; maps?: { id: string }[] }[] }`
  - `type QuestSection = { key: string; title: string; questIds: string[] }`
  - `questFilterOptions(quests: SectionQuest[], faction: Faction, maps: MapIndex): { maps: MapRef[]; traders: { id: string; name: string }[] }`, both A→Z, from the faction's quests. A trader without a name is `"Unknown trader"`.
  - `validQuestView(view: QuestView, options: ReturnType<typeof questFilterOptions>, groups: LabelSet): QuestView`
  - `questSections(quests: SectionQuest[], input: { statuses: Map<string, QuestStatus>; faction: Faction; view: QuestView; search: string; tracked: string[]; groups: LabelSet; maps: MapIndex }): QuestSection[]`
  - Section keys and titles: `tracked` "★ Tracked"; `map:<key>` and `map:any` "Any map"; `trader:<id>`; `group:<id>` and `group:none` "No group"; `all` "All quests".

- [ ] **Step 1: Write the failing tests**
  - `quest-maps.test.ts`:
    - `joins the quest's map and its objectives' maps`: map Woods, objectives on Customs and Woods → Customs, Woods.
    - `variants count as their base map`: objectives on Factory and Night Factory → Factory only; Ground Zero 21+ → Ground Zero.
    - `a quest without maps has none`: `map: null` and objectives without `maps` → `[]`.
    - `an unknown map has a name`: → `[{ key: "unknown", name: "Unknown map" }]`.
  - `quest-sections.test.ts`. Quests (USEC player, all accepted unless noted): `a` "Alpha" (Prapor, Customs + Woods, FIR `giveItem`), `b` "Bravo" (Skier, Customs), `c` "Charlie" (Prapor, no map, available), `d` "Delta" (BEAR only, Customs). Tracked: `b`. Groups: "Kappa" on `a`; "Solo" on nothing.
    - `groups by map with Any map last`: state `all` → Tracked `[b]`, Customs `[a, b]`, Woods `[a]`, Any map `[c]`.
    - `groups by trader`: state `all` → Tracked, Prapor `[a, c]`, Skier `[b]`.
    - `groups by the player's groups with No group last`: state `all` → Tracked, Kappa `[a]`, No group `[b, c]`. "Solo" is left out.
    - `without grouping there is one list`: state `all` → Tracked, All quests `[a, b, c]`.
    - `filters work under any grouping`: grouped by trader, `map: "customs"` → Tracked `[b]`, Prapor `[a]`, Skier `[b]`; `map: "any"` with state `all` → Prapor `[c]`; `firOnly` → Prapor `[a]`; `group: "none"` → Tracked `[b]`, Skier `[b]`; `trader: "skier"` grouped by map → Tracked `[b]`, Customs `[b]`.
    - `filtering by the grouped map keeps only its section`: grouped by map, `map: "customs"`, state `all` → Tracked `[b]`, Customs `[a, b]`; no Woods. The same for `group: <Kappa id>` grouped by group: only Kappa.
    - `tracked only leaves out the Tracked section`: `trackedOnly: true` → Customs `[b]`.
    - `a filter on something that no longer exists counts as all`: `validQuestView` with `map: "gone"`, `trader: "gone"`, `group: "gone"` gives `"all"` for the three; `map: "any"` and `group: "none"` stay.
    - `search and faction still apply`: search `" BRA "` → only `b`; `d` is in no section and never in the options.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/quests`
Expected: FAIL in the two new files only.

- [ ] **Step 3: Implement both files.** Sections are A→Z by title and empty ones are dropped; quests inside a section are A→Z by name. The state filter reuses the existing `matchesFilter`.

- [ ] **Step 4: Run the tests to see them pass**

Run: `pnpm exec rstest run src/desktop/quests`
Expected: PASS (4 + 9 new tests, and the 5 old ones).

- [ ] **Step 5: Commit (controller)**

```bash
git add src/desktop/quests/quest-maps.ts src/desktop/quests/quest-maps.test.ts src/desktop/quests/quest-list.ts src/desktop/quests/quest-sections.test.ts
git commit -m "feat(desktop): sort quests into map, trader and group sections"
```

---

### Task 4: FIR sections (wave 1)

**Files:**
- Create: `src/desktop/fir/categories.ts`
- Modify: `src/desktop/fir/types.ts` (`FirRow`, `FirItem` only), `src/desktop/fir/needs.ts`
- Test: `src/desktop/fir/categories.test.ts`, `src/desktop/fir/needs.test.ts`

**Interfaces:**
- Consumes: `LabelSet`, `FirGroupBy` (types only).
- Produces:
  - `FirRow` gains `itemIds: string[]`, filled by `firRows`. `FirItem` gains `handbookCategories?: { id: string }[]`.
  - In `categories.ts`:
    - `type HandbookCategory = { id: string; name: string; normalizedName: string; parent?: string | null }`
    - `labelTarget(row: FirRow): string`: the item id for an `item` row, the row key for an `anyOf` row.
    - `type FirSection = { key: string; title: string; rows: FirRow[]; stillNeeded: number }`
    - `firSections(rows: FirRow[], input: { groupBy: FirGroupBy; items: FirItem[]; categories: HandbookCategory[]; custom: LabelSet }): FirSection[]`
  - Section keys and titles: `category:<id>`; `category:mixed` "Mixed"; `category:other` "Other"; `custom:<id>`; `custom:none` "No category"; `all` "All items".

- [ ] **Step 1: Write the failing tests**
  - `needs.test.ts`: `a row lists the items it accepts`: `item:bolts` has `itemIds: ["bolts"]`, and `anyOf:o4` has its four ids in order.
  - `categories.test.ts`. Categories: `elec` "Electronics" under `barter` "Barter items"; `cust` "Customs" under `mech` "Mechanical keys" under `keys` (`normalizedName: "keys"`, "Keys"); `food` "Food". Items: `gpu`, `fan` (elec), `dorm` (cust), `bread` (food), `odd` (none).
    - `groups by the most specific category`: → Electronics `[fan, gpu]`, Food `[bread]`; nothing under Barter items.
    - `all keys go under Keys`: `dorm` → key `category:keys`, title "Keys".
    - `an any-of row goes where its items agree, else under Mixed`: `[gpu, fan]` → Electronics; `[gpu, bread]` → Mixed.
    - `an item without a category goes under Other, and the last sections are Mixed and Other`.
    - `groups by the player's categories`: "Sell" on `gpu` and "Keep" on `gpu` and `anyOf:o4` → Keep `[gpu row, o4 row]`, Sell `[gpu row]`, then No category with the rest.
    - `an item's category covers its FIR and non-FIR rows`: both `item:gpu` and `nonFir:gpu` are in Sell.
    - `without grouping there is one list`: one section `all` with the rows in the order received.
    - `counts what is still needed`: a section with one full row and two open ones has `stillNeeded: 2`.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/fir`
Expected: FAIL in `categories.test.ts` (missing module) and in the new `needs.test.ts` test.

- [ ] **Step 3: Implement.** Sections are A→Z by title and empty ones are dropped. Rows keep the order `firRows` gave them.

- [ ] **Step 4: Run the tests to see them pass**

Run: `pnpm exec rstest run src/desktop/fir`
Expected: PASS.

- [ ] **Step 5: Commit (controller)**

```bash
git add src/desktop/fir/categories.ts src/desktop/fir/categories.test.ts src/desktop/fir/types.ts src/desktop/fir/needs.ts src/desktop/fir/needs.test.ts
git commit -m "feat(desktop): sort FIR items into categories"
```

---

### Task 5: Shared components (wave 2)

**Files:**
- Create: `src/desktop/labels/LabelChips.tsx`, `src/desktop/labels/ManageLabelsDialog.tsx`, `src/desktop/labels/labels.css`, `src/desktop/shell/Section.tsx`, `src/desktop/shell/section.css`
- Test: `src/desktop/labels/LabelChips.test.tsx`, `src/desktop/labels/ManageLabelsDialog.test.tsx`, `src/desktop/shell/Section.test.tsx`

**Interfaces:**
- Consumes: from Task 1, `labelNameError` and `labelsOf`.
- Produces (no redux in any of them):
  - `type LabelNoun = { one: string; many: string }`, exported by `LabelChips.tsx`: `{ one: "group", many: "groups" }` or `{ one: "category", many: "categories" }`.
  - `LabelChips({ set, targetId, targetName, noun, onToggle, onCreate }: { set: LabelSet; targetId: string; targetName: string; noun: LabelNoun; onToggle: (labelId: string) => void; onCreate: (name: string) => void })`. It shows one chip per label and a "+" button with `aria-label` `` `Edit ${noun.many} of ${targetName}` ``. The button opens a Popover with one checkbox per label, a "New group" field and an "Add" button. Enter in the field also adds.
  - `ManageLabelsDialog({ set, title, noun, targets, onCreate, onRename, onDelete, onClose }: { set: LabelSet; title: string; noun: LabelNoun; targets: LabelNoun; onCreate: (name: string) => void; onRename: (id: string, name: string) => void; onDelete: (id: string) => void; onClose: () => void })`, where `targets` names what wears the label (`{ one: "quest", many: "quests" }`).
  - `Section({ title, count, collapsed, onToggle, children }: { title: string; count: string; collapsed: boolean; onToggle: () => void; children: ReactNode })`. The header is a `<button>` with `aria-expanded`; a collapsed section doesn't render its children.

- [ ] **Step 1: Write the failing tests**
  - `LabelChips.test.tsx`:
    - `shows the target's labels`.
    - `ticks labels on and off`: opening the popover and clicking "Kappa" calls `onToggle("g1")`.
    - `adds a new label with Enter or Add`: typing "Solo" and pressing Enter calls `onCreate("Solo")` and clears the field.
    - `says why a name is refused`: adding "kappa" shows "That name is already in use." and doesn't call `onCreate`.
    - `keeps clicks and keys to itself`: inside a parent with `onClick` and `onKeyDown`, clicking "+", clicking a checkbox and pressing space in the field call neither.
  - `ManageLabelsDialog.test.tsx`:
    - `renames a label`: editing "Kappa" to "Kappa run" and leaving the field calls `onRename("g1", "Kappa run")`; a name in use shows the error, calls nothing and puts the old name back.
    - `asks before deleting`: "Delete" shows `Delete "Raid night"? It is on 2 quests. The quests stay.`; only "Delete group" calls `onDelete("g2")`, and "Keep" closes the question.
    - `says so when there are none`: "No groups yet."
  - `Section.test.tsx`: `hides its content when collapsed`: collapsed, the child isn't rendered and `aria-expanded` is `"false"`; clicking the header calls `onToggle`.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/labels src/desktop/shell/Section.test.tsx`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement.** Wrap `LabelChips`, its Popover included, in an element that stops `click` and `keydown` from reaching the React parent. Use Popover, not Menu: Menu takes letter keys for itself. The MUI theme is light, so style the chips and section headers with the app's own colors (`#9a8866` for titles, `#555` borders), as `quests.css` does.

- [ ] **Step 4: Run the tests to see them pass**

Run: `pnpm exec rstest run src/desktop/labels src/desktop/shell/Section.test.tsx`
Expected: PASS (5 + 3 + 1 tests, plus Task 1's).

- [ ] **Step 5: Commit (controller)**

```bash
git add src/desktop/labels/LabelChips.tsx src/desktop/labels/LabelChips.test.tsx src/desktop/labels/ManageLabelsDialog.tsx src/desktop/labels/ManageLabelsDialog.test.tsx src/desktop/labels/labels.css src/desktop/shell/Section.tsx src/desktop/shell/Section.test.tsx src/desktop/shell/section.css
git commit -m "feat(desktop): add label editing and collapsible sections"
```

---

### Task 6: Quests tab (wave 3)

**Files:**
- Create: `src/desktop/quests/QuestFilters.tsx`, `src/desktop/quests/QuestRow.tsx`
- Modify: `src/desktop/quests/QuestsPage.tsx`, `src/desktop/quests/quests.css`, `src/desktop/quests/quest-list.ts` (remove `questGroups`)
- Delete: `src/desktop/quests/quest-list.test.ts` (it only tests `questGroups`; Task 3's tests cover the same rules)
- Test: `src/desktop/quests/QuestsPage.test.tsx`

**Interfaces:**
- Consumes: everything Tasks 1, 2, 3 and 5 produce; `useMapsData` from `src/features/maps/index.js`.
- Produces: nothing later tasks use.

- [ ] **Step 1: Write the failing tests.** Render `QuestsPage` in a `Provider` with a store of the tracker, fir and views reducers, `rs.mock` for the quests and maps hooks, and a `quests` slice stub holding the same tasks, so `selectTrackerView` works. Quests: "Alpha" (Prapor, Customs) and "Bravo" (Skier, no map), both marked accepted.
  - `starts grouped by map`: section headers "Customs" and "Any map".
  - `changing the grouping is saved`: picking "Trader" in "Group by" sets `views.data.quests.groupBy` to `"trader"` and shows "Prapor" and "Skier".
  - `the star tracks a quest`: the button "Track Alpha" (`aria-pressed="false"`) puts Alpha's id in `tracker.data.tracked`, the "★ Tracked" section appears, and the button becomes `aria-pressed="true"`.
  - `naming a group in a row does not open it`: opening Alpha's "+", typing `Raid night` (with its space) and pressing Enter creates the group and puts it on Alpha, and Alpha's objectives are still not shown.
  - `a collapsed section stays collapsed`: clicking "Customs" hides Alpha; after unmounting and rendering again with the same store, it is still hidden.
  - `no match says so`: searching "zzz" shows "No quests match."

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/quests/QuestsPage.test.tsx`
Expected: FAIL, no "Group by" field.

- [ ] **Step 3: Implement.**
  - `QuestFilters` holds the controls in the spec's order: Group by, State, Map (All, Any map, maps), Trader, My group (All, No group, groups), "Tracked only", "FIR deliveries only", Search, "Manage groups". The row wraps on narrow windows.
  - `QuestRow` is today's accordion with a star button before the name, the trader next to the state badge, and `LabelChips` before the State and Pins selects. Its behaviour is otherwise unchanged.
  - The page uses `validQuestView` for both the selects' values and the sections, without writing the corrected view back.
  - New label ids come from `crypto.randomUUID()`. Creating a group from a row dispatches `questGroupCreated`, then `questGroupToggled`.

- [ ] **Step 4: Run the tests, types and lint**

Run: `pnpm exec rstest run src/desktop/quests && pnpm exec tsc --noEmit && pnpm exec eslint src/desktop`
Expected: PASS; no `tsc` error in `src/desktop`; eslint clean.

- [ ] **Step 5: Commit (controller)**

```bash
git add src/desktop/quests
git commit -m "feat(desktop): group, filter and track quests"
```

---

### Task 7: FIR page (wave 3)

**Files:**
- Create: `src/desktop/fir/FirRowView.tsx` (moved out of `FirPage.tsx`)
- Modify: `src/desktop/fir/FirPage.tsx`, `src/desktop/fir/fir.css`
- Test: `src/desktop/fir/FirPage.test.tsx`

**Interfaces:**
- Consumes: `firSections`, `labelTarget` (Task 4), the FIR category actions and `firViewChanged` (Task 2), `LabelChips`, `ManageLabelsDialog`, `Section` (Task 5), `useHandbookData`.
- Produces: nothing later tasks use.

- [ ] **Step 1: Write the failing tests.** Same setup as Task 6, with the quests, hideout, items and handbook hooks mocked. One FIR delivery of "GPU" (Electronics) and one of "Bread" (Food).
  - `starts grouped by category`: sections "Electronics" and "Food", each with "1 still needed".
  - `groups by the player's categories`: adding "Sell" to GPU and picking "My categories" shows "Sell" with GPU and "No category" with Bread.
  - `deleting a category keeps the owned count`: with 1 owned for GPU, deleting "Sell" in "Manage categories" leaves GPU at `1 / 1`.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec rstest run src/desktop/fir/FirPage.test.tsx`
Expected: FAIL, no section headers.

- [ ] **Step 3: Implement.** "Group by" (Category, My categories, None) and "Manage categories" join the existing controls. The total "N items still needed" and the Hideout view stay as they are. `LabelChips` goes in each row's header, before the count.

- [ ] **Step 4: Run the tests, types and lint**

Run: `pnpm exec rstest run src/desktop/fir && pnpm exec tsc --noEmit && pnpm exec eslint src/desktop`
Expected: PASS; no `tsc` error in `src/desktop`; eslint clean.

- [ ] **Step 5: Commit (controller)**

```bash
git add src/desktop/fir/FirRowView.tsx src/desktop/fir/FirPage.tsx src/desktop/fir/FirPage.test.tsx src/desktop/fir/fir.css
git commit -m "feat(desktop): group FIR items by category"
```

---

### Task 8: Tracked pins on the map (wave 1)

**Files:**
- Modify: `src/pages/map/index.jsx` (the "for markers requiring quests" effect), `src/pages/map/index.css`

**Interfaces:**
- Consumes: `state.tracker?.data.tracked` (`string[]`, added by Task 2). On the website, and until Task 2, it is `undefined` and nothing changes.

- [ ] **Step 1: Implement.**
  - Read it next to the existing trail selectors: `useSelector((state) => state.tracker?.data.tracked)`, and add it to the effect's dependencies.
  - For a tracked quest, both its `quest_item` and `quest_objective` markers get `iconSize: [34, 34]`, `popupAnchor: [0, -17]`, `zIndexOffset: 500` and the extra class `tracked-quest-marker`. Every other marker keeps today's values (24, -12).
  - CSS: the class gets a round gold ring (`border-radius: 50%`, `box-shadow: 0 0 0 3px #ffc400, 0 0 8px 4px rgb(0 0 0 / 0.8)`). Don't use `transform`: Leaflet positions markers with it.
  - `active-quest-marker`, `inactive-quest-marker`, `hidden-task` and `off-level` are untouched, so hidden pins stay hidden.

- [ ] **Step 2: Check the website still builds**

Run: `pnpm exec rsbuild build && pnpm exec eslint src/pages/map`
Expected: exit 0. The map page has no unit tests; Task 9 checks the result on screen.

- [ ] **Step 3: Commit (controller)**

```bash
git add src/pages/map/index.jsx src/pages/map/index.css
git commit -m "feat(map): highlight the pins of tracked quests in the desktop app"
```

---

### Task 9: Checks in the running app (controller)

- [ ] **Step 1: Whole suite.** Run `pnpm exec rstest run`, `pnpm exec tsc --noEmit`, `pnpm exec eslint src/desktop src/pages/map` and `pnpm exec rsbuild build`. Expected: 0 failed tests, no `tsc` error in `src/desktop`, eslint clean, build exit 0.
- [ ] **Step 2: Back up the player's data.** Copy `%APPDATA%\dev.lazuria.tarkov-companion\progress.json` to this plan's workspace before the new version opens it.
- [ ] **Step 3: On screen,** with a fake Tauri bridge in the built-in browser and a copy of that file:
  - The Quests tab opens grouped by map; every grouping and filter gives the same quests as a count made from the data.
  - Create a group from a row, rename it, delete it.
  - Star an accepted quest with pins on Customs: its pins are larger and ringed on the map. Star a quest that isn't accepted: no new pin appears.
  - The FIR page opens by category; check the Keys and Mixed sections.
  - Reload: grouping, filters, closed sections, stars and groups are all back.
  - At 800 × 600 (the smallest window), the filters wrap and the rows stay readable.
- [ ] **Step 4: In the real app,** confirm that `progress.json` became version 4 and that its events, marks, ticks, owned counts and built levels match the backup.
- [ ] **Step 5: Record in the spec** anything the checks changed, commit it, push the branch, and delete the backup once Step 4 passes.
