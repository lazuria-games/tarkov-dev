# Desktop companion, round 2: design

Date: 2026-12-12 · Status: roadmap and Stage 1 approved by the player 2026-12-12 · Branch `feat/desktop-companion`

Builds on `2026-12-11-desktop-companion-design.md`. Its goals, non-goals and anti-goals still hold.

## Intent

The app works, but its lists are long and flat. The player said of the Quests tab that grouping by
trader alone is "very disorganized", and of the FIR page that it is "a long disorganized list". Round 2
lets them arrange quests, items and the map their own way, and keep notes, photos and pins of their own.

## Roadmap

Five stages, each usable on its own. Each later stage gets its own section here, approved before its plan.

| Stage | What it brings |
|---|---|
| **1. Organize quests and FIR** | Group by trader, map or own groups; filters; tracked quests; FIR items by category or own category |
| **2. Everyday map** | Sidebar that stays open or hidden; the map's active quests, tracked first; tick an objective from its popup; jump from a quest to its pin |
| **3. Notes and photos** | Wiki link, markdown notes and images (URL or Ctrl+V) on quests; images in pin popups |
| **4. Quest graph** | Collapsible dependency graph, linked both ways with the list |
| **5. Own pins and drawings** | Pins with name, icon and group; lines, polygons and circles with color, width, fill and opacity |

Why this order: stages 2 and 4 use the tracked flag and the grouping; stage 5 uses stage 3's images.

Known for later stages:
- The map can already keep its sidebar open (⚙ on the map → "Don't collapse layers control"). Stage 2
  makes that a visible button.
- Hiding a quest's pins exists twice: the Quests tab (saved progress) and the map's search box
  (`localStorage`). Stage 2 merges them.
- Pasted images don't fit a single JSON export. Stage 3 decides the new export format.
- `Quest Flowchart/site` has a working graph (cytoscape, 502 quests, 60 loyalty gates) whose layout
  rules can be reused. Its loyalty levels come from the wiki, not from json.tarkov.dev.

## Stage 1: organize quests and FIR

### Goals

- See quests by map, by trader or by the player's own groups, with any filter on top of any grouping.
- Mark quests as tracked, and spot their pins on the map at a glance.
- See FIR items by category, or by the player's own categories.
- Keep all of it in the saved progress, the export and the import.

### Non-goals

- Revealing pins through the tracked flag.
- Sharing one set of labels between quests and items.
- Drag and drop, colors for groups, or assigning many quests at once.

### Approaches considered

| | How | Trade-off |
|---|---|---|
| **Labels (chosen)** | A quest or item can have several groups | Fits "Raid night" and "Kappa" at once; a quest is listed once per group |
| Folders | One group per quest or item | No repeats, but each one has a single place |

### Quests tab

```
Group by [Map ▾]  State [Active ▾]  Map [All ▾]  Trader [All ▾]  My group [All ▾]
☐ Tracked only  ☐ FIR deliveries only   Search [_______]   [Manage groups]

▾ ★ Tracked (2)
▾ Customs (6)
   ★ Delivery From the Past   Prapor · Accepted    [Raid night] [+]
   ☆ Golden Swag              Skier · Accepted     [+]
▸ Shoreline (4)
▸ Any map (9)
```

- **Grouping and filters are independent.** Group by Map, Trader, My groups or None. The app remembers
  the grouping, the filters and which sections are closed. It doesn't remember the search text.
- **Maps of a quest:** its own map plus its objectives' maps. A quest is listed under each of them.
  Variants count as one map: Night Factory with Factory, Ground Zero 21+ and the tutorial with Ground
  Zero, The Lab (Dark) with The Lab. Quests without a map go to "Any map", last. Today: 258 quests on
  one map, 88 on several, 156 on none.
- **Filtering by a map or group while grouping by it** shows that section only.
- **Tracked:** a star on each quest. Tracked quests that pass the filters are also listed in a section at
  the top. With "Tracked only" on, that section is left out, since every quest shown is tracked.
- **FIR deliveries only:** quests with at least one found-in-raid hand-in.

### Map

Pins of tracked quests are larger and have a gold ring. The flag only highlights: which pins show is
still decided by the quest's state and the pin overrides.

### FIR page

- Group by Category, My categories or None, in sections that open and close.
- **Category** is the game's flea market category, at its most specific level ("Electronics", "Medical
  supplies", "Info items"). Keys are the exception: their specific level is a map name, so they are all
  under "Keys".
- A delivery that accepts several items goes under their category when they share one, else under "Mixed".
- A category the player gives to an item applies to its FIR and non-FIR rows alike.

### Data

- Tracked quests, groups and item categories are part of the progress file, the export and the import,
  as are the view choices. Files from before this stage load as they are.
- Deleting a group or category only removes the label, never a quest, an item or a count.
- Names are unique, ignoring case.

### Calls made by the builder (correct if wrong)

- The Quests tab starts grouped by map, and the FIR page by category.
- A turned-in quest keeps its star. It has no pins by then, and the "Active" filter leaves it out.
- The progress file moves to version 4. From this build on, the app never overwrites a file it can't read,
  including one from a newer version: it shows a banner and saves nothing. Round 1 builds don't check the
  version: opened on a version 4 file, they drop the stars and groups. Don't run one again.
- While the search has text, every section shows open; the saved open or closed state comes back after.
- Rows mount when they come near the visible area: the full list has 742 rows when grouped by map.
- An error in one tab doesn't take down the others, log following or saving.
