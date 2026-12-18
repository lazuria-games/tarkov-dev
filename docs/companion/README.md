# Tarkov Companion

A desktop app for the second screen while playing Escape from Tarkov in PvE. It shows the raid's map
with the pins that matter right now, follows quests on its own by reading the game's log files, lists
the found-in-raid items worth keeping, shows where you are from your in-game screenshots, and keeps your
own notes, photos, pins and drawings. You never need to alt-tab to keep it up to date.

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

Coming in phase 2: one page per feature (map, raid follow, quest tracker, quests tab, quest graph, FIR,
notes and photos, own pins, position, settings and export), the status page, and the glossary.

## Starting it

- Dev app: `pnpm desktop:dev` (starts the dev server on port 1420 and the app window).
- Installer: `pnpm desktop:build`. The NSIS installer lands in target/release/bundle/nsis/ under
  `src-tauri/` (a build output, not in git).

## History

Each stage was designed and planned before it was built. Designs are in `docs/superpowers/specs/` and
plans in `docs/superpowers/plans/`. These docs describe the app as it is now; the specs say how it got
here.
