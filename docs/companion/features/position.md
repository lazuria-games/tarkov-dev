# Position from screenshots

Take a screenshot in the raid and the map shows where you are and where you are looking.

## What you see and do

Press the game's screenshot key during a raid. Within about 2 seconds the app shows:

- **an arrow** where you are, pointing where you look;
- **a trail** through the raid's screenshots, from the first to the last, once there are two.

If you were on another tab or map, the app goes to the raid's map. "Player trail" under Layers hides the trail,
and a click on the arrow offers "Clear", which removes the arrow until the next screenshot.

Deleting a screenshot takes its point off the trail.

## Rules that matter

- **Position comes from the file's name.** The game writes it there. The app never opens, changes or deletes the image.
- **Only this raid's screenshots count:** those taken after the raid loaded and before it ended.
- **After the raid, the arrow and the trail stay** so you can look at your route. The next raid clears them.
- **On an unknown map nothing is drawn,** because the app can't tell where the position belongs.
- **The trail isn't saved,** but the screenshots are: if you restart the app and the raid is still in the game's newest session, the
  trail comes back.

## Limits

- It isn't live. The app knows where you were at the last screenshot.
- It needs the raid to be recognized in the logs, so [what stops the raid follow](raid-follow.md) also stops this.
- A screenshot whose name has no position, such as one taken by another program, is only counted in the status strip.
- Deleting all the raid's screenshots deletes the trail.

## In the code

| File | What it does |
|---|---|
| `src/desktop/position/screenshot-follower.ts` | Looks at the folder every 2 seconds |
| `src/desktop/position/screenshot-name.ts` | Position and heading from a file name |
| `src/desktop/position/trail.ts` | Which screenshots belong to the raid (`raidTrail`) |
| `src/desktop/position/use-player-position.ts` | Arrow, trail and going to the map |
| `src/pages/map/index.jsx` | Draws both. The arrow was already the website's; the trail was added |

The name's format is in [game-files.md](../data/game-files.md). All folders: [files-map.md](../files-map.md).

## Tests

`pnpm test src/desktop/position`
