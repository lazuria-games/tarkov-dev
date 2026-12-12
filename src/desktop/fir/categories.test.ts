import { expect, test } from "@rstest/core";

import type { LabelSet } from "../labels/types";
import { firSections, labelTarget } from "./categories";
import type { HandbookCategory } from "./categories";
import type { FirItem, FirRow } from "./types";

const CATEGORIES: HandbookCategory[] = [
    { id: "barter", name: "Barter items", normalizedName: "barter-items" },
    { id: "elec", name: "Electronics", normalizedName: "electronics", parent: "barter" },
    { id: "keys", name: "Keys", normalizedName: "keys" },
    { id: "mech", name: "Mechanical keys", normalizedName: "mechanical-keys", parent: "keys" },
    { id: "cust", name: "Customs", normalizedName: "customs", parent: "mech" },
    { id: "food", name: "Food", normalizedName: "food" },
];

const item = (id: string, categories?: string[]): FirItem => ({
    id,
    name: id,
    shortName: id,
    handbookCategories: categories?.map((c) => ({ id: c })),
});
const ITEMS: FirItem[] = [
    item("gpu", ["elec", "barter"]),
    item("fan", ["elec", "barter"]),
    item("dorm", ["cust", "mech", "keys"]),
    item("bread", ["food"]),
    item("odd"),
];

const itemRow = (id: string, extra: Partial<FirRow> = {}): FirRow => ({
    key: `item:${id}`,
    kind: "item",
    fir: true,
    name: id,
    iconLink: null,
    need: 1,
    have: 0,
    sources: [],
    itemIds: [id],
    ...extra,
});
const anyOfRow = (id: string, itemIds: string[]): FirRow => ({
    ...itemRow("x"),
    key: `anyOf:${id}`,
    kind: "anyOf",
    name: id,
    itemIds,
});

const NO_LABELS: LabelSet = { labels: [], assigned: {} };
const byCategory = (rows: FirRow[], custom = NO_LABELS) =>
    firSections(rows, { groupBy: "category", items: ITEMS, categories: CATEGORIES, custom });
const names = (rows: FirRow[]) => rows.map((r) => r.name);

test("groups by the most specific category", () => {
    const sections = byCategory([itemRow("gpu"), itemRow("bread"), itemRow("fan")]);
    expect(sections.map((s) => [s.key, s.title, names(s.rows)])).toEqual([
        ["category:elec", "Electronics", ["gpu", "fan"]],
        ["category:food", "Food", ["bread"]],
    ]);
});

test("all keys go under Keys", () => {
    const sections = byCategory([itemRow("dorm")]);
    expect(sections.map((s) => [s.key, s.title])).toEqual([["category:keys", "Keys"]]);
});

test("an any-of row goes where its items agree, else under Mixed", () => {
    const sections = byCategory([anyOfRow("a", ["gpu", "fan"]), anyOfRow("b", ["gpu", "bread"])]);
    expect(sections.map((s) => [s.key, s.title, names(s.rows)])).toEqual([
        ["category:elec", "Electronics", ["a"]],
        ["category:mixed", "Mixed", ["b"]],
    ]);
});

test("an item without a category goes under Other, and the last sections are Mixed and Other", () => {
    const sections = byCategory([itemRow("odd"), anyOfRow("b", ["gpu", "bread"]), itemRow("gpu"), itemRow("ghost")]);
    expect(sections.map((s) => s.key)).toEqual(["category:elec", "category:mixed", "category:other"]);
    expect(names(sections[2].rows)).toEqual(["odd", "ghost"]);
});

test("groups by the player's categories", () => {
    const custom: LabelSet = {
        labels: [
            { id: "s", name: "Sell" },
            { id: "k", name: "Keep" },
        ],
        assigned: { "gpu": ["s", "k"], "anyOf:o4": ["k"] },
    };
    const rows = [itemRow("gpu"), anyOfRow("o4", ["gpu", "fan"]), itemRow("bread")];
    const sections = firSections(rows, { groupBy: "custom", items: ITEMS, categories: CATEGORIES, custom });
    expect(sections.map((s) => [s.key, s.title, names(s.rows)])).toEqual([
        ["custom:k", "Keep", ["gpu", "o4"]],
        ["custom:s", "Sell", ["gpu"]],
        ["custom:none", "No category", ["bread"]],
    ]);
});

test("an item's category covers its FIR and non-FIR rows", () => {
    const custom: LabelSet = { labels: [{ id: "s", name: "Sell" }], assigned: { gpu: ["s"] } };
    const rows = [itemRow("gpu"), itemRow("gpu", { key: "nonFir:gpu", fir: false })];
    expect(rows.map(labelTarget)).toEqual(["gpu", "gpu"]);
    const sections = firSections(rows, { groupBy: "custom", items: ITEMS, categories: CATEGORIES, custom });
    expect(sections.map((s) => [s.key, rows.length === s.rows.length])).toEqual([["custom:s", true]]);
});

test("an any-of row is labelled by its key", () => {
    expect(labelTarget(anyOfRow("o4", ["gpu"]))).toBe("anyOf:o4");
});

test("without grouping there is one list", () => {
    const rows = [itemRow("bread"), itemRow("gpu")];
    const sections = firSections(rows, { groupBy: "none", items: ITEMS, categories: CATEGORIES, custom: NO_LABELS });
    expect(sections.map((s) => [s.key, s.title, names(s.rows)])).toEqual([["all", "All items", ["bread", "gpu"]]]);
});

test("counts what is still needed", () => {
    const rows = [
        itemRow("gpu", { need: 2, have: 2 }),
        itemRow("fan", { need: 2, have: 1 }),
        itemRow("fan", { key: "nonFir:fan", need: 1, have: 0 }),
    ];
    expect(byCategory(rows)[0].stillNeeded).toBe(2);
});
