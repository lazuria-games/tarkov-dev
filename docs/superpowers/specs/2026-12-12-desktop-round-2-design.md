# Desktop companion, round 2: design

Date: 2026-12-12 · Status: roadmap, Stage 1 and Stage 2 approved by the player 2026-12-12 · Branch `feat/desktop-companion`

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

## Stage 2: everyday map

### Goals

- A panel beside the map that stays open until the player hides it.
- The current map's active quests in one list, tracked first, each one hidden or revealed on its own.
- Mark an objective as done from its pin.
- Go from a quest straight to its pin, and from a pin to its quest.

### Non-goals

- Photos and notes in the popup (Stage 3), own pins (Stage 5).
- Any change to the website's map. The map page gets everything below through one optional prop that only
  the app passes.

### What the data says (checked 2026-12-12)

- 43 of the player's 71 active quests have a pin. On Customs, 9 of 13: the others ask for kills, hand-ins
  or extractions. The list shows all of them.
- 24 objectives of active quests have several pins, and 24 have pins on more than one map.
- All 900 quest pins fall inside the drawn maps.

### Approaches considered

| | How | Trade-off |
|---|---|---|
| **A. Panel beside the map (chosen)** | Quests and layers in one panel, the map takes the rest | Nothing covers the map; it loses about 300 px while the panel is open |
| B. Inside today's layer control | Quests as rows under "Tasks" | Closest to the request; still covers the map and gets very long |
| C. A separate quest window | Layers left, quests right | Smallest change; both cover the map |

### Panel

```
[«]  Quests on Customs (13)       [Show all] [Hide all]
 👁 ☆ Quest with pins                             ▾
      ☐ An objective with a pin             📍
      ☐ An objective without one
 –  ☆ Quest without pins          no pins         ▸
 ─────────────
 Layers   (today's layer control, unchanged)
```

- « hides the panel and » brings it back. It never hides by itself. The choice and the closed sections
  ("Quests", "Layers") are saved with the other view choices.
- **Quests listed:** accepted or ready to turn in, with this map among their maps (variants count as one
  map, as in the Quests tab), plus quests whose pins the player shows by hand. Tracked first, then A→Z.
- **Opened quest:** its objectives on this map and those tied to no map, each with a checkbox, plus
  "N more on other maps". 📍 goes to the pin.
- **Eye:** hides or shows the quest's pins. It writes the same "Pins" choice as the Quests tab. On a quest
  shown by hand, hiding returns it to Automatic, so it leaves the list. No pin on this map: "no pins".
  Every pinned objective ticked: "done".
- **Show all / Hide all** do the same for every quest in the list.
- The search box's "Task Filter" isn't shown in the app, and what it had hidden there counts no more: the
  eye replaces it. The ⚙ option "Don't collapse layers control" goes too.

### Pin popup

- A "Done" checkbox ticks the objective, the same tick as in the Quests tab. The pin goes away and
  "Marked as done" with Undo shows for 6 seconds. All pins of an objective go together: it is one
  objective in the game.
- The quest's name opens the Quests tab with that quest open at the top, in a section "From the map", whatever the
  filters are. (The website's link leads to a page the app doesn't have.)

### From a quest to its pin

- In the Quests tab each objective has one button per map it has pins on: "📍 Customs". Variants share
  one button.
- It opens that map. One pin: centered, popup open. Several: all in view.
- The pins gone to are drawn on top with a pulsing ring, also when hidden, ticked, not accepted or on a layer that
  is off. They go when the map is clicked, the popup is closed, or the player goes elsewhere.

### Calls made by the builder (correct if wrong)

- The panel starts open, 300 px wide.
- The layers stay below the quests; the "Tasks" layers still turn all items or all objectives off.
- Full screen shows the map alone, without the panel.
- The progress file stays at version 4: the panel's choices are new optional fields.
- A quest set to "Show" shows its unticked objectives. Until now it showed the ticked ones too, so a pin
  ticked on the map would have stayed. An objective set to "Show" still shows even when ticked.
- Places close together (several spots in one building) stop one zoom step closer than a single pin, so the
  surroundings stay recognizable.
- A screenshot taken while looking at a pin moves the map to the player and keeps the pin.
- "Marked as done" stays 6 seconds even while the game is in front. It isn't visible in full screen; the tick can
  be taken back in the panel.
