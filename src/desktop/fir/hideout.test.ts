import { expect, test } from "@rstest/core";

import { STASH_ID, builtLevel, setBuiltLevel } from "./hideout";
import type { FirStation } from "./types";

const level = (n: number, requires: { id: string; level: number }[] = []) => ({
    level: n,
    itemRequirements: [],
    stationLevelRequirements: requires.map((r) => ({ station: { id: r.id }, level: r.level })),
});

const stations: FirStation[] = [
    { id: "vents", name: "Air Filtering Unit", levels: [level(1), level(2, [{ id: "vents", level: 1 }])] },
    { id: "gen", name: "Generator", levels: [level(1, [{ id: "vents", level: 1 }])] },
    { id: STASH_ID, name: "Stash", levels: [level(1), level(2, [{ id: "gen", level: 1 }])] },
    { id: "med", name: "Medstation", levels: [level(1, [{ id: STASH_ID, level: 2 }])] },
];

test("raising a level builds its prerequisites", () => {
    const result = setBuiltLevel(stations, {}, "gen", 1);
    expect(result.built).toEqual({ gen: 1, vents: 1 });
    expect(result.alsoBuilt).toEqual([{ stationId: "vents", level: 1 }]);
});

test("the Stash doesn't pull its own prerequisites", () => {
    const result = setBuiltLevel(stations, {}, STASH_ID, 2);
    expect(result.built).toEqual({ [STASH_ID]: 2 });
    expect(result.alsoBuilt).toEqual([]);
});

test("a Stash level another station needs is built without pulling further", () => {
    const result = setBuiltLevel(stations, {}, "med", 1);
    expect(result.built).toEqual({ med: 1, [STASH_ID]: 2 });
    expect(result.built).not.toHaveProperty("gen");
    expect(result.alsoBuilt).toEqual([{ stationId: STASH_ID, level: 2 }]);
});

test("the cascade never lowers a station", () => {
    const result = setBuiltLevel(stations, { vents: 2 }, "gen", 1);
    expect(result.built).toEqual({ gen: 1, vents: 2 });
    expect(result.alsoBuilt).toEqual([]);
});

test("does not change the levels it receives", () => {
    const built = { gen: 1, vents: 2 };
    const copy = { ...built };
    setBuiltLevel(stations, built, "med", 1);
    setBuiltLevel(stations, built, "vents", 0);
    expect(built).toEqual(copy);
});

test("lowering touches no other station", () => {
    const lowered = setBuiltLevel(stations, { gen: 1, vents: 2 }, "vents", 1);
    expect(lowered.built).toEqual({ gen: 1, vents: 1 });
    expect(lowered.alsoBuilt).toEqual([]);

    const cleared = setBuiltLevel(stations, { gen: 1, vents: 2 }, "vents", 0);
    expect(cleared.built).toEqual({ gen: 1 });
    expect(cleared.built).not.toHaveProperty("vents");
});

test("builtLevel caps at the station's level count", () => {
    expect(builtLevel(stations, { vents: 9 }, "vents")).toBe(2);
    expect(builtLevel(stations, { vents: 1 }, "vents")).toBe(1);
    expect(builtLevel(stations, { vents: 1 }, "nope")).toBe(0);
});
