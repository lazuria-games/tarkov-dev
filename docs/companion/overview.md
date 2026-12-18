# Overview

## Why it exists

The player plays Escape from Tarkov in **PvE** with a second monitor. The Companion lives on that
screen and keeps itself up to date by **reading files the game writes**: its log files (quests accepted
and turned in, the map of the raid being loaded) and its screenshots (where the player stands and which
way they face). The player never alt-tabs to feed it those; only
objectives done and items owned are marked by hand.

All game data (maps, quests, items, hideout, traders) comes from tarkov.dev, through the website code
this repo is a fork of.

## Who these docs are for

- **The player**, who owns the app: what it does and how it stands today.
- **Claude**, when it works on the code: where things live, the rules, and what is already decided.

## What it does

Three tabs, a status strip and a settings dialog:

- **Map** ([map](features/map.md), [raid follow](features/raid-follow.md), [position](features/position.md),
  [own pins](features/own-pins.md)): the interactive map of tarkov.dev, switching on its own to the raid's map. Quest pins of the
  player's active quests, a sidebar with the map's quests (tracked first), ticking an objective from its
  pin, own pins and drawings, photos in pin popups, and the player's position and trail from
  screenshots.
- **Quests** ([list](features/quests-tab.md), [tracker](features/quest-tracker.md), [graph](features/quest-graph.md),
  [notes and photos](features/notes-photos.md)): every quest, grouped by trader, map or the player's own labels, with filters, tracked
  quests, notes (markdown), photos, a wiki link, and a collapsible dependency graph linked both ways
  with the list. Quest state follows the game's logs, and can always be changed by hand.
- **FIR items** ([page](features/fir.md)): the found-in-raid items still needed for quests and the hideout, with how many are set
  aside, grouped by origin or category, with category rules, filters and quests that can be ignored.
- **Settings** ([page](features/settings-export-import.md)): the game logs and screenshots folders (read only), the faction, import from the older
  Quest Viewer and Hideout Viewer tools, and export and import of all progress (photos included).

## What it does not do

- No overlay on top of the game (maybe later; nothing should rule it out).
- No reading of what is inside a screenshot (no OCR).
- PvE only; no TarkovTracker sync.
- No touching the game beyond reading its log and screenshot files: no process or memory access, no
  input, no files written in game folders.
- An installer for this PC only: no auto-update, no code signing.
- Nothing from the old Map Assistant (its maps, pins and notes).
- None of the website's other pages (ammo, barters, traders...).

## Anti-goals

A failure even if the app works:

- A quest or pin state that changes silently. Every state shows where it came from (log, manual,
  inferred).
- Losing the player's marks, counts, notes, photos or pins.
- Counting a non-FIR item toward an FIR need.
- Making upstream merges painful: changes to the website's own files stay few and small
  (see `docs/companion/upstream-changes.md`).

The full first design is `docs/superpowers/specs/2026-12-11-desktop-companion-design.md`; round 2 is
`docs/superpowers/specs/2026-12-12-desktop-round-2-design.md`.
