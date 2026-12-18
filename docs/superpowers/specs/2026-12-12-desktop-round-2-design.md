# Desktop companion, round 2: design

Date: 2026-12-12 · Status: roadmap and Stages 1 to 3 approved by the player 2026-12-12, Stage 4 on 2026-12-13; Stage 5 approved 2026-12-13 · Branch `feat/desktop-companion`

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

## Stage 3: notes and photos

### Goals

- Open a quest's page on the official wiki from the Quests tab.
- Keep markdown notes on a quest.
- Keep photos on a quest, on its objectives and on any pin of the map, pasted with Ctrl+V or given by address.
- See a pin's photo by pointing at the pin.
- Take everything to another computer in one file.

### Non-goals

- Notes or captions on pins and photos, photo editing, moving a photo to another pin.
- Own pins (Stage 5). They will use the photos made here.
- Adding photos from the map panel. It stays a short list.
- Reading the game's Screenshots folder. Its images are still never opened.
- Any change to the website's map, as in Stage 2.

### What was checked (2026-12-12)

- All 502 quests have a `wikiLink`.
- Photos on the wiki's image server load and can be copied from `http://localhost:1420`: 0.26 to 0.52 MB each,
  served as WebP. The same works in the app's own window (`http://tauri.localhost`).
- A thumbnail's address on the wiki is the full photo's plus `/scale-to-width-down/<n>`.
- Spawns, containers, loose loot, stationary guns and BTR stops have no id. Extracts, locks and switches
  have one, but it differs between variants of a map (Factory and Night Factory), while their positions match.
- Transits, stationary guns, BTR stops and the extracts without a switch or a required item have no popup today.

### Approaches considered

| | How | Trade-off |
|---|---|---|
| **A. A folder of the app (chosen)** | One file per photo; the export is a `.zip` with the progress and the photos | The progress file stays small; needs a new export format |
| B. Inside `progress.json` | Photos as text in the file | Still one file, but about 25 MB written again after every click with 50 photos |
| C. A folder, not exported | As A, with today's export | Simplest; the photos are lost with the computer |

### Quests tab

```
▾ ★ Shooting Cans          Accepted · log      [Wiki ↗]
  ☐ Locate the weapon…     📍 Ground Zero    [+ Photo]
     [photo] [photo]
  Notes                                        [Edit]
     Bring the **key** from the room…
  Photos   [photo] [photo]                   [+ Photo]
```

- **Wiki ↗** opens the quest's page in the player's own browser. It doesn't open or close the row.
- **Notes:** "Add note" when empty, otherwise the formatted text and "Edit". Editing is a plain text box with
  "Done". What is typed is saved as it is typed, so closing the row loses nothing. An emptied note is removed.
- **Markdown:** headings, lists, checklists (read-only), tables, bold, links, code, and images by address. HTML is
  shown as plain text. Links open in the browser and only `http` and `https` ones work.

### Adding and seeing photos

- **+ Photo** opens a one-line field in place, already focused: "Paste an image or its address". Pasting an image
  adds it at once. An address is added when pasted, or with Enter. Esc closes the field. It stays open after a photo,
  so several can follow.
- While a photo is being added its place shows "Adding…". A failure keeps the field open with the reason: "This
  address is not an image. On the wiki, open the photo and copy the image's address.", or "The photo could not be
  saved: …".
- Photos show as thumbnails. A click shows the photo large over the app, with arrows between the photos of that
  place; Esc or a click outside closes it.
- Each thumbnail has "Remove photo". The photo goes at once and "Photo removed" with Undo shows for 6 seconds.

### Photos on the map

```
Shooting Cans
- Locate the weapon…
☐ Done
[photo] [photo]   [+ Photo]
```

- **Every pin takes photos**, including the ones without a popup today: transits, stationary guns, BTR stops and
  simple extracts get a small one with their name and the photos. What a click did before (an outline that stays)
  still happens. The player's own arrow and the place names on the map aren't pins.
- **Pointing at a pin** shows its first photo beside it, up to 320 px wide, with "+2" when there are more. Not while that
  pin's popup is open.
- Pins with photos have a light blue ring, so the player knows where to point. The ring also shows on pins gone to with 📍.
- **Quest pins:** a photo added in a pin's popup belongs to that pin: the objective may have twelve others. It also shows
  under the objective in the Quests tab. A photo added there shows on every pin of the objective.
- Adding or removing a photo keeps the popup open and the map where it is.

### What a photo belongs to

| Place | Recognized by |
|---|---|
| A quest | quest id |
| An objective | objective id |
| One pin of an objective | objective id, map and position |
| Any other pin | map, kind of pin and position |

- Two positions within 5 cm on each axis are the same one. Variants count as one map, so a photo from Factory shows on
  Night Factory when the pin stands in the same spot. Their transits don't (1 to 1.4 m apart, Ground Zero's 6.8 m).
- The kinds are spawn, container, loose loot, stationary gun, BTR stop, transit, extract (one kind per faction), lock, switch
  and hazard. Pins of the same kind on the very same spot share their photos: they can't be told apart on the map either.
- When a pin is no longer in the game's data, its photos move to **Settings → Photos without a place (N)**, with the name
  the place had, to look at or remove. They return by themselves if the place comes back. A photo of one objective's lost
  pin isn't in that list: it still shows under the objective. The same goes for quests and objectives that are gone. Nothing
  counts as gone while the data hasn't loaded.

### Keeping the photos

- Files go to `photos` in the app's data folder, next to `progress.json`. Never to a game folder.
- A photo is saved as WebP, at most 2560 px on its longest side. A smaller WebP keeps its own bytes. An animation
  keeps its first frame. Anything over 50 MB is refused.
- A photo given by address is copied to the folder. A wiki thumbnail's address is turned into the full photo's. When the site
  shows the image but doesn't let it be copied, the app keeps the address alone and marks the photo "online only".
- The file is written before the photo is listed, so the progress never names a file that isn't there.
- Removing a photo takes it off the list. The files that neither `progress.json` nor `progress.json.bak` lists are deleted
  when the app starts, and only when the progress could be read.
- A photo whose file is missing shows "Photo not found" and can be removed.
- While `progress.json` couldn't be read, nothing is saved, so "+ Photo" is off and says why.
- When the clipboard has both an image and text, as after "Copy image" in a browser, the image is used.

### Progress file, export and import

- The progress file goes to version 5, with two new parts: the notes by quest, and the list of photos (id, place,
  the place's name, the address when it came from one, when it was added). A file without them has none.
- The first time, the version 4 file is kept as `progress.v4.json`. The Stage 2 app refuses a version 5 file and
  saves nothing over it.
- **Export** writes `tarkov-companion-progress-YYYY-MM-DD.zip` to Downloads: `progress.json` plus `photos/`. It never
  overwrites, as today. A missing photo file doesn't stop it; the message says how many were missing.
- **Import** takes the `.zip` and the older `.json` files. As today, it says what the file has, now with notes and photos,
  and exports a backup first. A `.json` brings no photos, and the message says so.
- From a `.zip` only `progress.json` and photos with the app's own names are read; anything else in it is ignored. The photos are
  in place before the progress is replaced. If any step fails, nothing is replaced.

### New components

- `react-markdown` with `remark-gfm` (MIT): shows the notes. Chosen over `marked`, which needs a second library to be safe.
- `tauri-plugin-opener`: opens the browser, `http` and `https` addresses only.
- `tauri-plugin-dialog`: the window to pick the file to import, opened by Rust. The page can't call it.
- The Rust `zip` crate: writes and reads the export.

All of them are used by the app alone and must not end up in the website's build.

### Limits for the builder

- The window may read image files from the `photos` folder only.
- Commands that take a photo's name accept the app's own names only, never a path.
- The app asks only the site of the address given, without telling it which page asked.
- The map page draws everything again when its `companion` object or the quests change, which closes the popup. Photos
  must reach the map some other way.
- Notes and photos must not slow the lists: rows still render only when their own quest changes.

### Calls made by the builder (correct if wrong)

- The blue ring on pins with photos, "online only", "Photos without a place" and `progress.v4.json`.
- A photo added on one pin of an objective shows on that pin only, not on all of them.
- Photos keep the order they were added in.
- Full screen shows the popups and the photo beside the pin, but not the large view or the Undo message.

### Settled while building (2026-12-13)

- **Same spot:** the game's data puts the same extract, lock or gun of two variants up to 1 cm apart, and spawns up to 5 cm. No
  two pins of one kind are that close by chance.
- **Import reads from the disk.** A file that goes through the page passes to Rust 1 KB at a time, and from some 200 MB on the app
  hung for good. So Rust asks for the file and reads it. Photos one by one are small enough (46 ms for 2 MB).
- **A photo that arrives while a progress is being replaced** (a slow address, or Undo) is kept in the new one, as the backup was
  already written without it. Log events are kept too, as they always were.
- Replace waits until the photo files were cleaned at the start of the app, or that could delete the photos brought in.
- While typing a note, the file is saved at most 2 seconds after a change.
- **Closing the app** writes the last change first. The window waits for it for 2 seconds at most.
- **One copy of the app at a time** (`tauri-plugin-single-instance`): starting it again brings the open window to the front. Two copies
  wrote over each other's progress, and the photos of one would then be deleted as unlisted.
- `progress.json` is on the disk before it replaces the old one, so a power cut leaves the old or the new file, never an empty one.
- Thumbnails are the full photos. 87 large ones on screen at once took some 500 MB and no noticeable time. Small copies would be the way if
  that ever matters.
- Photos of a pin under another pin can't be pointed at until the map is zoomed in.
- A photo shown by address only may send that site's own cookies. The app has no logins, so there are none worth protecting.
- **Known limit:** the page draws its pins again after a tick, a star or new data, which closes an open popup. An address typed but not
  added is lost then; a photo on its way is not.

## Stage 4: quest graph

Status: approved by the player and built 2026-12-13. Mockup with the real quests and an invented progress:
`2026-12-13-quest-graph-mockup.png`.

### Goals

- See every quest at once, what each one needs and what it unlocks, and move around freely.
- Click a quest in the list: the graph shows it among its neighbours. Click it in the graph: the list shows it.
- Keep the graph out of the way when it isn't wanted.

### Non-goals

- Changing progress from the graph. Clicking a quest brings its row, which has all the controls.
- Moving boxes by hand, or saving a picture of the graph.
- Counting progress towards a gate (see Gates).
- Filtering the graph. The list's filters and search act on the list only.

### Approaches considered

| | How | Trade-off |
|---|---|---|
| **The camera moves in the full graph (chosen by the player)** | One picture; a click zooms in on a quest and dims the rest | The whole is always there; far neighbours may need a drag or a zoom out |
| The graph changes | A click draws only the quest and two steps each way | Always readable; the player loses sight of the whole |

Measured on the earlier layout: for 2 of 3 quests with links, everything up to two steps away fits on the screen at a readable size.

Drawing uses **cytoscape** (MIT, no dependencies), as the earlier graph did.

### The page

```
▾ Quest graph                                      [−] [+] [Show all]
┌────────────────────────────────────────────────────────────────────┐
│ Prapor      ▭ ▭ ─ ▭ ─ ⬡ ─ ▭                                        │
│ Therapist   ▭ ─ ▭ ─ ▭                                              │
└────────────────────────────────────────────────────────────────────┘
  ■ Locked ■ Available ■ Accepted ■ Ready ■ Turned in ■ Failed   ⬡ … 
═══════════════════════════ drag to resize ═══════════════════════════
Group by [Map ▾]  State [Active ▾] …          (filters and list scroll)
▾ From the graph (1)
```

- **The graph sits above the filters and the list**, and stays while they scroll. Its lower edge can be dragged, or moved with the arrow
  keys. It opens 400 px high. Graph and list each keep at least 160 px.
- Its header opens and closes it like the other sections. The app remembers the height and whether it is open. Both go in the saved
  progress, beside the quest view; a file without them opens with the defaults, so the file version stays at 5.
- **The place is kept while the app is open:** going to the map and back finds the same zoom and the same quest chosen. After a restart
  the graph shows everything again.

### What it shows

- **One band per trader**, in the game's order, later traders last. Trader names keep their size at any zoom and stay in sight.
- **Left to right is progress:** a quest is always to the right of what it needs.
- **All quests of the player's faction**, as in the list (480 today), whatever the filters say.
- **Each box** has the quest's name, its trader's color on the border and its state as its fill, with the same states as the list. Zoomed
  out, the names are too small to read and only colors show. ★ marks tracked quests, ✓ the ones turned in.
- **Lines** go from what is needed to what it unlocks: solid for "complete", dotted where accepting is enough, red and dashed for "must
  have failed". Where completing is one of several ways, the line is solid.
- **Pointing at a quest** shows its full name, trader and state, and what else the data says it needs: player level, trader loyalty or
  reputation, or talking to a trader. The app doesn't know the player's level or loyalty, so "Available" ignores them, as in the list.

### Gates

tarkov.dev links few quests to each other: 222 links, and 243 of 502 quests with none. What is missing is "complete N quests of this
trader at this loyalty level", which 168 quests need. Each such condition is a **gate**: a hexagon, "3 quests · LL2", with lines to the
quests it opens. With gates, about 90 of a faction's quests have no line; they stand at the start of their trader's band.

- The condition and its number come from json.tarkov.dev (`otherRequirements`, type `globalVariable`). **The loyalty level doesn't: it comes
  from the wiki** and goes in a small table in the code, one line per counter (27). A counter the table doesn't know reads "3 quests".
- A gate doesn't say how many are done. Which quests count is only a guess from the wiki, not confirmed in the game.
- Gates of a trader stand in the order of their loyalty level and number, without lines between them.
- Clicking a gate lights it and the quests it opens. The list stays as it is.

### Choosing a quest

- **From the list:** opening a quest's row moves the graph to it. Stars, labels and other controls in the row don't, nor does closing it.
  If the graph is closed it stays closed, and shows that quest when opened.
- **From the graph:** the quest appears open and outlined in a section on top of the list, "From the graph", and the list scrolls to the
  top, or further when the section doesn't fit below the filters. This works as "From the map" does, so a filter never hides it. There is one such section: the latest click wins.
- **From the map:** a quest's name clicked in a pin's popup also moves the graph.
- **In the graph** the quest gets a white border. Everything it needs, back to the start, and everything it leads to stays bright with its
  lines; the rest is dimmed.
- **The camera** shows the quest and what is up to two steps away. If that doesn't fit at a readable size (70%), it centers on the quest at
  that size. It glides there in a third of a second, or jumps if Windows is set to show no animations.
- **Show all** clears the choice and shows every quest. A click on an empty spot clears the choice and leaves the camera. Both take the
  "From the graph" section away.
- Drag to move, wheel to zoom, or − and +. The second click of a double click does nothing.

### How it fits

- `src/desktop/quests/graph/`: one file works out nodes, lines and gates from the loaded quests, one the positions, both without any
  drawing, so they are tested on their own; one component draws with cytoscape and is loaded only when the graph is open.
- Positions are worked out in the app from today's data, not stored: new quests show up by themselves.
- A new state, star or tick only repaints boxes. The graph is built again only when the quests or the faction change, and then it keeps
  the camera and the chosen quest.

### Constraints

- The website doesn't change and doesn't get the new library.
- A circle in the data (A needs B, B needs A), a requirement that isn't in the list or an unknown trader must not hang or break the page.
- The Quests tab without the graph must work if the graph fails: the graph then shows a message in its place.
- Opening the tab must not become noticeably slower. The graph draws after the list, aim for under half a second.
- The graph is a picture for the mouse. With the keyboard, the list has everything except the lines.

### Calls made by the builder (correct if wrong)

- The graph is above the list and not beside it: rows need the width for names, labels and badges.
- Four boxes at most on top of each other in a band, then the next column: the shape that best fits a wide, low area.
- The filters don't touch the graph.

## Stage 5: own pins and drawings

Status: option A chosen and this text approved by the player 2026-12-13, built 2026-12-14. Mockups over the real map:
`2026-12-13-own-pins-mockup-edit.png` and `2026-12-13-own-pins-mockup-saved.png`.

### Goals

- Mark on the map what tarkov.dev doesn't show: a spawn found in a raid, a route, a dangerous area.
- Own pins behave like the map's: they belong to a group, can be turned off there, and take photos.
- A pin can have a line, an area or a circle, and how it looks is the player's choice.

### Non-goals

- Changing or moving the map's own pins.
- Own groups beyond "Customized", several shapes on one pin, text written on the map.
- Own pins in the map's search box. The panel lists them.
- Sharing pins with others. The export carries them with the rest of the progress.

### Approaches considered

| | How | Trade-off |
|---|---|---|
| **A. Edit in the panel (chosen)** | The panel shows the pin's fields; the map shows every change at once | The whole drawing stays in view; the quests are out of sight until the pin is saved |
| B. Edit in a popup on the pin | The fields open where the player clicked | Quickest for a plain pin; the popup covers what is being drawn |
| C. Toolbar on the map | Buttons for pin, line, area and circle, always there | Best for drawing a lot; takes map space, and name and group still need a place |

### Making a pin

- **"+ New pin"** in the panel, then a click on the map; Esc gives up. Or a right-click on the map: "new pin here" at once.
- The panel then shows the fields instead of its sections. A hidden panel opens for it and hides again afterwards.
- **Fields:** name, icon, group, floor, color, shape, and for a shape its line width, opacity and, if it is closed, whether it is filled.
- **Save** keeps it, **Cancel** (or Esc) drops the changes. Without a name it is called "Pin". When editing a saved pin there is also **Delete**.
- While editing, the pin can be dragged to another place.
- Going to another map or tab, also when a raid starts, keeps the unsaved pin: it is there when the player comes back to that map.
  Closing the app drops it.

### Icon, group and floor

- **Icons:** the map's own (spawns, containers, loot, extracts, keys, hazards and so on) and about a dozen plain signs (flag, star, warning,
  question mark and the like) in the pin's color. A ring in that color tells an own pin from the map's.
- **Groups:** the ones in Layers: Extracts, Hazards, Landmarks, Loose Loot, Lootable Items, Spawns, Tasks and Usable. Without a choice it
  goes to **Customized**, last in the list.
- Each group with own pins on this map gets a row **"My pins"**, which turns them off apart from the rest. The group's checkbox turns
  them off with everything else. The app remembers it, as for the other rows.
- **Floor:** the one shown when the pin is made, and it can be changed. With another floor shown the pin and its shape fade, as the map's do.

### Shapes

- **Line:** starts at the pin, then one click per point. **Area:** one click per corner. A double click or Enter ends either; Backspace
  takes the last point back. **Circle:** around the pin, with a handle on its edge; the panel shows the radius in meters.
- Afterwards: drag a square to move a point, drag the dot between two to add one, right-click a square to remove it. Dragging the shape
  moves it with its pin.
- While points are being placed, the map's pins don't react to clicks. Wheel and drag still move the map.
- **Color:** eight ready ones or any other, for the ring, the plain sign and the shape. **Line width** 1 to 12 px, the same at any zoom.
  **Opacity** 10 to 100% for the whole shape. **Fill** on or off for areas and circles; the fill is always fainter than the edge, so that the map
  shows through.

### Afterwards

- The panel has a section **"My pins"** between the quests and the layers: "+ New pin" and this map's own pins, A→Z. A click goes to the pin
  and opens its popup; ✎ edits it.
- Pointing at a pin shows its name and its first photo. Clicking the pin or its shape opens a popup with name, group, photos and Edit.
- **Delete** shows "Pin deleted" with Undo for 6 seconds. Its photos aren't deleted: they go to "Photos without a place" in Settings.
- Variants of a map (Factory and Night Factory, Ground Zero and 21+, The Lab and its variants) share their pins.

### How it fits

- New folder `src/desktop/pins/`: the data and its checks, one file that draws saved pins, one that edits a shape, and the panel's parts.
  The map page isn't changed: everything goes through the map it already hands over.
- Pins are saved in `progress.json` in a new part, `pins`. An older app would lose them when saving, so the file becomes version 6, with a
  copy of the version 5 file kept beside it, as before. Export and import carry them.
- Positions are the game's coordinates, like those of every other pin.
- No new library. The ready ones (leaflet-draw, geoman) bring their own toolbars, or prepare every one of the map's thousands of pins for
  editing. What is needed here is points that can be dragged.

### Constraints

- The map page takes whole groups away and draws them again when tarkov.dev's data is refreshed (every 10 minutes). Own pins must come back,
  in their rows, and a pin being edited must not notice.
- A pin in the saved file with something wrong in it is left out or repaired, never a reason to lose the rest.
- A floor that a map no longer has counts as the main one.
- Hundreds of own pins must not make the map slower.

### Calls made by the builder (correct if wrong)

- "Transparency of everything" is one slider for edge and fill. The pin itself stays solid, or it would be hard to find.
- One shape per pin. For a route with an area, make two pins.
- In full screen, pins are seen but not made: the panel isn't there.
