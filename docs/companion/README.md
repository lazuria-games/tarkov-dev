# Tarkov Companion

A desktop app for the second screen while playing Escape from Tarkov in PvE. It shows the raid's map
with the pins that matter right now, follows quests on its own by reading the game's log files, lists
the found-in-raid items worth keeping, shows where you are from your in-game screenshots, and keeps your
own notes, photos, pins and drawings. Quests, map and position update by themselves; objectives
and item counts are yours to mark.

These docs have two readers: the player, and Claude when it works on the code.

## Contents

| Page | What it answers |
|---|---|
| [overview.md](overview.md) | Why the app exists, what it does and what it does not do |
| [architecture.md](architecture.md) | How the parts fit together and how data flows |
| [tech-stack.md](tech-stack.md) | Which technologies it uses, and why |
| [files-map.md](files-map.md) | Where the rules, data, screens and Rust code live |
| [data/progress-file.md](data/progress-file.md) | The saved progress file, photos and export |
| [data/tarkov-api.md](data/tarkov-api.md) | The tarkov.dev data the app reads |
| [data/game-files.md](data/game-files.md) | The game's logs and screenshots the app reads |
| [decisions.md](decisions.md) | Settled decisions and why |
| [upstream-changes.md](upstream-changes.md) | Website files changed for the app |
| [dev-guide.md](dev-guide.md) | Run, test, build, and the gotchas |
| [status.md](status.md) | What is built, what is open, known limits |
| [glossary.md](glossary.md) | What the words mean |

## Features

Each page starts with what you see and do, then the rules and limits. Code and tests come last.

| Page | What it covers |
|---|---|
| [features/map.md](features/map.md) | The Map tab, its panel and the quest pins |
| [features/raid-follow.md](features/raid-follow.md) | Going to the raid's map, and the status strip's messages |
| [features/position.md](features/position.md) | Where you are, from screenshots |
| [features/quest-tracker.md](features/quest-tracker.md) | How a quest's state and its pins are decided |
| [features/quests-tab.md](features/quests-tab.md) | The list: groups, filters, tracked quests |
| [features/quest-graph.md](features/quest-graph.md) | Which quest opens which |
| [features/fir.md](features/fir.md) | What to collect, categories and rules |
| [features/notes-photos.md](features/notes-photos.md) | Notes on quests, photos on quests and pins |
| [features/own-pins.md](features/own-pins.md) | Your own pins and drawings |
| [features/settings-export-import.md](features/settings-export-import.md) | Settings, export, import, **bringing back lost progress** |

## Starting it

- Dev app: `pnpm desktop:dev` (starts the dev server on port 1420 and the app window).
- Installer: `pnpm desktop:build`. The NSIS installer lands in target/release/bundle/nsis/ under
  `src-tauri/` (a build output, not in git).

## History

Each stage was designed and planned before it was built. Designs are in `docs/superpowers/specs/` and
plans in `docs/superpowers/plans/`. These docs describe the app as it is now; the specs say how it got
here.
