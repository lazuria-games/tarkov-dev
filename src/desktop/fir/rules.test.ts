import { expect, test } from "@rstest/core";

import type { HandbookCategory } from "./categories";
import {
    addRule,
    type CategoryRule,
    inHandbookCategory,
    removeRule,
    ruleMatches,
    ruleNames,
    ruleOptions,
    ruleText,
    sameRule,
    sanitizeRules,
} from "./rules";
import type { FirItem, FirOrigin, FirQuest, FirSource, FirStation } from "./types";

const HANDBOOK: HandbookCategory[] = [
    { id: "barter", name: "Barter items", normalizedName: "barter-items" },
    { id: "elec", name: "Electronics", normalizedName: "electronics", parent: "barter" },
    { id: "food", name: "Food", normalizedName: "food" },
];
const handbook = new Map(HANDBOOK.map((c) => [c.id, c]));
const ITEMS: FirItem[] = [
    { id: "gpu", name: "GPU", shortName: "GPU", handbookCategories: [{ id: "elec" }] },
    { id: "bread", name: "Bread", shortName: "Bread", handbookCategories: [{ id: "food" }] },
];
const items = new Map(ITEMS.map((i) => [i.id, i]));
const ctx = { items, handbook };

const quest = (questId: string, traderId: string): FirOrigin => ({
    kind: "quest",
    questId,
    questName: questId,
    traderId,
    traderName: traderId,
});
const station = (stationId: string, level: number): FirOrigin => ({
    kind: "hideout",
    stationId,
    stationName: stationId,
    level,
});
const source = (id: string, origin: FirOrigin): FirSource => ({
    id,
    kind: origin.kind,
    label: id,
    need: 1,
    owned: 0,
    conditions: [],
    origin,
});
const GUNSMITH = source("o1", quest("A", "t-prapor"));
const LAV3 = source("lav-3", station("lav", 3));
const LAV2 = source("lav-2", station("lav", 2));

const QUESTS: FirQuest[] = [
    { id: "A", name: "A name", factionName: "Any", trader: { id: "t-prapor", name: "Prapor" }, objectives: [] },
    { id: "B", name: "B name", factionName: "Any", trader: { id: "t-jaeger", name: "Jaeger" }, objectives: [] },
    { id: "C", name: "C name", factionName: "Any", trader: { id: "t-prapor", name: "Prapor" }, objectives: [] },
];
const level = (n: number) => ({ level: n, itemRequirements: [], stationLevelRequirements: [] });
const STATIONS: FirStation[] = [
    { id: "lav", name: "Lavatory", levels: [level(2), level(1), level(3)] },
    { id: "gen", name: "Generator", levels: [level(1)] },
];
const names = ruleNames(QUESTS, STATIONS, HANDBOOK);

const trader: CategoryRule = { kind: "trader", id: "t-prapor" };
const lav3: CategoryRule = { kind: "stationLevel", id: "lav", level: 3 };

test("adds a rule once and drops a category's last rule", () => {
    const once = addRule(addRule({}, "end", trader), "end", { kind: "trader", id: "t-prapor" });
    expect(once).toEqual({ end: [trader] });
    expect(addRule(once, "end", lav3)).toEqual({ end: [trader, lav3] });
    expect(removeRule(once, "end", trader)).toEqual({});
    expect(removeRule(once, "other", trader)).toBe(once);
});

test("tells rules apart by kind, id and level", () => {
    expect(sameRule(lav3, { kind: "stationLevel", id: "lav", level: 3 })).toBe(true);
    expect(sameRule(lav3, { kind: "stationLevel", id: "lav", level: 2 })).toBe(false);
    expect(sameRule({ kind: "station", id: "lav" }, { kind: "quest", id: "lav" })).toBe(false);
});

test("an item is in a handbook category through its parents", () => {
    expect(inHandbookCategory(items.get("gpu"), "barter", handbook)).toBe(true);
    expect(inHandbookCategory(items.get("gpu"), "elec", handbook)).toBe(true);
    expect(inHandbookCategory(items.get("gpu"), "food", handbook)).toBe(false);
    expect(inHandbookCategory(undefined, "barter", handbook)).toBe(false);
});

test("trader and quest rules match quest sources", () => {
    expect(ruleMatches(trader, ["gpu"], [GUNSMITH], ctx)).toBe(true);
    expect(ruleMatches(trader, ["gpu"], [LAV3], ctx)).toBe(false);
    expect(ruleMatches({ kind: "quest", id: "A" }, ["gpu"], [LAV3, GUNSMITH], ctx)).toBe(true);
    expect(ruleMatches({ kind: "quest", id: "B" }, ["gpu"], [GUNSMITH], ctx)).toBe(false);
});

test("station rules match any level, station level rules one level", () => {
    expect(ruleMatches({ kind: "station", id: "lav" }, ["gpu"], [LAV2], ctx)).toBe(true);
    expect(ruleMatches(lav3, ["gpu"], [LAV2], ctx)).toBe(false);
    expect(ruleMatches(lav3, ["gpu"], [LAV3], ctx)).toBe(true);
    expect(ruleMatches({ kind: "station", id: "lav" }, ["gpu"], [GUNSMITH], ctx)).toBe(false);
});

test("a handbook rule matches when any of the row's items is in the category", () => {
    const barter: CategoryRule = { kind: "handbook", id: "barter" };
    expect(ruleMatches(barter, ["bread", "gpu"], [], ctx)).toBe(true);
    expect(ruleMatches(barter, ["bread"], [], ctx)).toBe(false);
});

test("a rule on something no source has matches nothing", () => {
    expect(ruleMatches({ kind: "quest", id: "gone" }, ["gpu"], [GUNSMITH, LAV3], ctx)).toBe(false);
    expect(ruleMatches({ kind: "handbook", id: "gone" }, ["gpu", "nope"], [], ctx)).toBe(false);
});

test("writes a rule for the player", () => {
    expect(ruleText(trader, names)).toBe("Trader: Prapor");
    expect(ruleText({ kind: "quest", id: "A" }, names)).toBe("Quest: A name");
    expect(ruleText({ kind: "station", id: "lav" }, names)).toBe("Station: Lavatory");
    expect(ruleText(lav3, names)).toBe("Station level: Lavatory 3");
    expect(ruleText({ kind: "handbook", id: "barter" }, names)).toBe("Handbook: Barter items");
    expect(ruleText({ kind: "quest", id: "zzz" }, names)).toBe("Quest: Unknown (zzz)");
});

test("keeps only well-formed rules of existing categories", () => {
    const raw = {
        end: [
            { kind: "trader", id: "t-prapor" },
            { kind: "trader", id: "t-prapor" },
            { kind: "stationLevel", id: "lav", level: 3 },
            { kind: "stationLevel", id: "lav", level: 0 },
            { kind: "stationLevel", id: "lav", level: 1.5 },
            { kind: "stationLevel", id: "lav" },
            { kind: "map", id: "customs" },
            { kind: "quest", id: "" },
            { kind: "quest" },
            "x",
        ],
        gone: [{ kind: "trader", id: "t-prapor" }],
        bad: "x",
    };
    expect(sanitizeRules(raw, ["end", "bad"])).toEqual({ end: [trader, lav3] });
    expect(sanitizeRules("x", ["end"])).toEqual({});
});

test("offers every station level, A to Z then by level", () => {
    expect(ruleOptions("stationLevel", QUESTS, STATIONS, HANDBOOK).map((o) => o.text)).toEqual([
        "Station level: Generator 1",
        "Station level: Lavatory 1",
        "Station level: Lavatory 2",
        "Station level: Lavatory 3",
    ]);
});

test("offers each trader once, A to Z", () => {
    const options = ruleOptions("trader", QUESTS, STATIONS, HANDBOOK);
    expect(options.map((o) => o.text)).toEqual(["Trader: Jaeger", "Trader: Prapor"]);
    expect(options[1].rule).toEqual(trader);
});
