# Quest tracker

Knows the state of every quest, mostly on its own, and decides which quest pins show on the map. You see the
result in the Quests tab, on the map and in the FIR items tab.

## What you see and do

Accept a quest in the game and its pins appear on the map. Turn it in and they go away. You don't have to do
anything in the app for that: it reads what the game writes to its logs.

Each quest has a badge with its state and where that state came from, like `Accepted · log`.

| State | Meaning |
|---|---|
| Locked | It still needs something from another quest, or the quest is for the other faction |
| Available | What it asks of other quests is met |
| Accepted | You took it |
| Ready to turn in | You took it and ticked every objective that isn't optional |
| Turned in | Done |
| Failed | It can't be done any more |

| Source | Meaning |
|---|---|
| log | The game's logs said so |
| manual | You said so |
| inferred | The app worked it out from other quests |

You can correct anything by hand:

- **State**, on a quest: Automatic, Not started, Accepted, Turned in or Failed.
- **Checkbox**, on an objective: marks it as done. The game doesn't write this to its logs, so it is always
  up to you.
- **Pins**, on a quest or an objective: Automatic, Show or Hide.

Every time it opens, the app reads all the logs still on the PC, so it also picks up quests done while it was closed. Settings can also import
the progress of the older Quest Viewer.

## Rules that matter

**How a state is decided**, first match wins:

1. The latest of what the logs said and what you said. If both are from the same moment, yours counts. So an old
   correction of yours never blocks a newer event from the game.
2. A quest you accepted or turned in means that the quests it needed done are turned in (inferred), all the way back.
   A state from the logs or from you is never overwritten this way.
3. A quest that fails when another one is turned in becomes failed (inferred) when that happens. If you had
   already accepted it, it stays Accepted: mark it Failed by hand.
4. An accepted quest with every required objective ticked is ready to turn in, whichever rule made it accepted.
5. Everything else is available or locked.

"Not started" undoes what the logs said. "Automatic" removes your correction.

**Which objectives get a pin**, first match wins:

1. The objective's own Pins choice.
2. A ticked objective has no pin.
3. The quest's Pins choice.
4. Automatic: it shows while the quest is accepted or ready to turn in.

Example: you set a quest to Show and tick one of its three objectives. The other two have pins. To see the
third one again without unticking it, set that objective itself to Show.

A Pins choice stays until you go back to Automatic, whatever the logs say later.

## Limits

- "Available" doesn't look at your level or at trader loyalty. The app doesn't know them.
- Objectives are done or not done. "3 of 5 kills" isn't tracked.
- Quests done before the oldest log on the PC are only known by inference, by import or by hand.
- A log event about a quest that tarkov.dev doesn't have is ignored, and counted in the status strip at the top.

## In the code

| File | What it decides |
|---|---|
| `src/desktop/tracker/rules.ts` | A quest's state and its source (`questStatuses`) |
| `src/desktop/tracker/pins.ts` | Which objectives get a pin (`shownObjectiveIds`) |
| `src/desktop/tracker/selectors.ts` | The computed view that the screens read |
| `src/desktop/tracker/trackerSlice.ts` | The actions: events, marks, ticks, pin choices |
| `src/desktop/tracker/import.ts` | Import from Quest Viewer |
| `src/features/quests/index.js` | Website file that hands the chosen pins to the map |

States are computed, never saved. What is saved is in [progress-file.md](../data/progress-file.md), and the log
lines are in [game-files.md](../data/game-files.md). All folders: [files-map.md](../files-map.md).

## Tests

`pnpm test src/desktop/tracker`. The rules above are in `src/desktop/tracker/rules.test.ts` and
`src/desktop/tracker/pins.test.ts`.
