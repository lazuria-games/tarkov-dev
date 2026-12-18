# Map tab

The tarkov.dev interactive map, showing only the pins of your quests, with a panel on the left to control them.

## What you see and do

Pick a map from the list in the top bar. During a raid the app picks it for you ([raid-follow.md](raid-follow.md)), and your
screenshots show where you are ([position.md](position.md)).

**The panel** has three sections. The « button hides it.

- **Quests on this map:** your active quests that have something to do here, and any other quest whose pins you show by
  hand. Tracked quests come first, then A to Z.
- **My pins:** your own pins and drawings.
- **Layers:** what else the map shows, such as extracts, spawns and loot.

**On each quest in the panel:**

| Control | What it does |
|---|---|
| Eye | Shows or hides the quest's pins |
| Star | Tracks the quest: its pins get larger, with a gold ring, and stay above the others |
| Name | Opens its objectives on this map, each with a checkbox and a 📍 that takes you to its pins |

"Show all" and "Hide all" do the same as the eyes, for every quest in the list.

**On a pin:** a click opens it. Its quest name takes you to the quest in the Quests tab. Tick "Done" when you finish the
objective, and the pin goes away. "Undo" stays on screen for 6 seconds. Pins can also hold photos.

**Going to a pin:** a 📍 button, here or in the Quests tab, moves the map to the objective's pins and draws them on top of everything. They go
away when you click the map or close their popup.

## Rules that matter

- **The eye, the Pins choice in the Quests tab and "Done" work on the same thing.** The full order of what wins is in
  [quest-tracker.md](quest-tracker.md).
- **A dash instead of an eye** means there is nothing to show or hide: "no pins" when the quest has none on this map, "done" when every
  objective with a pin is ticked.
- **Showing a quest with the eye goes back to Automatic.** Hiding it overrides Automatic until you show it again.
  A quest that was only listed because you showed it leaves the list when you hide it.
- **Versions of a map count as one for the list of quests.** The eye and the 📍 are about the version on screen.
- **Objectives on other maps aren't listed,** only counted: "2 more on other maps".
- **A 📍 also shows pins that are hidden or done.** Looking at them changes nothing.
- **"Undo" also brings back a pin you had set to Show.**

## Limits

- The map only draws maps that tarkov.dev has drawn.
- Some objectives have no known place, so they have no pin.
- The game's pins can't be moved or copied. For a better spot, make your own pin.

## In the code

| File | What it does |
|---|---|
| `src/desktop/map/MapTab.tsx` | The tab: website map, panel, "Done" and "Undo" |
| `src/desktop/map/MapPanel.tsx` | The panel and its sections |
| `src/desktop/map/PanelQuest.tsx` | One quest in the panel |
| `src/desktop/map/map-quests.ts` | Which quests are listed, and what an eye changes (`mapQuestList`, `eyeChanges`) |
| `src/desktop/map/pin-popup.ts` | The quest link and "Done" in popups |
| `src/desktop/map/focus-pins.ts` | The pins you go to |
| `src/desktop/shell/map-defaults.ts` | Website map settings the app sets at every start |
| `src/pages/map/index.jsx` | The website's map, with the app's changes |

The website's map gets a `companion` prop to talk to the app. Read [upstream-changes.md](../upstream-changes.md) before
changing that page. All folders: [files-map.md](../files-map.md).

## Tests

`pnpm test src/desktop/map`
