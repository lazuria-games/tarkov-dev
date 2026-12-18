# Quest graph

A drawing of which quest opens which, above the list in the [Quests tab](quests-tab.md). Use it to see what stands between you and
a quest, and what a quest leads to.

## What you see and do

**Reading it:**

- **One band per trader.** Left to right is progress: a quest is to the right of what it needs.
- **A box is a quest.** Its border has the trader's color, its fill the quest's state. ★ is a tracked quest and ✓ one you turned in.
- **A hexagon is a gate:** "complete that many of the trader's quests". `3 quests · LL2` means three quests at loyalty level 2.
- **Lines go from what is needed to what it opens.**

| Line | Meaning |
|---|---|
| Solid | It has to be completed. For a few quests, accepting or failing it also counts |
| Dotted | Accepting it is enough |
| Red and dashed | It must have failed |

**Moving around:** drag to move, use the wheel or the − and + buttons to zoom, and "Show all" to see everything. Point at a quest for its full
name, trader and state, and what else it needs, such as a player level.

**Choosing a quest** works from three places:

- **Click it in the graph:** it opens at the top of the list, under "From the graph".
- **Open its row in the list:** the graph moves to it.
- **Open it from a pin or from the FIR items tab:** both happen. From the FIR items tab, the graph also opens if it was closed.

The chosen quest, everything it needs and everything it leads to stay bright. The rest is dimmed. A click on an empty spot clears the choice.

**Size:** drag the lower edge, or select it and use the up and down arrows. The header opens and closes the graph.

## Rules that matter

- **The graph shows all quests of your faction,** whatever the list's filters say.
- **The camera frames the chosen quest and what is up to two steps away.** If that would be too small to read, it centers on the quest.
- **Choosing a gate** lights it and the quests it opens, and leaves the list alone.
- **The height and whether it is open are remembered** after a restart. The camera and the chosen quest only last until the app closes.
- **If the graph fails, the list still works.** A message takes the graph's place.

## Limits

- The app doesn't know your level or trader loyalty, so an Available quest may still be closed to you in the game.
- A gate doesn't say how many of its quests you have done.
- tarkov.dev doesn't give the loyalty level of a gate. It comes from a list made from the wiki. A gate missing from that list shows only
  the number of quests.
- The graph is for the mouse. With the keyboard, the list has the same quests, but not the lines, the gates or what else a quest needs.

## In the code

| File | What it does |
|---|---|
| `src/desktop/quests/graph/quest-graph.ts` | Quests, gates and lines from the data (`buildQuestGraph`) |
| `src/desktop/quests/graph/graph-layout.ts` | Where each box goes |
| `src/desktop/quests/graph/graph-focus.ts` | What stays bright, and where the camera goes |
| `src/desktop/quests/graph/gate-levels.ts` | Loyalty level of each gate, from the wiki |
| `src/desktop/quests/graph/graph-colors.ts` | Colors, and the order of the traders |
| `src/desktop/quests/graph/GraphPanel.tsx` | Header, legend, height and the failure message |
| `src/desktop/quests/graph/GraphCanvas.tsx` | The drawing, the only file that uses Cytoscape |

A new trader needs a line in `graph-colors.ts`, or it goes last, in gray. A new gate needs a line in `gate-levels.ts`. Positions are computed from
the data each time, never saved. All folders: [files-map.md](../files-map.md).

## Tests

`pnpm test src/desktop/quests/graph`
