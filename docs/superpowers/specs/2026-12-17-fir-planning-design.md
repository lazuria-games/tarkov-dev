# FIR items: planning by origin, category rules and filters

Date: 2026-12-17 · Status: reviewed, awaiting the player's approval · Branch `feat/desktop-companion`

Builds on `2026-12-12-desktop-round-2-design.md` (Stage 1: FIR items by category or own category). Its
goals, non-goals and anti-goals still hold.

## Intent

The FIR page groups items by handbook category or by the player's own categories ("My categories"), but
there are too many handbook categories, and putting items in My categories means opening every item.
The player wants to **plan what to collect now and what later**: build focus groups in bulk from where
an item's need comes from (a trader, a quest, a hideout station or level) and from handbook categories,
see items by that origin, hide what they don't care about, and drop quests the data still lists but that
no longer matter to them.

## Goals

- Group by **Origin**: where each need comes from.
- Fill My categories in bulk with **rules** that keep themselves up to date.
- See the items still without a My category broken down, to plan the next categories.
- Hide items by handbook category or My category.
- Leave out quests the player says they don't need, on this page only.
- Go from a quest in the FIR list to that quest on the Quests page, graph open.

## Non-goals

- Counting only part of an item in a My category. A row in a My category always shows the whole item
  (decided by the player: the GPU needed 1 by a Mechanic quest and 2 by Hideout level 3 shows 3 in an
  "END GAME" category whose rule is Hideout level 3).
- Per-item exceptions to a rule ("this item stays out of END GAME"). Can be added on top later.
- Ignoring hideout levels. Only quests can be ignored.
- Ordering My categories by hand. They stay A→Z.

## Anti-goals

- Ignoring a quest for FIR must never change its state, the graph, the map pins or the Quests page.
- Adding, changing or deleting a rule must never touch the categories the player ticked by hand.
- No row may vanish without a visible reason: a hidden row is hidden by a filter the page shows as on,
  or by an ignored quest the page's count line mentions.

## Approaches considered

| | How rules become categories | Trade-off |
|---|---|---|
| **A. Live rules (picked)** | Each My category keeps its rules; who belongs is worked out every time the page renders, on top of the hand-ticked items. | Follows new data, new needs and built stations by itself. A rule-made category can't be unticked on a single row: the rule is changed instead. |
| B. One-off bulk assign | A rule is applied once and writes ordinary hand ticks. | Simplest, and every tick can be undone per row, but it goes stale and undoing needs another bulk action. |
| C. A + per-item exceptions | Live rules, plus "keep this item out" per row. | Full control, but one more thing to store and explain. Can be built on A later. |

The player picked **A** on 2026-12-17: the point is planning in blocks, and live rules keep the blocks
right as the hideout and quests move on.

## What the player sees

### Controls

```
[Search      ] [x] Show non-FIR items   Group by [Origin ▾]   [Filter (2) ▾]   Manage categories
```

- **Group by** offers **Category**, **My category** and **Origin**. **None** goes away; a saved "none"
  reads as "category".
- With **My category**, a second select appears: **Split "No category" by** [Category | Origin].
- **Filter** shows how many filters are on. See Filter below.

### Origin grouping

Top-level sections are each trader that has a quest needing items (A→Z), then **Hideout** last.

```
▾ Mechanic                         12 still needed
   ▾ Gunsmith - Part 1 ↗            1 still needed
       [icon] AK-74N                         0 / 1
▾ Hideout                          40 still needed
   ▾ Lavatory                       6 still needed
      ▾ Level 3                     6 still needed
          [icon] Graphics card               0 / 2
```

- Trader → Quest. Hideout → Station → Level. Levels already built don't appear (as today).
- A row under an origin shows **that origin's count only**, and its details list only that origin, so
  editing the owned count there edits that origin's counter. The same item appears under every origin
  that needs it. (Different from My category, where rows are whole: under a quest that needs 1, "3"
  would mislead.)
- **Membership of a per-origin row** (decided by the player 2026-12-17): rules on a Trader, Quest,
  Station or Station level are judged on **that origin only**. Hand ticks and Handbook category rules
  belong to the item, so they apply to every origin of it. Example: the GPU is in END GAME only through
  a rule on Lavatory level 3; with END GAME hidden it disappears from Hideout › Lavatory › Level 3 but
  stays under Mechanic › Gunsmith - Part 1, and its chips there don't show END GAME. Filters and chips
  in the Origin grouping use this; every other grouping uses the whole item.
- "Still needed" of a section counts the rows below it still short, as today.
- The quest section header has a small ↗ button that opens the quest (see Opening a quest).

### My category grouping

- As today: one section per My category (A→Z), a row in every category it belongs to, then
  **No category**.
- **No category** has subsections, by Category or by Origin as the second select says. With Origin, its
  rows are split per origin like the Origin grouping; with Category, they are whole rows grouped like
  the Category grouping. Which rows are in "No category" is decided on the whole item either way.
- A row belongs to a My category if the player ticked it by hand **or** a rule of that category matches
  it. Hand ticks and rules add up; a row is in "No category" only if neither puts it anywhere.

### Rule-made chips

- On a row, a category that came from a rule shows as an outlined chip; a hand-ticked one as today. If
  both apply, it shows as hand-ticked.
- Hovering an outlined chip says which rule put it there, e.g. "Rule: Hideout · Lavatory level 3".
- In the category picker of a row, rule-made categories show ticked and disabled, with the same hint.
  The player changes them in Manage categories.

### Manage categories

The existing dialog (create, rename, delete) gains, under each category, its **rules**:

```
END GAME                                         [Rename] [Delete]
  Includes:  (Trader: Jaeger ×) (Station level: Lavatory 3 ×) (Quest: Collector ×)
             (Handbook: Barter items ×)                        [+ Add]
```

- **+ Add** picks a kind — Handbook category, Trader, Quest, Station, Station level — and then one entry
  from a searchable list of what the data has.
- Rules attach where hand ticks attach (`labelTarget`): to the item, so an item's FIR and non-FIR rows
  share the same rule-made categories, worked out from the sources of all the item's rows together;
  an any-of row on its own key. *(Builder's call, settled in review.)*
- A category's rules are a list of **includes**; an item matches the category if **any** include matches:
  - **Handbook category**: any of the row's items is in that category or one of its subcategories
    (handbook categories nest).
  - **Trader**: any of the row's remaining sources is a quest of that trader.
  - **Quest**: any of the row's remaining sources is that quest.
  - **Station**: any remaining source is any level of that station.
  - **Station level**: any remaining source is that level of that station.
  "Remaining sources" are those left after built levels and ignored quests drop out. A row whose
  matching source is gone leaves the category by itself.
- An include whose target no longer exists in the data shows as "Unknown (…)", matches nothing, and
  can be removed.
- Deleting a category deletes its rules.

A second part of the dialog lists **Ignored quests**, each with **Restore**.

### Ignoring a quest

- In a row's details, each quest source has an **Ignore quest** action (with the quest's name on it).
- An ignored quest's needs drop out of the FIR page everywhere: counts, rows, Origin sections, rule
  matching. A row left with no sources disappears.
- The owned counts stored for that quest stay, so Restore brings them back.
- Only this page: the quest's state, the Quests page, the graph and the map are untouched.
- While any quest is ignored, the count line says so: "N items still needed · K quests ignored", and
  "K quests ignored" opens Manage categories at that list. Ignored quests are not filters: they don't
  count on the Filter button or in "M hidden". *(Builder's call, settled in review.)*

### Filter

A menu listing handbook categories (top-level ones, with their subcategories under them), My
categories and "No category", each with a checkbox **Hide**.

- A row is hidden if any of its items is in a hidden handbook category (or a subcategory of one), or it
  belongs to a hidden My category (hand or rule), or it has no My category and "No category" is hidden.
- The button shows the count of filters on; the item count line says "N items still needed · M hidden".
- Search still runs on what's left.

### Opening a quest

- In a row's details, each quest source's name is a link; in the Origin grouping, the quest section
  header has ↗.
- It goes to the Quests page with that quest chosen in the graph and on top of the list, the way the
  map's "open quest" already does, and opens the graph if it was closed. The block on top reads "From
  FIR items" instead of "From the map".

## Constraints

- The labels code (`src/desktop/labels`) and `ManageLabelsDialog` are shared with quest groups. Rules and
  ignored quests are FIR-only; they must not appear in the quest groups dialog.
- Everything the player sets is saved in the progress file and read back through the sanitizers
  (`fir/sanitize.ts`, `views/sanitize.ts`), each field falling back on its own when malformed. Older
  progress files must load unchanged.
- The page already renders hundreds of rows lazily (`LazyRow`). Rule matching and the Origin split run
  in memoized pure functions, not per row render; ticking a category or typing an owned count must not
  re-run them more than today's grouping does.
- Sources must carry ids, not only labels: quest id and trader id for quest needs, station id and level
  for hideout needs.
- Tests first (vitest), as in the rest of `src/desktop`.

## What is saved

- In the FIR data (progress file): the rules per My category, and the ignored quest ids.
- In the views (progress file): group by (now with "origin"), the "No category" split, the hidden filter
  entries, and collapsed sections (with keys for nested sections).

## Left to the builder

- Data shapes, action names, and how nested section keys are spelled.
- Whether `ManageLabelsDialog` gets an extension point or the FIR page gets its own dialog around it.
- How the "open quest" navigation is generalized so it can say where it came from.
- Look of outlined chips, the Filter menu and the ↗ button, within the page's existing style.
- How rule-made memberships are cached.
