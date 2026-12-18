import { expect, test } from "@rstest/core";

import type { LabelSet } from "../labels/types";
import type { HandbookCategory } from "./categories";
import { isHidden, itemSources, labelIdsOf, type MembershipInput, membershipOf, sameMembership } from "./membership";
import type { CategoryRules } from "./rules";
import type { FirItem, FirOrigin, FirRow, FirSource } from "./types";

const HANDBOOK: HandbookCategory[] = [
    { id: "barter", name: "Barter items", normalizedName: "barter-items" },
    { id: "elec", name: "Electronics", normalizedName: "electronics", parent: "barter" },
];
const ITEMS: FirItem[] = [
    { id: "gpu", name: "GPU", shortName: "GPU", handbookCategories: [{ id: "elec" }] },
    { id: "bread", name: "Bread", shortName: "Bread" },
];
const ctx = { items: new Map(ITEMS.map((i) => [i.id, i])), handbook: new Map(HANDBOOK.map((c) => [c.id, c])) };

const source = (id: string, origin: FirOrigin, need = 1): FirSource => ({
    id,
    kind: origin.kind,
    label: id,
    need,
    owned: 0,
    conditions: [],
    origin,
});
const GUNSMITH = source("o-gun", {
    kind: "quest",
    questId: "gunsmith",
    questName: "Gunsmith - Part 1",
    traderId: "t-mechanic",
    traderName: "Mechanic",
});
const LAV3 = source("lav-3", { kind: "hideout", stationId: "lav", stationName: "Lavatory", level: 3 }, 2);
const OTHER = source("o-b", {
    kind: "quest",
    questId: "B",
    questName: "B",
    traderId: "t-jaeger",
    traderName: "Jaeger",
});

const row = (key: string, itemIds: string[], sources: FirSource[], extra: Partial<FirRow> = {}): FirRow => ({
    key,
    kind: key.startsWith("anyOf:") ? "anyOf" : "item",
    fir: !key.startsWith("nonFir:"),
    name: key,
    iconLink: null,
    need: sources.reduce((n, s) => n + s.need, 0),
    have: 0,
    sources,
    itemIds,
    ...extra,
});
const GPU = row("item:gpu", ["gpu"], [GUNSMITH, LAV3]);
const GPU_NON_FIR = row("nonFir:gpu", ["gpu"], [OTHER]);
const BREAD = row("item:bread", ["bread"], [OTHER]);
const part = (whole: FirRow, s: FirSource) => row(whole.key, whole.itemIds, [s], { part: s.id });

const LABELS: LabelSet = {
    labels: [
        { id: "END", name: "End game" },
        { id: "LATER", name: "Later" },
    ],
    assigned: {},
};
const input = (custom: LabelSet, rules: CategoryRules, rows = [GPU, GPU_NON_FIR, BREAD]): MembershipInput => ({
    custom,
    rules,
    itemSources: itemSources(rows),
    ctx,
});

test("hand ticks and rules add up", () => {
    const m = membershipOf(
        GPU,
        input({ ...LABELS, assigned: { gpu: ["END"] } }, { LATER: [{ kind: "stationLevel", id: "lav", level: 3 }] }),
    );
    expect(m.manual).toEqual(["END"]);
    expect([...m.rule.keys()]).toEqual(["LATER"]);
    expect(labelIdsOf(m)).toEqual(["END", "LATER"]);
});

test("a manual tick wins over a rule", () => {
    const m = membershipOf(
        GPU,
        input({ ...LABELS, assigned: { gpu: ["END"] } }, { END: [{ kind: "station", id: "lav" }] }),
    );
    expect(m.manual).toEqual(["END"]);
    expect(m.rule.size).toBe(0);
});

test("FIR and non-FIR rows of an item share rule hits", () => {
    const m = membershipOf(GPU, input(LABELS, { END: [{ kind: "quest", id: "B" }] }));
    expect(m.rule.get("END")).toEqual({ kind: "quest", id: "B" });
});

test("a part is judged on its own origin", () => {
    const rules: CategoryRules = { END: [{ kind: "stationLevel", id: "lav", level: 3 }] };
    expect(membershipOf(part(GPU, LAV3), input(LABELS, rules)).rule.has("END")).toBe(true);
    expect(membershipOf(part(GPU, GUNSMITH), input(LABELS, rules)).rule.has("END")).toBe(false);
    expect(membershipOf(GPU, input(LABELS, rules)).rule.has("END")).toBe(true);
});

test("handbook rules and hand ticks hold for every part", () => {
    const rules: CategoryRules = { LATER: [{ kind: "handbook", id: "barter" }] };
    const m = membershipOf(part(GPU, GUNSMITH), input({ ...LABELS, assigned: { gpu: ["END"] } }, rules));
    expect(m.manual).toEqual(["END"]);
    expect(m.rule.has("LATER")).toBe(true);
});

test("a hidden category hides only the parts it holds", () => {
    const rules: CategoryRules = { END: [{ kind: "stationLevel", id: "lav", level: 3 }] };
    const at = (r: FirRow) => membershipOf(r, input(LABELS, rules));
    const lav = part(GPU, LAV3);
    const gun = part(GPU, GUNSMITH);
    expect(isHidden(lav, at(lav), ["custom:END"], ctx)).toBe(true);
    expect(isHidden(gun, at(gun), ["custom:END"], ctx)).toBe(false);
});

test("a hidden handbook category hides its subcategories' items", () => {
    const m = membershipOf(GPU, input(LABELS, {}));
    expect(isHidden(GPU, m, ["handbook:barter"], ctx)).toBe(true);
    expect(isHidden(GPU, m, ["handbook:food"], ctx)).toBe(false);
});

test("hiding No category hides rows without any category and nothing else", () => {
    const none = membershipOf(BREAD, input(LABELS, {}));
    const ticked = membershipOf(GPU, input({ ...LABELS, assigned: { gpu: ["END"] } }, {}));
    expect(isHidden(BREAD, none, ["custom:none"], ctx)).toBe(true);
    expect(isHidden(GPU, ticked, ["custom:none"], ctx)).toBe(false);
});

test("a deleted category left in ticks or rules counts for nothing", () => {
    const m = membershipOf(
        GPU,
        input({ ...LABELS, assigned: { gpu: ["GONE"] } }, { GONE: [{ kind: "station", id: "lav" }] }),
    );
    expect(m.manual).toEqual([]);
    expect(m.rule.size).toBe(0);
});

test("tells equal memberships apart from changed ones", () => {
    const a = membershipOf(GPU, input(LABELS, { END: [{ kind: "station", id: "lav" }] }));
    const b = membershipOf(GPU, input(LABELS, { END: [{ kind: "station", id: "lav" }] }));
    const c = membershipOf(GPU, input(LABELS, { LATER: [{ kind: "station", id: "lav" }] }));
    expect(sameMembership(a, b)).toBe(true);
    expect(sameMembership(a, c)).toBe(false);
});
