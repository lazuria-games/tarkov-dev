import { expect, test } from "@rstest/core";

import { objectivePins, pinMaps, pinTargets, targetMapKey, type PinObjective, type Position } from "./quest-pins";

const maps = pinMaps([
    { id: "m-customs", name: "Customs", normalizedName: "customs" },
    { id: "m-woods", name: "Woods", normalizedName: "woods" },
    { id: "m-night", name: "Night Factory", normalizedName: "night-factory" },
    { id: "m-factory", name: "Factory", normalizedName: "factory" },
    { id: "m-gz", name: "Ground Zero", normalizedName: "ground-zero" },
    { id: "m-gz21", name: "Ground Zero 21+", normalizedName: "ground-zero-21" },
    { id: "m-tutorial", name: "Ground Zero Tutorial", normalizedName: "ground-zero-tutorial" },
]);

const at = (x: number): Position => ({ x, y: 0, z: x + 1 });
const zone = (mapId: string, x = 1) => ({ id: `z-${mapId}-${x}`, map: { id: mapId }, position: at(x) });
const objective = (extra: Partial<PinObjective>): PinObjective => ({ id: "o1", ...extra });

test("groups a base map and its variant into one target", () => {
    const o = objective({ zones: [zone("m-gz21"), zone("m-gz")] });
    expect(pinTargets(o, maps)).toEqual([
        { key: "ground-zero", name: "Ground Zero", mapKeys: ["ground-zero", "ground-zero-21"] },
    ]);
});

test("lists targets A to Z", () => {
    const o = objective({ zones: [zone("m-woods"), zone("m-customs")] });
    expect(pinTargets(o, maps).map((t) => t.key)).toEqual(["customs", "woods"]);
});

test("a variant alone is a target of its base map", () => {
    expect(pinTargets(objective({ zones: [zone("m-night")] }), maps)).toEqual([
        { key: "factory", name: "Factory", mapKeys: ["night-factory"] },
    ]);
});

test("unknown and undrawn maps give no target", () => {
    expect(pinTargets(objective({ zones: [zone("m-nowhere"), zone("m-tutorial")] }), maps)).toEqual([]);
});

test("an objective without pins has no target", () => {
    expect(pinTargets(objective({}), maps)).toEqual([]);
});

test("an item with two positions on one map gives two pins, items first", () => {
    const o = objective({
        zones: [zone("m-woods")],
        possibleLocations: [{ map: { id: "m-woods" }, positions: [at(1), at(2)] }],
    });
    const pins = objectivePins(o);
    expect(pins.map((p) => p.kind)).toEqual(["item", "item", "zone"]);
    expect(objectivePins(o, "m-customs")).toEqual([]);
});

// The API lists some zones twice.
test("pins at the same point of a map count once", () => {
    const o = objective({
        zones: [zone("m-woods"), zone("m-woods"), zone("m-woods", 2), zone("m-customs")],
        possibleLocations: [{ map: { id: "m-woods" }, positions: [at(1), at(1)] }],
    });
    expect(objectivePins(o).map((p) => [p.kind, p.mapId, p.position.x])).toEqual([
        ["item", "m-woods", 1],
        ["zone", "m-woods", 1],
        ["zone", "m-woods", 2],
        ["zone", "m-customs", 1],
    ]);
});

test("a zone keeps its outline and heights", () => {
    const o = objective({ zones: [{ ...zone("m-woods"), outline: [at(3)], top: 5, bottom: 1 }] });
    expect(objectivePins(o, "m-woods")[0]).toMatchObject({ outline: [at(3)], top: 5, bottom: 1 });
});

test("targetMapKey picks the last map when it is one of them, else the first", () => {
    expect(targetMapKey(["ground-zero", "ground-zero-21"], "ground-zero-21")).toBe("ground-zero-21");
    expect(targetMapKey(["ground-zero", "ground-zero-21"], "woods")).toBe("ground-zero");
});
