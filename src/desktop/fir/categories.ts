import type { LabelSet } from "../labels/types";
import type { FirView } from "../views/types";
import { isHidden, itemSources, labelIdsOf, type Membership, membershipOf } from "./membership";
import { originParts, originSections, placeKey } from "./origin";
import type { CategoryRules } from "./rules";
import type { FirItem, FirRow } from "./types";

export type HandbookCategory = { id: string; name: string; normalizedName: string; parent?: string | null };

// A section holds rows, or subsections, or both. `questId`: the section is that quest.
export type FirSection = {
    key: string;
    title: string;
    rows: FirRow[];
    children: FirSection[];
    stillNeeded: number;
    questId?: string;
};

// What the page shows. `stillNeeded`: items with a shown row still short; `hidden`: items the filter
// hides everywhere. `memberships`: of every shown row, by placeKey.
export type FirLayout = {
    sections: FirSection[];
    memberships: Map<string, Membership>;
    stillNeeded: number;
    hidden: number;
};

// What the player's categories attach to: the item itself, so its FIR and non-FIR rows share them.
export function labelTarget(row: FirRow): string {
    return row.kind === "item" ? row.itemIds[0] : row.key;
}

const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title);

const short = (rows: FirRow[]) => rows.filter((r) => r.have < r.need).length;

function section(key: string, title: string, rows: FirRow[]): FirSection {
    return { key, title, rows, children: [], stillNeeded: short(rows) };
}

// The category an item sorts under: its most specific one, or "Keys" for any key.
function categoryOf(item: FirItem | undefined, categories: Map<string, HandbookCategory>): HandbookCategory | null {
    const first = categories.get(item?.handbookCategories?.[0]?.id ?? "");
    if (!first) return null;
    const seen = new Set<string>();
    for (let c: HandbookCategory | undefined = first; c && !seen.has(c.id); c = categories.get(c.parent ?? "")) {
        if (c.normalizedName === "keys") return c;
        seen.add(c.id);
    }
    return first;
}

function byCategory(rows: FirRow[], items: FirItem[], categories: HandbookCategory[], prefix = ""): FirSection[] {
    const MIXED = `${prefix}category:mixed`;
    const OTHER = `${prefix}category:other`;
    const itemsById = new Map(items.map((i) => [i.id, i]));
    const categoriesById = new Map(categories.map((c) => [c.id, c]));
    const titles = new Map<string, string>();
    const buckets = new Map<string, FirRow[]>();

    const keyOf = (itemId: string): string => {
        const category = categoryOf(itemsById.get(itemId), categoriesById);
        if (!category) return OTHER;
        const key = `${prefix}category:${category.id}`;
        titles.set(key, category.name);
        return key;
    };

    for (const row of rows) {
        const keys = new Set(row.itemIds.map(keyOf));
        const key = keys.size === 1 ? [...keys][0] : MIXED;
        const bucket = buckets.get(key);
        if (bucket) bucket.push(row);
        else buckets.set(key, [row]);
    }

    const named = [...buckets.entries()]
        .filter(([key]) => key !== MIXED && key !== OTHER)
        .map(([key, list]) => section(key, titles.get(key) ?? key, list))
        .sort(byTitle);
    const mixed = buckets.get(MIXED);
    const other = buckets.get(OTHER);
    return [
        ...named,
        ...(mixed ? [section(MIXED, "Mixed", mixed)] : []),
        ...(other ? [section(OTHER, "Other", other)] : []),
    ];
}

// One section per category the rows are in, A→Z; rows in none are returned apart.
function byCustom(rows: FirRow[], custom: LabelSet, labelIds: (row: FirRow) => string[]) {
    const buckets = new Map<string, FirRow[]>();
    const none: FirRow[] = [];
    for (const row of rows) {
        const ids = labelIds(row);
        if (ids.length === 0) none.push(row);
        for (const id of new Set(ids)) buckets.set(id, [...(buckets.get(id) ?? []), row]);
    }
    const named = custom.labels
        .filter((l) => buckets.has(l.id))
        .map((l) => section(`custom:${l.id}`, l.name, buckets.get(l.id) ?? []))
        .sort(byTitle);
    return { named, none };
}

export function firLayout(
    rows: FirRow[],
    input: {
        view: Pick<FirView, "groupBy" | "split" | "hidden">;
        items: FirItem[];
        categories: HandbookCategory[];
        custom: LabelSet;
        rules: CategoryRules;
    },
): FirLayout {
    const { view, items, categories, custom, rules } = input;
    const ctx = { items: new Map(items.map((i) => [i.id, i])), handbook: new Map(categories.map((c) => [c.id, c])) };
    const membershipInput = { custom, rules, itemSources: itemSources(rows), ctx };
    const memberships = new Map<string, Membership>();
    const shown = new Set<string>();
    const shortShown = new Set<string>();

    // The row's membership when the filter lets it show, else null. Shown rows are counted.
    const place = (row: FirRow): Membership | null => {
        const m = membershipOf(row, membershipInput);
        if (isHidden(row, m, view.hidden, ctx)) return null;
        memberships.set(placeKey(row), m);
        shown.add(row.key);
        if (row.have < row.need) shortShown.add(row.key);
        return m;
    };
    const shownParts = (list: FirRow[]) => list.flatMap(originParts).filter((part) => place(part) !== null);

    let sections: FirSection[];
    if (view.groupBy === "origin") {
        sections = originSections(shownParts(rows), "");
    } else if (view.groupBy === "custom") {
        const placed = new Map<FirRow, Membership>();
        for (const row of rows) {
            const m = place(row);
            if (m) placed.set(row, m);
        }
        const { named, none } = byCustom([...placed.keys()], custom, (row) => labelIdsOf(placed.get(row)!));
        sections = named;
        if (none.length > 0) {
            const prefix = "custom:none/";
            const children =
                view.split === "origin"
                    ? originSections(shownParts(none), prefix)
                    : byCategory(none, items, categories, prefix);
            sections.push({ ...section("custom:none", "No category", []), children, stillNeeded: short(none) });
        }
    } else {
        sections = byCategory(
            rows.filter((row) => place(row) !== null),
            items,
            categories,
        );
    }

    const all = new Set(rows.map((r) => r.key));
    return {
        sections,
        memberships,
        stillNeeded: shortShown.size,
        hidden: [...all].filter((key) => !shown.has(key)).length,
    };
}
