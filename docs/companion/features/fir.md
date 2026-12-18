# FIR items tab

Everything you still have to hand in as found in raid, for quests and for the hideout, and how much of it you already have.

## What you see and do

**Each row is one item,** with how many you have and need, like `1 / 3`. Open it to see what asks for it, quest by quest and
hideout level by hideout level. Type how many you have for each one.

"Hideout", at the top, is where you set the level of each station you have built. The app then only asks for what is left.

**Group the list** in three ways:

| Group by | Sections |
|---|---|
| Category | The game's handbook categories, such as Electronics. Every key is under Keys, and "any of" rows that cross categories are under Mixed |
| My categories | Yours, and "No category" at the end, split by Category or by Origin |
| Origin | Trader, then quest. Then Hideout, station and level |

**Make your own categories** in "Manage categories". An item gets into one in two ways:

- **by hand,** on the item's row;
- **by a rule,** under "Includes": a handbook category, a trader, a quest, a station or a station level. What matches later gets in by
  itself.

**Hide what you don't want to see** with "Filter", by your categories or the handbook's.

**Leave a quest out** with "Ignore quest", inside a row. The line above the list then says how many are ignored. Click it to see them and
restore any.

**Open a quest** by clicking its name inside a row, or the ↗ on its section. It opens at the top of the Quests tab and is
chosen in the graph.

"Show non-FIR items" adds what can be bought or found anywhere.

## Rules that matter

- **FIR and non-FIR are never added together.** With "Show non-FIR items" on, an item needed both ways has two
  rows, and one says "not FIR".
- **What counts as needed:** quests of your faction that aren't turned in or failed, even locked ones, and hideout levels you haven't built.
- **What is left out:** money, ignored quests, and what quests ask you to do with an item other than hand it over, such as planting it.
- **What you have is counted per quest or hideout level,** never as one pile. Two you set aside for a quest don't count for the
  Lavatory.
- **"Any of" rows** are for quests that accept one of several items. They are never joined with other rows.
- **Items you have enough of go to the end** of their section. Under Origin, an item moves only when you have enough for everything that asks
  for it.
- **Marking a station as built also marks what it required,** and the app says which. The Stash is the exception: it never marks anything else, because
  some editions start with a higher one. Lowering a level changes only that station.
- **Ignoring a quest changes nothing outside this tab.** Its state, pins and place in the Quests tab stay the same.
- **An item can't be taken out of a category by hand if a rule put it there.** Point at its chip to see which rule did. Change the rule instead.
- **An item is in as many categories as it fits,** and shows under each. Hiding any one of them hides it.
- **While you search, every section is open.**

### A whole item or one part of it

Under My categories a row is the whole item. Under Origin it is only that quest's or level's part. A made-up example: a
quest asks for one Graphics card and Lavatory level 3 asks for two, and your category END GAME has a rule for Lavatory level 3.

- **My categories:** one row in END GAME, with `0 / 3`. One part matches the rule, so the whole item is in.
- **Origin:** `0 / 1` under the quest and `0 / 2` under the level. Each part is judged alone, so only the second is in END GAME, and
  hiding END GAME hides only the second.

Hand ticks and handbook rules are about the item itself, so they hold for all its parts.

## Limits

- The app doesn't see your stash. You type what you have.
- There is no "everything in this category except that item" rule yet.
- Categories of the handbook come from tarkov.dev. If they don't load, everything is under "Other".

## In the code

| File | What it decides |
|---|---|
| `src/desktop/fir/needs.ts` | What is needed, and how much (`firRows`) |
| `src/desktop/fir/hideout.ts` | Built levels, and what they bring along |
| `src/desktop/fir/categories.ts` | The sections of each grouping (`firLayout`) |
| `src/desktop/fir/origin.ts` | Splitting an item by origin |
| `src/desktop/fir/rules.ts` | Category rules, and what matches them |
| `src/desktop/fir/membership.ts` | Categories of a row, by hand or by rule, and the filter |
| `src/desktop/fir/FirPage.tsx` | The page |

What is saved is in [progress-file.md](../data/progress-file.md). All folders: [files-map.md](../files-map.md).

## Tests

`pnpm test src/desktop/fir`. `src/desktop/fir/membership.test.ts` covers whole items against parts;
`src/desktop/fir/FirPage.real-data.test.tsx` runs the page on data shaped like tarkov.dev's.
