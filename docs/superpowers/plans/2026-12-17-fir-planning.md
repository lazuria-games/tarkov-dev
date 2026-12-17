# FIR Planning (Origin, Category Rules, Filters) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the FIR page the player groups items by origin, fills My categories with live rules, hides items by category, ignores quests for FIR only, and jumps from a quest to the Quests page with the graph open.

**Architecture:** Each FIR source gets a typed `origin` (quest + trader, or station + level). Rules are stored per My category in the FIR data and matched by pure functions into a per-row *membership* (hand ticks + rule hits). One pure function, `firLayout`, turns rows, memberships, the view and the filter into nested sections and counts; the page only renders it. Origin grouping splits a row into one *part* per source (`row.part = source.id`), judged on that source alone.

**Tech Stack:** React 19, Redux Toolkit, MUI, rstest (jsdom). No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-17-fir-planning-design.md`

## Global Constraints

- Everything the player sees is in English. All code, comments and commit messages are in English.
- Only `src/desktop/` and `docs/` change. No new dependency.
- Progress file version becomes **7**. A version 6 file loads unchanged; a saved `groupBy: "none"` reads as `"category"`.
- Ignoring a quest never changes tracker data, the Quests page, the graph or the map.
- Adding, changing or removing a rule never changes `categories.assigned` (hand ticks).
- A row in a My category (and in Category grouping, and for the filter) is the **whole item**; only the Origin grouping and "No category" split by Origin use parts.
- Rule memberships are per `labelTarget` (item id, or the any-of row key): an item's FIR and non-FIR rows share them, matched on the sources of all its rows together.
- Ticking a category or typing an owned count re-renders only that row (existing render-count test in `FirPage.test.tsx` keeps passing).
- Checks: `pnpm exec rstest run src/desktop --pool.maxWorkers=1`, `pnpm exec tsc --noEmit` (no error in `src/desktop`), `pnpm exec eslint src/desktop`, `pnpm exec stylelint "src/desktop/**/*.css"`, `pnpm exec prettier --check src/desktop`. The computer is short of memory: one check at a time; agents run only their own test files.
- Agents never commit: the controller does. Stage explicit paths, never `git add -A`. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Old progress file** (version 6, `groupBy: "none"`, no `rules`/`ignoredQuests`/`split`/`hidden`): loads with defaults, nothing lost. → tests in Task 1 and Task 4.
2. **Rule pointing at something gone** (a quest or station no longer in the data; rules of a deleted category in the file): matches nothing, shows "Unknown (…)", never throws. → tests in Task 2.
3. **One quest needing the same item in two objectives**, grouped by Origin: two parts under that quest, distinct React keys, each edits its own counter. → tests in Task 5.
4. **Ignoring the only quest of a hand-ticked item**: the row disappears; Restore brings it back with its owned count. → test in Task 1.
5. **Search while grouped by Origin**: every nested section is open (locked) and shows only matches. → test in Task 8.

## Running tasks in parallel

- **First:** Task 1. **Wave 1 (parallel, no shared file):** Tasks 2, 4, 6, 7. **Then, one by one:** Task 3, Task 5, Task 8, Task 9 (8 and 9 both edit `FirPage.tsx`). **Last:** Task 10 in the running app.

---

### Task 1: Source origins and ignored quests

**Files:**
- Modify: `src/desktop/fir/types.ts`, `src/desktop/fir/needs.ts`, `src/desktop/fir/firSlice.ts`, `src/desktop/fir/sanitize.ts`, `src/desktop/persistence.ts`
- Test: `src/desktop/fir/needs.test.ts`, `src/desktop/fir/firSlice.test.ts`, `src/desktop/persistence.test.ts`

**Interfaces:**
- Produces (types.ts):
  ```ts
  export type FirOrigin =
      | { kind: "quest"; questId: string; questName: string; traderId: string; traderName: string }
      | { kind: "hideout"; stationId: string; stationName: string; level: number };
  // FirSource gains: origin: FirOrigin   (kind and label stay as they are)
  // FirRow gains:    part?: string        (the source id when the row is one origin's part of an item)
  // FirQuest.trader becomes { id?: string; name?: string }
  // FirData gains:   rules: CategoryRules (from Task 2; until then typed as Record<string, unknown[]>)
  //                  ignoredQuests: string[]
  ```
  `emptyFirData` gets `rules: {}`, `ignoredQuests: []`.
- Produces (firSlice): `questIgnored(questId: string)`, `questRestored(questId: string)`.
- Produces (needs.ts): `firRows` input `fir: Pick<FirData, "built" | "owned" | "showNonFir" | "ignoredQuests">`.
- Missing trader id → `traderId: ""`, `traderName: "Unknown trader"`.

- [ ] **Step 1: Write failing tests** in `needs.test.ts`
  - `"quest sources carry their quest and trader"`: with quest A (`trader: { id: "t-prapor", name: "Prapor" }`), the source of `o1` has `origin` `{ kind: "quest", questId: "A", questName: "A name", traderId: "t-prapor", traderName: "Prapor" }`.
  - `"hideout sources carry their station and level"`: a station `{ id: "lav", name: "Lavatory" }` level 2 requirement gives `origin` `{ kind: "hideout", stationId: "lav", stationName: "Lavatory", level: 2 }`.
  - `"an ignored quest's needs drop out"`: `ignoredQuests: ["A"]` → no source with `origin.questId === "A"`; an item needed only by A has no row.
  - `"owned counts of an ignored quest come back when restored"`: `owned: { o1: 2 }`, ignored `["A"]` then `[]` → the `bolts` row's source `o1` has `owned: 2`.
- [ ] **Step 2: Run** `pnpm exec rstest run src/desktop/fir/needs.test.ts` — expect the four new tests to FAIL.
- [ ] **Step 3: Implement** the types and `origin` in `questNeeds`/`hideoutNeeds`; `questNeeds` skips quests in `ignoredQuests`.
- [ ] **Step 4: Write failing tests** in `firSlice.test.ts`: `questIgnored("A")` twice leaves `ignoredQuests` `["A"]`; `questRestored("A")` leaves `[]`; neither touches `owned` or `categories`. In `persistence.test.ts`: a version 6 file with a `fir` part lacking both fields parses to `rules: {}`, `ignoredQuests: []`; `ignoredQuests: ["A", "A", 3]` sanitizes to `["A"]`; a saved file has `version: 7`.
- [ ] **Step 5: Implement** the actions, `sanitizeFirData` (`ignoredQuests`: unique strings; `rules`: `{}` for now — Task 2 replaces it), `FILE_VERSION = 7` and the comment ("before version 7, no category rules, ignored quests or FIR filters").
- [ ] **Step 6: Run** the three test files — PASS. Fix any older test that builds `FirData`/`FirSource` literals.
- [ ] **Step 7: Commit** `feat(desktop): FIR sources know their origin; quests can be ignored for FIR`

### Task 2: Category rules model

**Files:**
- Create: `src/desktop/fir/rules.ts`, `src/desktop/fir/rules.test.ts`
- Modify: `src/desktop/fir/types.ts`, `src/desktop/fir/firSlice.ts`, `src/desktop/fir/sanitize.ts`, `src/desktop/fir/firSlice.test.ts`

**Interfaces:**
- Consumes: `FirOrigin`, `FirSource`, `FirItem` (Task 1); `HandbookCategory` from `categories.ts`.
- Produces (rules.ts):
  ```ts
  export type CategoryRule =
      | { kind: "handbook" | "trader" | "quest" | "station"; id: string }
      | { kind: "stationLevel"; id: string; level: number };
  export type CategoryRules = Record<string, CategoryRule[]>; // label id → includes
  export type RuleContext = { items: Map<string, FirItem>; handbook: Map<string, HandbookCategory> };
  export type RuleNames = { handbook: Map<string, string>; trader: Map<string, string>; quest: Map<string, string>; station: Map<string, string> };
  export function sameRule(a: CategoryRule, b: CategoryRule): boolean;
  export function addRule(rules: CategoryRules, labelId: string, rule: CategoryRule): CategoryRules;
  export function removeRule(rules: CategoryRules, labelId: string, rule: CategoryRule): CategoryRules;
  export function sanitizeRules(raw: unknown, labelIds: string[]): CategoryRules;
  export function inHandbookCategory(item: FirItem | undefined, categoryId: string, handbook: Map<string, HandbookCategory>): boolean;
  export function ruleMatches(rule: CategoryRule, itemIds: string[], sources: FirSource[], ctx: RuleContext): boolean;
  export function ruleNames(quests: FirQuest[], stations: FirStation[], handbook: HandbookCategory[]): RuleNames;
  export function ruleText(rule: CategoryRule, names: RuleNames): string;
  export function ruleOptions(kind: CategoryRule["kind"], quests: FirQuest[], stations: FirStation[], handbook: HandbookCategory[]): { rule: CategoryRule; text: string }[];
  ```
- Produces (firSlice): `categoryRuleAdded({ labelId, rule })`, `categoryRuleRemoved({ labelId, rule })`; `itemCategoryDeleted` also drops `rules[labelId]`.
- All functions return new objects (they run on Immer drafts too); a refused change returns its input.

- [ ] **Step 1: Write failing tests** in `rules.test.ts` (reuse the `CATEGORIES`/`ITEMS` style of `categories.test.ts`):
  - `addRule` twice with an equal rule keeps one; `removeRule` of the last include deletes the label's key.
  - `inHandbookCategory(gpu, "barter")` is true when gpu's `handbookCategories` is only `[{ id: "elec" }]` and `elec.parent === "barter"` (walks parents); false for `"food"`; false for an unknown item.
  - `ruleMatches`: trader `t-prapor` matches a quest source with `traderId "t-prapor"` and not a hideout source; quest `A` matches `questId "A"`; station `lav` matches any level of `lav`; stationLevel `{ id: "lav", level: 3 }` matches level 3 only; handbook matches when **any** of `itemIds` is in the category.
  - A rule on a quest id no source has matches nothing and does not throw.
  - `ruleText`: `"Trader: Prapor"`, `"Quest: A name"`, `"Station: Lavatory"`, `"Station level: Lavatory 3"`, `"Handbook: Barter items"`; an unknown id gives `"Quest: Unknown (zzz)"`.
  - `sanitizeRules`: drops keys not in `labelIds`, malformed rules, unknown kinds, stationLevel without a whole `level ≥ 1`, and duplicates.
  - `ruleOptions("stationLevel", …)` lists every level of every station, A→Z by station then level ascending, texts as `ruleText`; `"trader"` lists each trader once A→Z.
- [ ] **Step 2: Run** `pnpm exec rstest run src/desktop/fir/rules.test.ts` — FAIL.
- [ ] **Step 3: Implement** `rules.ts`; type `FirData.rules` as `CategoryRules`; `sanitizeFirData` uses `sanitizeRules(raw.rules, categories.labels.map(l => l.id))`.
- [ ] **Step 4: Write failing tests** in `firSlice.test.ts`: added rule is stored; removing it empties; deleting the category drops its rules; `categories.assigned` is identical before and after each rule action.
- [ ] **Step 5: Implement** the slice actions. **Run** both test files — PASS.
- [ ] **Step 6: Commit** `feat(desktop): category rules for FIR items`

### Task 3: Memberships and the filter test

**Files:**
- Create: `src/desktop/fir/membership.ts`, `src/desktop/fir/membership.test.ts`

**Interfaces:**
- Consumes: Task 2's `CategoryRules`, `RuleContext`, `ruleMatches`, `inHandbookCategory`; `labelTarget` from `categories.ts`.
- Produces:
  ```ts
  export type Membership = { manual: string[]; rule: Map<string, CategoryRule> }; // rule: label id → first include that matched, never a manual id
  export type MembershipInput = { custom: LabelSet; rules: CategoryRules; itemSources: Map<string, FirSource[]>; ctx: RuleContext };
  export function itemSources(rows: FirRow[]): Map<string, FirSource[]>; // by labelTarget, all rows of an item together
  export function membershipOf(row: FirRow, input: MembershipInput): Membership;
  export function labelIdsOf(m: Membership): string[]; // manual then rule ids
  export function isHidden(row: FirRow, m: Membership, hidden: string[], ctx: RuleContext): boolean;
  export function sameMembership(a: Membership, b: Membership): boolean;
  ```
- `membershipOf`: a row with `part` is judged on `row.sources` only for trader/quest/station/stationLevel rules; a whole row on `itemSources.get(labelTarget(row))`. Handbook rules and hand ticks always apply to the whole item. Only labels that exist count.
- Hidden entries: `"handbook:<categoryId>"`, `"custom:<labelId>"`, `"custom:none"`.

- [ ] **Step 1: Write failing tests**
  - `"hand ticks and rules add up"`: gpu ticked END by hand, rule `stationLevel lav 3` on LATER matches → `manual ["END"]`, `rule` has `LATER`.
  - `"a manual tick wins over a rule"`: gpu ticked END and a rule of END matches → `rule` has no END.
  - `"FIR and non-FIR rows of an item share rule hits"`: rule `quest A` on END; A's need is on `nonFir:gpu` only → the `item:gpu` row's membership has END.
  - `"a part is judged on its own origin"`: gpu needed by quest Gunsmith (Mechanic) and Lavatory 3; END has rule `stationLevel lav 3`. The Lavatory part → END; the Gunsmith part → no END; the whole row → END.
  - `"handbook rules and hand ticks hold for every part"`.
  - `isHidden`: hidden `["custom:END"]` hides the Lavatory part, not the Gunsmith part; `["handbook:barter"]` hides gpu (in `elec` under `barter`); `["custom:none"]` hides a row with no label and nothing else.
  - A deleted label id left in `assigned` or `rules` is ignored.
- [ ] **Step 2: Run** `pnpm exec rstest run src/desktop/fir/membership.test.ts` — FAIL.
- [ ] **Step 3: Implement** `membership.ts`.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(desktop): FIR item memberships from hand ticks and rules`

### Task 4: FIR view settings

**Files:**
- Modify: `src/desktop/views/types.ts`, `src/desktop/views/sanitize.ts`, `src/desktop/fir/categories.ts` (drop the `"none"` branch only)
- Test: `src/desktop/views/viewsSlice.test.ts`, plus any test that sets `groupBy: "none"` (`categories.test.ts`, `FirPage.test.tsx`)
- Not `FirPage.tsx`: Task 7 edits it in the same wave. Its "None" menu item goes in Task 8.

**Interfaces:**
- Produces:
  ```ts
  export type FirGroupBy = "category" | "custom" | "origin";
  export type FirSplit = "category" | "origin"; // how "No category" is split under My category
  export type FirView = { groupBy: FirGroupBy; split: FirSplit; hidden: string[]; collapsed: string[] };
  // defaultViews.fir = { groupBy: "category", split: "category", hidden: [], collapsed: [] }
  ```

- [ ] **Step 1: Write failing tests**: `sanitizeViews({ fir: { groupBy: "none" } }).fir.groupBy === "category"`; `"origin"` is kept; missing `split`/`hidden` → defaults; `hidden: ["custom:a", 3, "custom:a"]` → `["custom:a"]`.
- [ ] **Step 2: Run** `pnpm exec rstest run src/desktop/views/viewsSlice.test.ts` — FAIL.
- [ ] **Step 3: Implement** types and sanitizer (`FIR_GROUP_BY` record without `none`; a `FIR_SPLIT` record; `hidden` as unique strings).
- [ ] **Step 4: Run** — PASS, then `pnpm exec tsc --noEmit` (no new error in `src/desktop`).
- [ ] **Step 5: Commit** `feat(desktop): FIR view keeps origin grouping, split and filter`

### Task 5: Layout — Origin grouping, "No category" split, filter, counts

**Files:**
- Create: `src/desktop/fir/origin.ts`, `src/desktop/fir/origin.test.ts`
- Modify: `src/desktop/fir/categories.ts`, `src/desktop/fir/categories.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 3, 4.
- Produces (origin.ts):
  ```ts
  export function originParts(row: FirRow): FirRow[]; // one per source: need/have/sources of it, part = source.id, key unchanged
  export function originSections(parts: FirRow[], prefix: string): FirSection[];
  export const placeKey = (row: FirRow) => `${row.key}#${row.part ?? ""}`; // React keys and membership map keys
  ```
- Produces (categories.ts), replacing `firSections`:
  ```ts
  export type FirSection = { key: string; title: string; rows: FirRow[]; children: FirSection[]; stillNeeded: number; questId?: string };
  export type FirLayout = { sections: FirSection[]; memberships: Map<string, Membership>; stillNeeded: number; hidden: number };
  export function firLayout(rows: FirRow[], input: {
      view: Pick<FirView, "groupBy" | "split" | "hidden">;
      items: FirItem[]; categories: HandbookCategory[]; custom: LabelSet; rules: CategoryRules;
  }): FirLayout;
  ```
- Section keys: `origin:trader:<traderId>`, child `…/quest:<questId>`; `origin:hideout`, `…/station:<stationId>`, `…/level:<n>`. Under "No category" the prefix is `custom:none/` (e.g. `custom:none/category:elec`, `custom:none/origin:hideout`). Existing `category:*` and `custom:*` keys stay.
- Order: traders A→Z by name ("Unknown trader" last), then Hideout; quests and stations A→Z; levels ascending.
- `section.stillNeeded`: short rows in `rows` plus children's. `layout.stillNeeded`: distinct `row.key` with at least one shown short row. `layout.hidden`: distinct `row.key` with no shown placement.
- `memberships` holds every placed row (`placeKey`).

- [ ] **Step 1: Write failing tests** in `origin.test.ts`:
  - `originParts` of gpu (Gunsmith 1 owned 0, Lavatory 3 need 2 owned 1) → two rows, `need/have` `1/0` and `2/1`, `part` = each source id, same `key`.
  - Two objectives of one quest needing gpu → two parts under one quest section, distinct `placeKey`.
  - `originSections` builds `Mechanic › Gunsmith - Part 1` and `Hideout › Lavatory › Level 3` with the keys above; the quest section has `questId`; Hideout comes after every trader.
- [ ] **Step 2: Write failing tests** in `categories.test.ts` (port the existing ones to `firLayout(...).sections`):
  - `groupBy "origin"` gives the origin tree.
  - `groupBy "custom"`, `split "origin"`: "No category" has `rows: []` and origin children under `custom:none/`; `split "category"` gives category children.
  - A row in END only through a rule appears in END's section, whole (`need` 3 in the spec's GPU example).
  - With `hidden ["custom:END"]` and `groupBy "origin"`: the Lavatory part is gone, the Gunsmith part stays, `hidden === 0`. With `groupBy "custom"`: gpu is gone everywhere, `hidden === 1`.
- [ ] **Step 3: Run** `pnpm exec rstest run src/desktop/fir/origin.test.ts src/desktop/fir/categories.test.ts` — FAIL.
- [ ] **Step 4: Implement** `origin.ts` and `firLayout` (filter by `isHidden` with each placement's membership; whole rows for Category and My category, parts for Origin and for "No category" split by Origin; "No category" is decided on the whole row).
- [ ] **Step 5: Run** — PASS. Then `pnpm exec tsc --noEmit`; `FirPage.tsx` moves to `firLayout` minimally (render top-level sections as before) so the build stays green.
- [ ] **Step 6: Commit** `feat(desktop): FIR layout by origin, with rules and filter`

### Task 6: Shared UI hooks — Section action, rule chips, locked picker entries, dialog extras

**Files:**
- Modify: `src/desktop/shell/Section.tsx`, `src/desktop/labels/LabelChips.tsx`, `src/desktop/labels/LabelPicker.tsx`, `src/desktop/labels/ManageLabelsDialog.tsx`, `src/desktop/labels/labels.css`, `src/desktop/shell/section.css`
- Test: `Section.test.tsx`, `LabelChips.test.tsx`, `LabelPicker.test.tsx`, `ManageLabelsDialog.test.tsx`

**Interfaces (all optional, so the Quests page is unchanged):**
- `Section`: `action?: ReactNode` — rendered after the header button, outside it.
- `LabelChips`: `ruleChips?: { id: string; name: string; hint: string }[]` — outlined chips (`desktop-label-chip desktop-label-chip-rule`, `title={hint}`) after the manual ones, A→Z.
- `LabelPicker`: `locked?: Map<string, string>` (label id → hint) — those entries show checked and disabled, with the hint as secondary text.
- `ManageLabelsDialog`: `renderExtra?: (label: Label) => ReactNode` under each label row; `children?: ReactNode` after the "new" field.

- [ ] **Step 1: Write failing tests**: an action button in a Section header does not toggle it; a rule chip has `title` "From rule \"Station level: Lavatory 3\"" and the outlined class; a locked picker entry is checked, disabled, and clicking it calls no `onToggle`; `renderExtra` content shows under each label; children render.
- [ ] **Step 2: Run** the four test files — FAIL.
- [ ] **Step 3: Implement.** Outlined chip: transparent background, 1px border in the chip color.
- [ ] **Step 4: Run** — PASS; stylelint on the two CSS files.
- [ ] **Step 5: Commit** `feat(desktop): section actions, rule chips and locked picker entries`

### Task 7: Open a quest from the FIR page

**Files:**
- Modify: `src/desktop/shell/DesktopApp.tsx`, `src/desktop/quests/QuestsPage.tsx`, `src/desktop/fir/FirPage.tsx` (prop only)
- Test: `src/desktop/shell/DesktopApp.test.tsx`, `src/desktop/quests/QuestsPage.test.tsx`

**Interfaces:**
- Router state gains `fromFir: string`; `stateText` accepts `"fromFir"`.
- `DesktopApp`: `const openQuestFromFir = useCallback((questId: string) => …)` dispatches `graphViewChanged({ open: true })` then navigates to `/quests` with `{ fromFir: questId }`. Stable across renders (same ref pattern as `openQuest`).
- `QuestsPage` props gain `fromFir?: string`; `TopQuest.from` gains `"fir"`; the top section's title is `"From FIR items"`. Same rules as `fromMap` (chosen in the graph, on top, row open).
- `FirPage` props: `{ onOpenQuest?: (questId: string) => void }`.

- [ ] **Step 1: Write failing tests**: QuestsPage with `fromFir="q-alpha"` shows a section titled "From FIR items" holding q-alpha, and the graph's choice is q-alpha. DesktopApp: calling FirPage's `onOpenQuest("q-alpha")` (mock FirPage like the existing QuestsPage mock) lands on `/quests` with `fromFir` set and `views.data.graph.open === true` even when it was false.
- [ ] **Step 2: Run** both files — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(desktop): open a quest from the FIR page, graph open`

### Task 8: FIR page — controls, nested sections, filter menu, count line, row actions

**Files:**
- Create: `src/desktop/fir/FirSectionView.tsx`, `src/desktop/fir/FirFilterMenu.tsx`
- Modify: `src/desktop/fir/FirPage.tsx`, `src/desktop/fir/FirRowView.tsx`, `src/desktop/fir/fir.css`
- Test: `src/desktop/fir/FirPage.test.tsx`

**Interfaces:**
- Consumes: `firLayout`, `placeKey`, `membershipOf`, `ruleText`, `ruleNames` (Tasks 2–5); Task 6 props; `onOpenQuest` (Task 7); `questIgnored` (Task 1).
- `FirSectionView` (recursive) props: `{ section: FirSection; collapsed: string[]; locked: boolean; onToggle(key): void; renderRow(row: FirRow): ReactNode; onOpenQuest?(questId): void }`. A section with `questId` gets the ↗ `action` (`aria-label="Open <quest name>"`). Count text `"<n> still needed"`.
- `FirFilterMenu` props: `{ hidden: string[]; handbook: HandbookCategory[]; labels: Label[]; onChange(hidden: string[]): void }`. Button text `"Filter"` or `"Filter (n)"`; menu lists top-level handbook categories with their children indented, then My categories A→Z, then "No category"; each a checkbox labelled "Hide <name>".
- `FirRowView` new props: `rules: Map<string, CategoryRule> | undefined` (from the layout's memberships, reused when unchanged), `names: RuleNames`, `onOpenQuest(questId)`, `onIgnoreQuest(questId)` — all stable references. Quest sources render the quest name as a link button and an "Ignore quest" button (`aria-label="Ignore <quest name> for FIR"`); hideout sources unchanged.
- Group by menu: Category, My category, Origin (the "None" item goes).
- Count line: `"<N> items still needed"` + `" · <M> hidden"` when M > 0 + a `" · <K> quest(s) ignored"` button when K > 0 (K = ignored ids still in the quest data). When every row is hidden: `"Every item is hidden by the filter."`
- Stable memberships: keep the previous `layout.memberships` in a ref and reuse each entry whose `sameMembership` holds.

- [ ] **Step 1: Write failing tests** in `FirPage.test.tsx`:
  - Group by offers exactly Category, My category, Origin.
  - "Split "No category" by" appears only with My category.
  - Origin: Mechanic › quest › item, ↗ calls `onOpenQuest` with the quest id; clicking the quest name in a row's details does the same.
  - Search "gpu" while grouped by Origin: every nested header is `aria-expanded="true"` and only gpu rows show.
  - Filter: hiding "Electronics" hides gpu, count line reads "… · 1 hidden", button reads "Filter (1)".
  - "Ignore quest" removes that quest's needs and the line shows `"1 quest ignored"` (`"2 quests ignored"` for two).
  - A rule-made chip shows outlined with its hint; the picker shows it locked.
  - The existing render-count test still passes after ticking a category with a rule present.
- [ ] **Step 2: Run** `pnpm exec rstest run src/desktop/fir/FirPage.test.tsx` — FAIL.
- [ ] **Step 3: Implement.** The picker's `locked` map comes from `membershipOf(<a whole row of edit.targetId>)` with hints `From rule "<ruleText>"`.
- [ ] **Step 4: Run** — PASS. Also `FirPage.real-data.test.tsx`.
- [ ] **Step 5: Commit** `feat(desktop): FIR page groups by origin, filters and ignores quests`

### Task 9: Manage categories — rules and ignored quests

**Files:**
- Create: `src/desktop/fir/CategoryRulesEditor.tsx`, `src/desktop/fir/IgnoredQuestsList.tsx`, `src/desktop/fir/CategoryRulesEditor.test.tsx`, `src/desktop/fir/IgnoredQuestsList.test.tsx`
- Modify: `src/desktop/fir/FirPage.tsx`

**Interfaces:**
- `CategoryRulesEditor` props: `{ label: Label; rules: CategoryRule[]; names: RuleNames; options: (kind: CategoryRule["kind"]) => { rule: CategoryRule; text: string }[]; onAdd(rule): void; onRemove(rule): void }`. Shows "Includes:" with a chip per rule (`ruleText`, × with `aria-label="Remove <text> from <label name>"`), and "+ Add": a kind select (Handbook category, Trader, Quest, Station, Station level) then an MUI `Autocomplete` over `options(kind)`; picking adds and closes. Options already included are left out.
- `IgnoredQuestsList` props: `{ ignored: string[]; names: Map<string, string>; autoScroll: boolean; onRestore(questId): void }`. Heading "Ignored quests"; each row the quest name (or `Unknown quest (<id>)`) and "Restore". Empty: "No ignored quests." With `autoScroll` it scrolls itself into view on mount.
- `FirPage`: passes `renderExtra` and `children` to `ManageLabelsDialog`; "K quests ignored" opens the dialog with `autoScroll`.

- [ ] **Step 1: Write failing tests**: adding "Station level: Lavatory 3" calls `onAdd({ kind: "stationLevel", id: "lav", level: 3 })`; × calls `onRemove`; an included option isn't offered again; an unknown quest id shows "Unknown quest (zzz)" and Restore calls `onRestore("zzz")`.
- [ ] **Step 2: Run** both files — FAIL.
- [ ] **Step 3: Implement** and wire into `FirPage`.
- [ ] **Step 4: Run** — PASS, plus `FirPage.test.tsx`.
- [ ] **Step 5: Commit** `feat(desktop): manage FIR category rules and ignored quests`

### Task 10: Whole check and the running app

- [ ] **Step 1:** Run every check of Global Constraints, one at a time. Expected: all pass, no `tsc` error in `src/desktop`.
- [ ] **Step 2:** In the dev app (probe identifier, never the real `progress.json`): load a copy of a version 6 progress file; group by Origin; make "END GAME" with rules Trader Jaeger + Lavatory 3 + one quest; hide END GAME in Origin and in My category and compare with the spec's GPU example; ignore and restore a quest; open a quest from a row and from ↗ with the graph closed beforehand. Screenshot each.
- [ ] **Step 3:** Mark the spec's status "built" and commit `docs(desktop): FIR planning is built`.
