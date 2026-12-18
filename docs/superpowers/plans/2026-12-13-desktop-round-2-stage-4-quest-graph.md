# Desktop Round 2, Stage 4: Quest Graph Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** A graph of every quest above the quest list, linked both ways with it: a click in either shows the quest in the other.

**Architecture:** Pure functions turn the loaded quests into nodes, links and positions, and answer what to light and where to look. One lazily loaded component draws them with cytoscape and knows nothing of the app. A panel around it has the header, buttons, legend and resize handle. The Quests page holds the choice and joins panel and list.

**Tech Stack:** React 19, Redux Toolkit, rstest (jsdom). New: `cytoscape` 3.35 (MIT, own types).

**Spec:** `docs/superpowers/specs/2026-12-12-desktop-round-2-design.md` ("Stage 4: quest graph"), mockup `2026-12-13-quest-graph-mockup.png` beside it.

## Global Constraints

- Everything the player sees is in English. All code, comments and commit messages are in English.
- No file of the website changes: outside `src/desktop/` and `docs/` only `package.json` and `pnpm-lock.yaml` do. `cytoscape` must not end up in the website's build.
- Nothing in the graph changes progress.
- Progress file version stays 5. A file without the graph's view opens with the defaults: open, 400 px.
- A quest is to the right of everything it needs. At most 4 boxes stand on top of each other in a band's column.
- Readable zoom is 0.7; the closest is 2. The glide takes 300 ms; with `prefers-reduced-motion` the camera jumps.
- A circle in the data, a requirement that isn't in the list or an unknown trader must not hang or break the page.
- A change of state, star or tick never builds the graph again; opening a quest renders no row but those whose outline changes.
- The player's real `progress.json` is never used by dev runs: the probe app has its own identifier.
- Agents never commit and never add dependencies: the controller does both. Commit messages carry no AI attribution. Stage explicit paths, never `git add -A`.
- Checks: `pnpm exec rstest run src/desktop --pool.maxWorkers=1`, `pnpm exec tsc --noEmit` (no error in `src/desktop`), `pnpm exec eslint src/desktop`, `pnpm exec stylelint "src/desktop/**/*.css"`, `pnpm exec prettier --check src/desktop`. The computer is short of memory: run one check at a time, agents run only their own test files.

## Facts checked (2026-12-13)

- Today's data, USEC: 480 quests, 60 gates, 205 "complete" links, 12 "accept", 2 "fail", 156 from gates, 91 quests without a link. BEAR: 480, 60, 203, 12, 2, 155, 94. Two quests of a faction can share a name.
- `taskRequirements[].status` is a list: `["complete"]`, `["active"]`, `["active","complete"]`, `["complete","failed"]` or `["failed"]`.
- `otherRequirements[]`: `{type: "globalVariable", variableId, compareMethod: ">=", value}` (168) or `{type: "dialogue", traders: [id]}` (12). It can be missing. All quests of one counter belong to one trader.
- `traderRequirements[]`: `{requirementType: "level" | "reputation", compareMethod, value, trader: {id}}`. `minPlayerLevel` can be 0.
- The app's quests have `trader: {id, name}` only; the name can be missing while the traders load. `useQuestsData()` gives new quest objects whenever a star or the shown pins change.
- With 4 rows the whole graph is 6330 × 3030 and fits 1250 × 400 at zoom 0.13.
- Timed in the app's window: created and painted in 0.2 to 0.6 s; glides run 12 to 18 frames in 300 ms; plain options are as good as cytoscape's webgl, texture and hidden-edge ones. Restyling every box takes 60 ms.
- cytoscape follows its container's size by itself, prevents the wheel from scrolling the page, and runs without a canvas with `{headless: true, styleEnabled: true}`.
- Earlier rows of the app: `LazyRow` mounts rows near the visible area; `startOpen` opens a row when it mounts.

## Running tasks in parallel (the player likes parallel agents)

- **First:** Task 1 (controller).
- **Wave 1 (parallel):** Tasks 2 and 3. **Wave 2 (parallel):** Tasks 4 and 5. **Then:** Task 6, in the running app.

After each wave the controller runs every check, has the wave reviewed, and commits each task by explicit path.

## Review Focus

1. **A circle of requirements in the data:** the graph still shows, every quest once. *(Task 2 test `a circle of requirements still gives every quest one place`)*
2. **A quest chosen that the graph doesn't have (other faction, gone from the data):** nothing is lit, nothing breaks, the camera stays. *(Task 3 test `an unknown choice leaves the picture alone`)*
3. **A star or a tick while the player is zoomed in:** camera and light stay as they are. *(Task 3 test `new states and stars keep the camera`; Task 2 test `the same quests give the same graph object`)*
4. **A small window with a tall saved graph:** graph and list both keep 160 px, and the handle still works. *(Task 4 test `dragging leaves room for the list`; seen in Task 6)*
5. **The graph fails to load or draw:** its place says so and the list works. *(Task 4 test `a graph that fails leaves a message`)*

---

## File Structure

All in `src/desktop/quests/graph/` unless said otherwise.

| File | Responsibility |
|---|---|
| `types.ts` | The shapes below, shared by all tasks |
| `graph-colors.ts` | Trader and state colors, for the drawing and the legend |
| `gate-levels.ts` | The wiki's table: counter id → loyalty level |
| `quest-graph.ts` | Quests → lanes, nodes, links |
| `graph-layout.ts` | Graph → positions |
| `graph-focus.ts` | What to light, what is near, where the camera goes |
| `use-quest-graph.ts` | The graph and its layout, the same objects until the content changes |
| `GraphCanvas.tsx`, `graph-style.ts` | Drawing with cytoscape; names of traders and the tooltip on top |
| `graph-memory.ts` | The camera and the choice while the app is open |
| `GraphPanel.tsx`, `graph.css` | Header, buttons, legend, resize handle, failure message |
| `../../views/*` | `GraphView` in the saved progress |
| `../QuestsPage.tsx`, `../QuestRow.tsx`, `../quests.css` | The choice, "From the graph", the outline, the page's split |

### Task 1: Shared types, colors, saved view, dependency (controller)

**Files:** create `types.ts`, `graph-colors.ts`, `gate-levels.ts`; modify `src/desktop/views/{types,sanitize,viewsSlice}.ts`, `package.json`, `pnpm-lock.yaml`; tests `src/desktop/views/viewsSlice.test.ts` and those that spell out a whole `Views`.

**Interfaces, produces:**

```ts
// types.ts
export type GraphQuest = {
    id: string; name: string; factionName: string; trader: { id: string; name?: string };
    minPlayerLevel?: number | null;
    taskRequirements: { task: { id: string }; status: string[] }[];
    traderRequirements?: { trader: { id: string }; requirementType: string; value: number }[];
    otherRequirements?: { type: string; variableId?: string; value?: number; traders?: string[] }[];
};
export type Lane = { traderId: string; name: string; color: string };
export type QuestNode = { kind: "quest"; id: string; traderId: string; name: string; needs: string[] };
export type GateNode = { kind: "gate"; id: string; traderId: string; label: string; title: string; level: number | null; count: number };
export type GraphNode = QuestNode | GateNode;
export type GraphLink = { from: string; to: string; kind: "complete" | "accept" | "fail" | "gate" };
export type QuestGraph = { lanes: Lane[]; nodes: GraphNode[]; links: GraphLink[] };
export type Point = { x: number; y: number };
export type GraphLayout = { positions: Map<string, Point>; bands: { traderId: string; top: number; height: number }[]; width: number; height: number };
// A new object for every choice, so choosing the same quest again moves the camera back to it.
export type Choice = { id: string };
// graph-colors.ts
export const TRADERS: { id: string; color: string }[]; // in the order of the bands
export const OTHER_TRADER_COLOR = "#888888";
export const STATE_COLORS: Record<QuestState, { near: string; far: string }>;
// gate-levels.ts
export const GATE_LEVELS: Record<string, number>;
// views
export type GraphView = { open: boolean; height: number };
export type Views = { quests: QuestView; graph: GraphView; fir: FirView; map: MapView };
export const graphViewChanged; // PayloadAction<Partial<GraphView>>
```

Values: band order and colors: Prapor `54cb50c76803fa8b248b4571` `#d0643f`, Therapist `54cb57776803fa99248b456e` `#5fb0a8`, Skier `58330581ace78e27b8b10cee` `#6f8fd6`, Peacekeeper `5935c25fb3acc3127c3d8cd9` `#8cc0e6`, Mechanic `5a7c2eca46aef81a7ca2145d` `#9cb64f`, Ragman `5ac3b934156ae10c4430e83c` `#b48ad6`, Jaeger `5c0647fdd443bc2504c2d371` `#c49a55`, Fence `579dc571d53a0658a154fbec` `#9a9a92`, Ref `6617beeaa9cfa777ca915b7c` `#e08a3c`, BTR Driver `656f0f98d80a697f855d34b1` `#b9b27a`, Lightkeeper `638f541a29ffd1183d187f57` `#e8d66a`.
States, near / far: locked `#1c1c1b` / `#3a3936`, available `#1d2a33` / `#5fa8d8`, accepted `#3a3816` / `#e5e200`, readyToTurnIn `#4a3a10` / `#ffa62b`, turnedIn `#24301f` / `#4f7040`, failed `#3a2019` / `#c2562f`.
Gate levels: the 27 pairs of `Quest Flowchart/data/counters.json`, with a comment saying they come from the official wiki on 2026-12-03 and that a missing one only leaves the level out of the gate's name.

- [x] **Step 1: Failing tests** in `viewsSlice.test.ts`:

```ts
test("the graph's view is saved beside the others", () => {
    const next = viewsReducer(start, graphViewChanged({ height: 300 }));
    expect(next.data.graph).toEqual({ open: true, height: 300 });
    expect(next.data.quests).toBe(start.data.quests);
});
test("a missing or malformed graph view gives the default", () => {
    for (const graph of [undefined, 3, { open: "no", height: "x" }, { height: Number.NaN }, { height: -5 }]) {
        expect(sanitizeViews({ graph }).graph).toEqual({ open: true, height: 400 });
    }
    expect(sanitizeViews({ graph: { open: false, height: 250.4 } }).graph).toEqual({ open: false, height: 250 });
});
```

- [x] **Step 2:** run them: FAIL. **Step 3:** write the files; a height below 160 gives the default. `pnpm add -D` or `pnpm add`, as `react-markdown` is listed. **Step 4:** all checks pass. **Step 5:** commit `feat(desktop): types, colors and saved view of the quest graph`.

### Task 2: From quests to a picture's plan

**Files:** create `quest-graph.ts`, `graph-layout.ts`, `graph-focus.ts`, `use-quest-graph.ts` and their tests `quest-graph.test.ts`, `graph-layout.test.ts`, `graph-focus.test.ts`, `use-quest-graph.test.tsx`.

**Interfaces**
- Consumes: Task 1's types, `TRADERS`, `OTHER_TRADER_COLOR`, `GATE_LEVELS`; `Faction` from `../../tracker/types`.
- Produces:

```ts
export function buildQuestGraph(quests: GraphQuest[], faction: Faction): QuestGraph;
export function layoutGraph(graph: QuestGraph): GraphLayout;
export const BOX = { width: 196, height: 44, gateWidth: 120, gateHeight: 38 };
export function litNodes(graph: QuestGraph, id: string): Set<string>;
export function nearNodes(graph: QuestGraph, id: string, steps: number): Set<string>;
export type Camera = { zoom: number; center: Point };
export function cameraFor(points: Point[], chosen: Point, view: { width: number; height: number }): Camera;
export function useQuestGraph(quests: GraphQuest[], faction: Faction): { graph: QuestGraph; layout: GraphLayout };
```

**Graph rules**
- Quests of the faction and of "Any" only. A requirement on a quest that isn't in the graph gives no link.
- Link kind: `complete` if the status list has "complete", else `accept` if it has "active", else `fail`.
- One gate per counter and number, id `gate:<variableId>:<value>`, linked to every quest with that condition; its trader is theirs. Label: `3 quests · LL2`, `1 quest · LL2`, without a known level `3 quests`. Title: `Complete 3 quests for Skier at loyalty level 2`, or without the last four words.
- `needs`, in this order, for what has no line: `Player level 15` (from 2 on), `Skier loyalty level 2`, `Fence reputation 3`, `Talk to Skier`. Trader names come from the quests' own `trader`; a trader no quest belongs to reads "a trader".
- Lanes: `TRADERS` order, then others by name; only traders with quests. A missing name reads "Unknown trader".

**Layout rules**
- Column of a node: 0, or one more than the furthest column of what links to it. A trader's gates, by level (unknown last) and then number, each also go after the one before. Links that close a circle are left out of this (found with a depth-first walk).
- In one band, the nodes of a column go by the average row of what they need in the same band (none: last), then by more outgoing links first, then id. Over 4, they continue in further sub-columns of equal size. A column is as wide as its largest band needs.
- Steps: 220 across, 58 down, 30 between columns, 70 between bands. Positions are box centers.

**Focus rules**
- `litNodes` of a quest: itself, everything it needs back to the start, everything it leads to, gates included. Of a gate: itself and the quests linked to it. Unknown id: empty.
- `nearNodes`: up to `steps` links back and up to `steps` forward.
- `cameraFor`: the box around the points plus a box's size and 20 px each side; zoom that fits it, at most 1, centered on it. Below 0.7: zoom 0.7 centered on `chosen`.

- [x] **Step 1: Failing tests.** `quest-graph.test.ts`: `links say what they ask for` (the five status lists), `quests of the other faction stay out, with their links`, `one gate per counter and number` (two quests with value 3 share one, a third with 5 gets another; labels and titles above, with and without a known counter), `what has no line is listed`, `bands follow the game's order, unknown traders last`.
  `graph-layout.test.ts`: `a quest is to the right of all it needs`, `nothing overlaps` (a generated graph of 500 quests over 11 traders: every pair at least a box apart, each node inside its band, no column over 4 high), `a trader's gates stand in order`, `a circle of requirements still gives every quest one place`.
  `graph-focus.test.ts`: `a quest lights all before and after it`, `a gate lights only what it opens`, `two steps each way`, `the camera fits what is near`, `the camera stays readable and centers on the quest`.
  `use-quest-graph.test.tsx`: `the same quests give the same graph object` (render again with copied quests: `toBe`), `another faction gives another`.
- [x] **Step 2:** run them: FAIL. **Step 3:** implement. `useQuestGraph` keeps the last graph and compares the new one by its JSON; the layout is worked out only for a new graph. **Step 4:** own tests, tsc and eslint pass. **Step 5:** the controller runs `buildQuestGraph` and `layoutGraph` over today's `json.tarkov.dev/pve/tasks` in a throwaway test: the counts under Facts, under 100 ms. Commit `feat(desktop): work out the quest graph and its layout`.

### Task 3: Drawing it

**Files:** create `GraphCanvas.tsx`, `graph-style.ts`, `graph-memory.ts`, `GraphCanvas.test.tsx`.

**Interfaces**
- Consumes: Task 1's types and colors; from Task 2 (being written at the same time) `BOX`, `litNodes`, `nearNodes`, `cameraFor`, as above.
- Produces:

```ts
export type GraphHandle = { zoomBy: (factor: number) => void; showAll: () => void };
type Props = {
    graph: QuestGraph; layout: GraphLayout;
    states: ReadonlyMap<string, { state: QuestState }>; tracked: ReadonlySet<string>;
    choice: Choice | null;
    onChoose: (id: string | null) => void; // null: a click on an empty spot
    ref?: Ref<GraphHandle>;
};
export default function GraphCanvas(props: Props): ReactNode;
// graph-memory.ts: module state, gone when the app closes
export type GraphMemory = { choice: Choice | null; camera: { zoom: number; pan: Point; choice: Choice | null } | null };
export const graphMemory: GraphMemory;
export function forgetGraph(): void; // for tests
```

**Behaviour**
- cytoscape with the `preset` layout, no grabbing, selecting or box selecting; zoom 0.03 to 2. Boxes 196 × 44, border 2 px in the trader's color, fill by state, name wrapped in two lines, `★ ` and `✓ ` before it. Gates: hexagon 120 × 38, dashed border. Lines in an S from right edge to left edge, as in the mockup, with a triangle; `accept` dotted, `fail` red `#d8594a` and dashed, `gate` `#b8963a`. Names hide under about 7 px. Under zoom 0.4 the fills change to the `far` colors.
- Bands are drawn behind the boxes and take no clicks. Trader names are HTML on top: at the left edge of their band or of the view, whichever is further right, and never outside the view while the band is in it. They take no clicks.
- Choosing: the chosen box gets a 5 px white border; what isn't lit goes to 12% opacity; lit lines are brighter and thicker. The camera glides to `cameraFor` of the near nodes (two steps; for a gate, the gate and its quests).
- Opening: the remembered camera if its `choice` is the current one; else the chosen quest, without gliding; else everything with a 10 px margin. While everything shows and the player hasn't moved, a new size fits everything again. The camera is remembered when the component goes away.
- A new graph keeps the camera. New states or stars only change classes and labels, inside `cy.batch`.
- Tooltip near the pointer, inside the view: full name, `Skier · Accepted`, then `Also needs:` and the `needs`, one per line. Gates show their title. Gone when the view moves or the pointer leaves.
- The container has `role="img"` and `aria-label="Quest graph. The list below has the same quests."`.

- [x] **Step 1: Failing tests**, with `rs.mock("cytoscape")` giving the real one in headless mode with styles, kept in a variable so the tests can look at it: `draws every quest, gate and link`, `a click on a quest and on a gate chooses it, one on an empty spot chooses nothing`, `choosing lights the chain and dims the rest`, `an unknown choice leaves the picture alone`, `choosing the same quest again moves the camera back`, `new states and stars keep the camera` (and the cytoscape instance is the same), `coming back finds the same camera`, `a choice made meanwhile wins over the remembered camera`, `showAll shows everything`, `pointing at a quest tells what else it needs`, `far away the bright colors show`.
- [x] **Step 2:** run them: FAIL. **Step 3:** implement. **Step 4:** own tests, tsc and eslint pass. **Step 5:** controller commits `feat(desktop): draw the quest graph`.

### Task 4: The panel around it

**Files:** create `GraphPanel.tsx`, `graph.css`, `GraphPanel.test.tsx`.

**Interfaces**
- Consumes: `GraphCanvas` (through `lazy(() => import("./GraphCanvas"))`), `GraphHandle`, `useQuestGraph`, `STATE_COLORS`, `graphViewChanged`, `root.views.data.graph`.
- Produces:

```ts
type Props = {
    quests: GraphQuest[]; faction: Faction;
    states: ReadonlyMap<string, { state: QuestState }>; tracked: ReadonlySet<string>;
    choice: Choice | null;
    onChoose: (id: string | null) => void;
};
export default function GraphPanel(props: Props): ReactNode;
```

**Behaviour**
- Header "Quest graph" looks like a `Section`'s and opens and closes the panel (saved). Beside it, only while open: `−` ("Zoom out", factor 1/1.4), `+` ("Zoom in", 1.4), "Show all" (calls `onChoose(null)` and shows everything). Closed, the graph is neither worked out nor loaded.
- Legend under the graph: the six states with their `far` colors and labels of `STATE_LABELS`; `⬡ complete that many of the trader's quests`; `┄ accepting is enough`; `┄ must have failed` in red.
- Handle under the legend: `role="separator"`, `aria-orientation="horizontal"`, `aria-label="Graph height"`, `aria-valuenow`, `aria-valuemin="160"`, focusable. Dragging changes the height at once and saves it on release; Up and Down change it by 20 and save. The most it can grow is what leaves the list 160 px.
- The graph's area is a flex item of the saved height that may shrink to 160 px, so a small window needs no extra code.
- While loading: an empty area of the same height. A failure in loading or drawing: "The quest graph stopped working: <reason> The list still works.", tried again when the panel is opened again.

- [x] **Step 1: Failing tests** (GraphCanvas mocked): `closing and opening is saved, and a closed graph isn't loaded`, `Show all clears the choice`, `dragging saves the height once, on release`, `dragging leaves room for the list`, `the arrow keys change the height`, `a graph that fails leaves a message`, `the legend names every state`.
- [x] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** own tests, tsc, eslint, stylelint pass. **Step 5:** controller commits `feat(desktop): panel of the quest graph`.

### Task 5: Graph and list together

**Files:** modify `src/desktop/quests/QuestsPage.tsx`, `QuestRow.tsx`, `quests.css`; tests `QuestsPage.test.tsx`, `QuestsPage.real-data.test.tsx`.

**Interfaces**
- Consumes: `GraphPanel`'s props above, `graphMemory.choice`, `GraphQuest`.
- Produces: `QuestRow` props `chosen?: boolean` (outline) and `onOpen?: (questId: string) => void` (called when the player opens the row, not when it closes or starts open).

**Behaviour**
- The page: a column as tall as the old `.desktop-quests`; `GraphPanel` on top (only once the quests are ready), then `.desktop-quests`, which still is the scrolling element with filters and list, at least 160 px high.
- State: `choice` (starts from `graphMemory.choice`, is written back on change) and `top: { questId; from: "map" | "graph" } | null`. `fromMap` sets both when it arrives or changes.
- Opening a row in any section: `choice` becomes that quest; `top` stays.
- `onChoose(quest)`: `choice` and `top` ("From the graph") become that quest and the list scrolls to its top; choosing the quest already there opens its row again. `onChoose(gate)`: `choice` only. `onChoose(null)`: `choice` is cleared, and `top` too if it is from the graph.
- The top section works as "From the map" does today: always open, never in the saved collapsed list, left out if the quest is unknown. After a visit to another tab the graph's choice is back; the section isn't.
- The chosen quest's rows get the class `desktop-quest-chosen`, a 2 px white outline that isn't cut off.

- [x] **Step 1: Failing tests**, `GraphPanel` mocked to record its props: `opening a row chooses it in the graph, closing it doesn't`, `the star, the wiki button and the menus don't choose`, `a quest clicked in the graph comes first, open and outlined, whatever the filters`, `clicking the same quest in the graph opens its row again`, `a gate leaves the list alone`, `an empty spot takes the graph's section away but not the map's`, `a quest from the map is chosen in the graph too`, `choosing renders only the rows whose outline changes`, `the choice survives a visit to another tab`, `without quests there is no graph`.
- [x] **Step 2:** FAIL. **Step 3:** implement; `onOpen` is stable between renders and part of the row's comparison. **Step 4:** own tests, tsc, eslint, stylelint pass. **Step 5:** controller commits `feat(desktop): the quest graph and the list show each other's quests`.

### Task 6: In the real window, then finish (controller)

- [x] Build the probe app (own identifier, private data), copy a progress with marks into its folder, and check with screenshots: the whole graph on opening, against the mockup; a click on a quest in the list, in the graph and from a pin's popup; a gate; an empty spot; Show all; wheel, drag, − and +; tooltip at the edges; dragging the handle; a window of 800 × 600; going to the map and back; closing and opening; a restart.
- [x] Time it: tab opened to list shown, with and without the graph; graph painted within 0.5 s after the list; first glide after a start without a freeze; memory with the graph open.
- [x] `grep` the website's build for `cytoscape`: none. Outside `src/desktop` and `docs` only `package.json` and `pnpm-lock.yaml` differ.
- [x] Update the design with what changed, run every check, whole-stage review, one fix wave, push.
