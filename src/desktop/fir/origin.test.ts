import { expect, test } from "@rstest/core";

import type { FirSection } from "./categories";
import { originParts, originSections, placeKey } from "./origin";
import type { FirOrigin, FirRow, FirSource } from "./types";

const quest = (questId: string, questName: string, traderId: string, traderName: string): FirOrigin => ({
    kind: "quest",
    questId,
    questName,
    traderId,
    traderName,
});
const hideout = (stationId: string, stationName: string, level: number): FirOrigin => ({
    kind: "hideout",
    stationId,
    stationName,
    level,
});
const source = (id: string, origin: FirOrigin, need: number, owned = 0): FirSource => ({
    id,
    kind: origin.kind,
    label: id,
    need,
    owned,
    conditions: [],
    origin,
});
const row = (key: string, name: string, sources: FirSource[]): FirRow => ({
    key,
    kind: "item",
    fir: true,
    name,
    iconLink: null,
    need: sources.reduce((n, s) => n + s.need, 0),
    have: sources.reduce((n, s) => n + s.owned, 0),
    sources,
    itemIds: [key.split(":")[1]],
});

const GUNSMITH = quest("gun", "Gunsmith - Part 1", "t-mech", "Mechanic");
const GPU = row("item:gpu", "GPU", [
    source("o-gun", GUNSMITH, 1),
    source("lav-3", hideout("lav", "Lavatory", 3), 2, 1),
]);
const BOLTS = row("item:bolts", "Bolts", [
    source("o-a", quest("a", "Alpha", "t-prapor", "Prapor"), 1),
    source("gen-1", hideout("gen", "Generator", 1), 1),
    source("o-x", quest("x", "Lost", "", "Unknown trader"), 1),
]);

const tree = (sections: FirSection[]): unknown[] =>
    sections.map((s) => [s.key, s.title, s.rows.map((r) => `${r.name}@${r.part}`), tree(s.children)]);

test("a row splits into one part per origin", () => {
    const parts = originParts(GPU);
    expect(parts.map((p) => [p.key, p.part, p.need, p.have, p.sources.map((s) => s.id)])).toEqual([
        ["item:gpu", "o-gun", 1, 0, ["o-gun"]],
        ["item:gpu", "lav-3", 2, 1, ["lav-3"]],
    ]);
    expect(new Set(parts.map(placeKey)).size).toBe(2);
});

test("two objectives of one quest make two parts under that quest", () => {
    const twice = row("item:gpu", "GPU", [source("o-1", GUNSMITH, 1), source("o-2", GUNSMITH, 2)]);
    const [mechanic] = originSections(originParts(twice), "");
    expect(mechanic.children[0].rows.map(placeKey)).toEqual(["item:gpu#o-1", "item:gpu#o-2"]);
});

test("traders A to Z with their quests, unknown trader last, then the hideout by station and level", () => {
    const sections = originSections([...originParts(GPU), ...originParts(BOLTS)], "");
    expect(tree(sections)).toEqual([
        [
            "origin:trader:t-mech",
            "Mechanic",
            [],
            [["origin:trader:t-mech/quest:gun", "Gunsmith - Part 1", ["GPU@o-gun"], []]],
        ],
        ["origin:trader:t-prapor", "Prapor", [], [["origin:trader:t-prapor/quest:a", "Alpha", ["Bolts@o-a"], []]]],
        ["origin:trader:", "Unknown trader", [], [["origin:trader:/quest:x", "Lost", ["Bolts@o-x"], []]]],
        [
            "origin:hideout",
            "Hideout",
            [],
            [
                [
                    "origin:hideout/station:gen",
                    "Generator",
                    [],
                    [["origin:hideout/station:gen/level:1", "Level 1", ["Bolts@gen-1"], []]],
                ],
                [
                    "origin:hideout/station:lav",
                    "Lavatory",
                    [],
                    [["origin:hideout/station:lav/level:3", "Level 3", ["GPU@lav-3"], []]],
                ],
            ],
        ],
    ]);
    expect(sections[0].children[0].questId).toBe("gun");
});

test("a prefix goes before every key, and counts add up the tree", () => {
    const sections = originSections([...originParts(GPU), ...originParts(BOLTS)], "custom:none/");
    expect(sections[0].key).toBe("custom:none/origin:trader:t-mech");
    const hideoutSection = sections[sections.length - 1];
    expect(hideoutSection.stillNeeded).toBe(2);
    expect(sections[0].stillNeeded).toBe(1);
});
