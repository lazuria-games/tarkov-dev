import { expect, test } from "@rstest/core";

import type { LabelSet } from "../labels/types";
import { firLayout, labelTarget } from "./categories";
import type { FirSection, HandbookCategory } from "./categories";
import type { CategoryRules } from "./rules";
import type { FirItem, FirOrigin, FirRow, FirSource } from "./types";
import type { FirView } from "../views/types";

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
type LayoutView = Pick<FirView, "groupBy" | "split" | "hidden">;
const layout = (rows: FirRow[], view: Partial<LayoutView>, custom = NO_LABELS, rules: CategoryRules = {}) =>
    firLayout(rows, {
        view: { groupBy: "category", split: "category", hidden: [], ...view },
        items: ITEMS,
        categories: CATEGORIES,
        custom,
        rules,
    });
const byCategory = (rows: FirRow[], custom = NO_LABELS) => layout(rows, { groupBy: "category" }, custom).sections;
const names = (rows: FirRow[]) => rows.map((r) => r.name);
// The rows of a section and of its subsections ("No category" holds only subsections).
const allNames = (s: FirSection): string[] => [...names(s.rows), ...s.children.flatMap(allNames)];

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
    const sections = layout(rows, { groupBy: "custom" }, custom).sections;
    expect(sections.map((s) => [s.key, s.title, allNames(s)])).toEqual([
        ["custom:k", "Keep", ["gpu", "o4"]],
        ["custom:s", "Sell", ["gpu"]],
        ["custom:none", "No category", ["bread"]],
    ]);
});

test("an item's category covers its FIR and non-FIR rows", () => {
    const custom: LabelSet = { labels: [{ id: "s", name: "Sell" }], assigned: { gpu: ["s"] } };
    const rows = [itemRow("gpu"), itemRow("gpu", { key: "nonFir:gpu", fir: false })];
    expect(rows.map(labelTarget)).toEqual(["gpu", "gpu"]);
    const sections = layout(rows, { groupBy: "custom" }, custom).sections;
    expect(sections.map((s) => [s.key, rows.length === s.rows.length])).toEqual([["custom:s", true]]);
});

test("an any-of row is labelled by its key", () => {
    expect(labelTarget(anyOfRow("o4", ["gpu"]))).toBe("anyOf:o4");
});

test("counts what is still needed", () => {
    const rows = [
        itemRow("gpu", { need: 2, have: 2 }),
        itemRow("fan", { need: 2, have: 1 }),
        itemRow("fan", { key: "nonFir:fan", need: 1, have: 0 }),
    ];
    expect(byCategory(rows)[0].stillNeeded).toBe(2);
});

// The spec's example: the GPU is needed 1 by a Mechanic quest and 2 by Lavatory level 3.
const origin = {
    gunsmith: {
        kind: "quest",
        questId: "gun",
        questName: "Gunsmith - Part 1",
        traderId: "t-mech",
        traderName: "Mechanic",
    } as FirOrigin,
    lav3: { kind: "hideout", stationId: "lav", stationName: "Lavatory", level: 3 } as FirOrigin,
};
const source = (id: string, from: FirOrigin, need: number): FirSource => ({
    id,
    kind: from.kind,
    label: id,
    need,
    owned: 0,
    conditions: [],
    origin: from,
});
const GPU = itemRow("gpu", {
    need: 3,
    sources: [source("o-gun", origin.gunsmith, 1), source("lav-3", origin.lav3, 2)],
});
const BREAD = itemRow("bread", { sources: [source("o-bread", origin.gunsmith, 1)] });
const END: LabelSet = { labels: [{ id: "end", name: "End game" }], assigned: {} };
const END_RULES: CategoryRules = { end: [{ kind: "stationLevel", id: "lav", level: 3 }] };
const keys = (sections: FirSection[]): string[] => sections.flatMap((s) => [s.key, ...keys(s.children)]);
const parts = (sections: FirSection[]): string[] =>
    sections.flatMap((s) => [...s.rows.map((r) => `${r.name}@${r.part ?? ""}`), ...parts(s.children)]);

test("groups by origin", () => {
    const { sections } = layout([GPU, BREAD], { groupBy: "origin" });
    expect(keys(sections)).toEqual([
        "origin:trader:t-mech",
        "origin:trader:t-mech/quest:gun",
        "origin:hideout",
        "origin:hideout/station:lav",
        "origin:hideout/station:lav/level:3",
    ]);
    expect(parts(sections)).toEqual(["gpu@o-gun", "bread@o-bread", "gpu@lav-3"]);
});

test("a row in a category through a rule is there whole", () => {
    const { sections } = layout([GPU, BREAD], { groupBy: "custom" }, END, END_RULES);
    expect(sections.map((s) => [s.key, allNames(s)])).toEqual([
        ["custom:end", ["gpu"]],
        ["custom:none", ["bread"]],
    ]);
    expect(sections[0].rows[0].need).toBe(3);
});

test("No category splits by origin or by category", () => {
    const byOrigin = layout([GPU, BREAD], { groupBy: "custom", split: "origin" }, END, END_RULES).sections;
    const none = byOrigin[1];
    expect(none.rows).toEqual([]);
    expect(keys(none.children)).toEqual([
        "custom:none/origin:trader:t-mech",
        "custom:none/origin:trader:t-mech/quest:gun",
    ]);
    expect(parts(none.children)).toEqual(["bread@o-bread"]);

    const byHandbook = layout([GPU, BREAD], { groupBy: "custom", split: "category" }).sections;
    expect(byHandbook.map((s) => s.key)).toEqual(["custom:none"]);
    expect(byHandbook[0].children.map((s) => [s.key, names(s.rows)])).toEqual([
        ["custom:none/category:elec", ["gpu"]],
        ["custom:none/category:food", ["bread"]],
    ]);
    expect(byHandbook[0].stillNeeded).toBe(2);
});

test("hiding a category in the origin view hides only the parts it holds", () => {
    const result = layout([GPU, BREAD], { groupBy: "origin", hidden: ["custom:end"] }, END, END_RULES);
    expect(parts(result.sections)).toEqual(["gpu@o-gun", "bread@o-bread"]);
    expect(keys(result.sections)).not.toContain("origin:hideout");
    expect(result.hidden).toBe(0);
    expect(result.stillNeeded).toBe(2);
});

test("hiding a category elsewhere hides the whole item", () => {
    const result = layout([GPU, BREAD], { groupBy: "custom", hidden: ["custom:end"] }, END, END_RULES);
    expect(result.sections.map((s) => [s.key, allNames(s)])).toEqual([["custom:none", ["bread"]]]);
    expect(result.hidden).toBe(1);
    expect(result.stillNeeded).toBe(1);
});

test("every placed row has its membership", () => {
    const result = layout([GPU, BREAD], { groupBy: "origin" }, END, END_RULES);
    expect(result.memberships.get("item:gpu#lav-3")?.rule.has("end")).toBe(true);
    expect(result.memberships.get("item:gpu#o-gun")?.rule.has("end")).toBe(false);
    expect(layout([GPU], {}, END, END_RULES).memberships.get("item:gpu#")?.rule.has("end")).toBe(true);
});
