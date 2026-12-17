import { expect, test } from "@rstest/core";

import { emptyLabelSet } from "../labels/types";
import type { QuestStatus } from "../tracker/types";
import { clampOwned, firRows, MONEY_IDS } from "./needs";
import type { FirData, FirItem, FirQuest, FirStation } from "./types";

const RUB = "5449016a4bdc2d6f028b456f";

type Objective = FirQuest["objectives"][number];
const give = (id: string, items: string[], count: number, extra: Partial<Objective> = {}): Objective => ({
    id,
    type: "giveItem",
    foundInRaid: true,
    count,
    items: items.map((itemId) => ({ id: itemId })),
    ...extra,
});

const QUESTS: FirQuest[] = [
    {
        id: "A",
        name: "A name",
        factionName: "USEC",
        trader: { id: "t-prapor", name: "Prapor" },
        objectives: [
            give("o1", ["bolts"], 3),
            { id: "o1f", type: "findItem", foundInRaid: true, count: 3, items: [{ id: "bolts" }] },
            give("o2", ["fan"], 4, { foundInRaid: false }),
            { id: "o3", type: "giveQuestItem", count: 1, items: [{ id: "qitem" }] },
            give("o4", ["fan", "bolts", "gpu", "tape"], 2, { minDurability: 50 }),
            give("o6", ["fan", "gpu"], 1, { foundInRaid: false }),
        ],
    },
    {
        id: "B",
        name: "B name",
        factionName: "Any",
        trader: { name: "Skier" },
        objectives: [give("o5", ["bolts"], 1)],
    },
    { id: "C", name: "C name", factionName: "BEAR", trader: {}, objectives: [give("oc", ["bolts"], 9)] },
    { id: "D", name: "D name", factionName: "Any", trader: {}, objectives: [give("od", ["bolts"], 9)] },
    { id: "E", name: "E name", factionName: "Any", trader: {}, objectives: [give("oe", ["bolts"], 9)] },
];

const status = (state: QuestStatus["state"]): QuestStatus => ({ state, source: "log" });
const STATUSES = new Map<string, QuestStatus>([
    ["A", status("accepted")],
    ["B", status("locked")],
    ["C", status("available")],
    ["D", status("turnedIn")],
    ["E", status("failed")],
]);

const ITEMS: FirItem[] = [
    { id: "bolts", name: "Bolts", shortName: "Bolts", iconLink: "bolts.png" },
    { id: "fan", name: "Fan", shortName: "Fan", iconLink: "fan.png" },
    { id: "gpu", name: "GPU", shortName: "GPU", iconLink: "gpu.png" },
    { id: "tape", name: "Tape", shortName: "Tape", iconLink: "tape.png" },
];

const req = (id: string, item: string, count: number, fir: boolean) => ({
    id,
    item: { id: item },
    count,
    attributes: fir ? [{ name: "foundInRaid", value: true }] : [],
});
const STATIONS: FirStation[] = [
    {
        id: "vents",
        name: "Vents",
        levels: [
            {
                level: 1,
                itemRequirements: [req("vents-1-0", "fan", 2, true), req("vents-1-1", RUB, 100000, false)],
                stationLevelRequirements: [],
            },
            { level: 2, itemRequirements: [req("vents-2-0", "fan", 5, false)], stationLevelRequirements: [] },
        ],
    },
    {
        id: "gen",
        name: "Generator",
        levels: [{ level: 1, itemRequirements: [req("gen-1-0", "bolts", 1, true)], stationLevelRequirements: [] }],
    },
    { id: "stash", name: "Stash", levels: [] },
    { id: "med", name: "Medstation", levels: [] },
];

const fir = (extra: Partial<FirData> = {}): FirData => ({
    built: {},
    owned: {},
    showNonFir: false,
    categories: emptyLabelSet,
    rules: {},
    ignoredQuests: [],
    ...extra,
});
const rows = (data: FirData, search?: string, items: FirItem[] = ITEMS) =>
    firRows({ quests: QUESTS, stations: STATIONS, items, statuses: STATUSES, faction: "USEC", fir: data }, search);
const row = (data: FirData, key: string) => rows(data).find((r) => r.key === key);
const sourceIds = (data: FirData) => rows(data).flatMap((r) => r.sources.map((s) => s.id));

test("sums FIR deliveries of one item across quests and hideout", () => {
    const bolts = row(fir(), "item:bolts");
    expect(bolts?.fir).toBe(true);
    expect(bolts?.need).toBe(5);
    expect(bolts?.sources.map((s) => s.id)).toEqual(["o1", "o5", "gen-1-0"]);
    expect(bolts?.sources[0].label).toBe("A name (Prapor)");
    expect(bolts?.sources[2].label).toBe("Generator level 1");
});

test("leaves out findItem and quest items", () => {
    for (const showNonFir of [true, false]) {
        const ids = sourceIds(fir({ showNonFir }));
        expect(ids).not.toContain("o1f");
        expect(ids).not.toContain("o3");
    }
});

test("drops other-faction, turned-in and failed quests but keeps locked ones", () => {
    const ids = sourceIds(fir({ showNonFir: true }));
    for (const id of ["oc", "od", "oe"]) expect(ids).not.toContain(id);
    expect(ids).toContain("o5");
});

test("gives an any-of delivery its own row", () => {
    const any = row(fir(), "anyOf:o4");
    expect(any?.fir).toBe(true);
    expect(any?.kind).toBe("anyOf");
    expect(any?.name).toBe("Any of: Fan, Bolts, GPU +1");
    expect(any?.need).toBe(2);
    expect(any?.sources[0].conditions).toEqual(["durability ≥ 50%"]);
    expect(row(fir(), "item:fan")?.sources.map((s) => s.id)).toEqual(["vents-1-0"]);
    expect(row(fir(), "item:bolts")?.sources.map((s) => s.id)).not.toContain("o4");
});

test("never lists money", () => {
    expect(MONEY_IDS).toContain(RUB);
    expect(rows(fir({ showNonFir: true })).some((r) => r.key.endsWith(RUB))).toBe(false);
    expect(sourceIds(fir({ showNonFir: true }))).not.toContain("vents-1-1");
});

test("non-FIR needs get their own rows", () => {
    const off = rows(fir({ showNonFir: false }));
    expect(off.some((r) => !r.fir)).toBe(false);
    expect(off.some((r) => r.key.startsWith("nonFir:") || r.key === "anyOf:o6")).toBe(false);
    expect(off.find((r) => r.key === "item:fan")?.need).toBe(2);

    const on = rows(fir({ showNonFir: true }));
    const nonFir = on.find((r) => r.key === "nonFir:fan");
    expect(nonFir?.fir).toBe(false);
    expect(nonFir?.need).toBe(9);
    expect(nonFir?.sources.map((s) => s.id)).toEqual(["o2", "vents-2-0"]);
    expect(on.find((r) => r.key === "anyOf:o6")?.fir).toBe(false);
    expect(on.find((r) => r.key === "item:fan")?.need).toBe(2);
});

test("built levels drop out and come back with their owned counts", () => {
    const owned = { "gen-1-0": 1 };
    const built = row(fir({ owned, built: { gen: 1, vents: 1 } }), "item:bolts");
    expect(built?.need).toBe(4);
    expect(built?.have).toBe(0);
    expect(built?.sources.map((s) => s.id)).not.toContain("gen-1-0");

    const unbuilt = row(fir({ owned, built: {} }), "item:bolts");
    expect(unbuilt?.need).toBe(5);
    expect(unbuilt?.have).toBe(1);
});

test("caps owned at each source's need", () => {
    const bolts = row(fir({ owned: { o1: 7 } }), "item:bolts");
    expect(bolts?.sources[0].owned).toBe(3);
    expect(bolts?.have).toBe(3);
});

test("searches item names and source labels", () => {
    expect(rows(fir(), "bolt").map((r) => r.key)).toContain("item:bolts");
    const generator = rows(fir(), "generator");
    expect(generator.length).toBeGreaterThan(0);
    expect(generator.every((r) => r.sources.some((s) => s.label.includes("Generator")))).toBe(true);
    expect(generator.map((r) => r.key)).toEqual(["item:bolts"]);
});

test("puts rows still needed first, then by name", () => {
    const list = rows(fir({ owned: { "vents-1-0": 2 } }));
    const keys = list.map((r) => r.key);
    expect(keys).toEqual(["anyOf:o4", "item:bolts", "item:fan"]);
    expect(list[list.length - 1].have).toBe(list[list.length - 1].need);
});

test("falls back to the id for an unknown item", () => {
    const list = rows(
        fir(),
        undefined,
        ITEMS.filter((i) => i.id !== "bolts"),
    );
    const bolts = list.find((r) => r.key === "item:bolts");
    expect(bolts?.name).toBe("bolts");
    expect(bolts?.iconLink).toBeNull();
});

test("a row lists the items it accepts", () => {
    expect(row(fir(), "item:bolts")?.itemIds).toEqual(["bolts"]);
    expect(row(fir(), "anyOf:o4")?.itemIds).toEqual(["fan", "bolts", "gpu", "tape"]);
});

test("clampOwned", () => {
    expect(clampOwned("4", 3)).toBe(3);
    expect(clampOwned(-2, 3)).toBe(0);
    expect(clampOwned("x", 3)).toBe(0);
    expect(clampOwned(1.7, 3)).toBe(1);
});

test("quest sources carry their quest and trader", () => {
    const o1 = row(fir(), "item:bolts")?.sources.find((s) => s.id === "o1");
    expect(o1?.origin).toEqual({
        kind: "quest",
        questId: "A",
        questName: "A name",
        traderId: "t-prapor",
        traderName: "Prapor",
    });
    const d = rows(fir())
        .flatMap((r) => r.sources)
        .find((s) => s.id === "o5");
    expect(d?.origin).toEqual({ kind: "quest", questId: "B", questName: "B name", traderId: "", traderName: "Skier" });
});

test("hideout sources carry their station and level", () => {
    const fan = rows(fir({ showNonFir: true })).find((r) => r.key === "nonFir:fan");
    const vents2 = fan?.sources.find((s) => s.id === "vents-2-0");
    expect(vents2?.origin).toEqual({ kind: "hideout", stationId: "vents", stationName: "Vents", level: 2 });
});

test("an ignored quest's needs drop out", () => {
    const list = rows(fir({ ignoredQuests: ["A"] }));
    const sources = list.flatMap((r) => r.sources);
    expect(sources.some((s) => s.origin.kind === "quest" && s.origin.questId === "A")).toBe(false);
    expect(list.some((r) => r.key === "anyOf:o4")).toBe(false);
    expect(row(fir({ ignoredQuests: ["A"] }), "item:bolts")?.sources.map((s) => s.id)).toEqual(["o5", "gen-1-0"]);
});

test("owned counts of an ignored quest come back when restored", () => {
    const owned = { o1: 2 };
    expect(row(fir({ owned, ignoredQuests: ["A"] }), "item:bolts")?.have).toBe(0);
    const bolts = row(fir({ owned, ignoredQuests: [] }), "item:bolts");
    expect(bolts?.sources.find((s) => s.id === "o1")?.owned).toBe(2);
});
