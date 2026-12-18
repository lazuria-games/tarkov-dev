# Status

As of **2026-12-18**. Changes when a stage lands.

## Built

| Stage | Built | Page |
|---|---|---|
| Round 1, stage 1: map of the raid | 2026-12-11 | [map.md](features/map.md), [raid-follow.md](features/raid-follow.md) |
| Round 1, stage 2: quest tracker | 2026-12-11 | [quest-tracker.md](features/quest-tracker.md) |
| Round 1, stage 3: FIR items | 2026-12-11 | [fir.md](features/fir.md) |
| Round 1, stage 4: position from screenshots | 2026-12-12 | [position.md](features/position.md) |
| Round 2, stage 1: organize quests and FIR | 2026-12-12 | [quests-tab.md](features/quests-tab.md), [fir.md](features/fir.md) |
| Round 2, stage 2: everyday map | 2026-12-12 | [map.md](features/map.md) |
| Round 2, stage 3: notes and photos | 2026-12-13 | [notes-photos.md](features/notes-photos.md), [settings-export-import.md](features/settings-export-import.md) |
| Round 2, stage 4: quest graph | 2026-12-13 | [quest-graph.md](features/quest-graph.md) |
| Round 2, stage 5: own pins and drawings | 2026-12-14 | [own-pins.md](features/own-pins.md) |
| Copying an own pin | 2026-12-17 | [own-pins.md](features/own-pins.md) |
| FIR planning: origin, category rules, filter, ignored quests | 2026-12-17 | [fir.md](features/fir.md) |
| These docs | 2026-12-18 | [README.md](README.md) |

## Open

- **The real raid test.** The player still has to use the app through a real raid: quests, map, position, pins.
- **The merge into `custom`.** Everything is on `feat/desktop-companion`. It waits for the raid test.
- **Maps not confirmed yet.** Labs, Ground Zero and Labyrinth may not be recognized in a raid. The first raid on each one tells
  ([raid-follow.md](features/raid-follow.md)). Day Factory, Lighthouse and Woods have one name confirmed of the two.
- **Screenshots in the hideout.** Not checked whether their names carry a position.

## Known limits that cost you something

- Objectives are ticked by hand, because the game doesn't log them ([quest-tracker.md](features/quest-tracker.md)).
- "Available" quests may still need a level or loyalty the app doesn't know ([quest-tracker.md](features/quest-tracker.md)).
- Items you have are typed in, because the app doesn't see your stash ([fir.md](features/fir.md)).
- Your position is only as new as your last screenshot ([position.md](features/position.md)).
- Importing a progress file doesn't merge: it replaces everything but what the logs say ([settings-export-import.md](features/settings-export-import.md)).
- The map draws its pins again after a tick, a star or new data, which closes an open popup.

## Ideas for later

Named in a design, not promised:

- An overlay on top of the game.
- Keeping one item out of a category rule.
