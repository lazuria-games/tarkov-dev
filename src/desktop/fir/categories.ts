import type { LabelSet } from "../labels/types";
import type { FirGroupBy } from "../views/types";
import type { FirItem, FirRow } from "./types";

export type HandbookCategory = { id: string; name: string; normalizedName: string; parent?: string | null };

export type FirSection = { key: string; title: string; rows: FirRow[]; stillNeeded: number };

const MIXED = "category:mixed";
const OTHER = "category:other";

// What the player's categories attach to: the item itself, so its FIR and non-FIR rows share them.
export function labelTarget(row: FirRow): string {
    return row.kind === "item" ? row.itemIds[0] : row.key;
}

const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title);

function section(key: string, title: string, rows: FirRow[]): FirSection {
    return { key, title, rows, stillNeeded: rows.filter((r) => r.have < r.need).length };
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

function byCategory(rows: FirRow[], items: FirItem[], categories: HandbookCategory[]): FirSection[] {
    const itemsById = new Map(items.map((i) => [i.id, i]));
    const categoriesById = new Map(categories.map((c) => [c.id, c]));
    const titles = new Map<string, string>();
    const buckets = new Map<string, FirRow[]>();

    const keyOf = (itemId: string): string => {
        const category = categoryOf(itemsById.get(itemId), categoriesById);
        if (!category) return OTHER;
        titles.set(`category:${category.id}`, category.name);
        return `category:${category.id}`;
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

function byCustom(rows: FirRow[], custom: LabelSet): FirSection[] {
    const buckets = new Map<string, FirRow[]>();
    const none: FirRow[] = [];
    const add = (key: string, row: FirRow) => {
        const bucket = buckets.get(key);
        if (bucket) bucket.push(row);
        else buckets.set(key, [row]);
    };

    for (const row of rows) {
        const ids = (custom.assigned[labelTarget(row)] ?? []).filter((id) => custom.labels.some((l) => l.id === id));
        if (ids.length === 0) none.push(row);
        for (const id of new Set(ids)) add(id, row);
    }

    const named = custom.labels
        .filter((l) => buckets.has(l.id))
        .map((l) => section(`custom:${l.id}`, l.name, buckets.get(l.id) ?? []))
        .sort(byTitle);
    return [...named, ...(none.length > 0 ? [section("custom:none", "No category", none)] : [])];
}

export function firSections(
    rows: FirRow[],
    input: { groupBy: FirGroupBy; items: FirItem[]; categories: HandbookCategory[]; custom: LabelSet },
): FirSection[] {
    if (input.groupBy === "none") return rows.length > 0 ? [section("all", "All items", rows)] : [];
    if (input.groupBy === "custom") return byCustom(rows, input.custom);
    return byCategory(rows, input.items, input.categories);
}
