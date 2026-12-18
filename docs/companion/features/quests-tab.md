# Quests tab

Every quest of your faction, arranged the way you want, with its objectives, notes and photos. The
[quest graph](quest-graph.md) sits on top of the list.

## What you see and do

**Arrange the list** with the controls above it:

- **Group by:** Map, Trader, My groups or None. Sections open and close with a click.
- **Filters:** State, Map, Trader, My group, "Tracked only" and "FIR deliveries only" (quests that ask for at least
  one found-in-raid item). Any filter works with any grouping.
- **Search** looks at quest names.

**Track a quest** with its star. Those that pass the filters are also listed at the top, under "★ Tracked", and their pins are larger on
the map, with a gold ring.

**Make your own groups**, like "Raid night" or "Kappa". A quest can be in several. Add them on the quest's row,
and rename or delete them in "Manage groups".

**Open a quest** to see:

- its objectives, each with a checkbox and a Pins choice;
- a 📍 button for each map where the objective has pins. It opens that map and takes you to them;
- your notes, in markdown, and photos of the quest or of one objective.

The row itself has "Wiki ↗", which opens the quest's page in your browser, and the State and Pins choices explained in
[quest-tracker.md](quest-tracker.md).

**Come from another place:** a quest you open from a pin, from the FIR items tab or from the graph appears open at the top, in a
section called "From the map", "From FIR items" or "From the graph".

## Rules that matter

- **The list starts on your active quests** (accepted or ready to turn in), grouped by map.
- **A quest with objectives on several maps is listed under each of them.** Quests with no map are under "Any map", at
  the end.
- **Versions of a map count as one:** Night Factory is listed with Factory, for example.
- **A quest in several groups is listed in each.** Filtering by a map or group while grouping by it shows only that section.
- **While you search, every section is open,** so no match stays out of sight. Your open and closed sections come
  back afterwards.
- **A quest that came from another place ignores the filters.** There is only one at a time.
- **Deleting a group never deletes a quest.** Only the group goes.
- **A turned-in quest keeps its star.** The Active filter leaves it out.
- **Remembered after a restart:** grouping, filters and closed sections. The search text isn't.

## In the code

| File | What it does |
|---|---|
| `src/desktop/quests/QuestsPage.tsx` | The page, the section on top and the link with the graph |
| `src/desktop/quests/QuestRow.tsx` | One quest |
| `src/desktop/quests/QuestFilters.tsx` | The controls |
| `src/desktop/quests/quest-list.ts` | Filters and sections (`questSections`) |
| `src/desktop/quests/quest-maps.ts` | The maps of a quest, with versions of a map joined |
| `src/desktop/quests/quest-pins.ts` | What the 📍 buttons point at |
| `src/desktop/labels/labels.ts` | Groups: names, creating, renaming, deleting |

Rows mount only when they come near the visible part (`src/desktop/shell/LazyRow.tsx`), and a row renders again only when its
own quest changes. Keep both when changing a row. All folders: [files-map.md](../files-map.md).

## Tests

`pnpm test src/desktop/quests` and `pnpm test src/desktop/labels`. `src/desktop/quests/quest-sections.test.ts` covers grouping and
filters; `src/desktop/quests/QuestsPage.real-data.test.tsx` runs the page on data shaped like tarkov.dev's.
