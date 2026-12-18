import { expect, test } from "@rstest/core";

import { baseMapKey, mapIndex, questMaps } from "./quest-maps";

const index = mapIndex([
    { id: "m-customs", name: "Customs", normalizedName: "customs" },
    { id: "m-woods", name: "Woods", normalizedName: "woods" },
    { id: "m-factory", name: "Factory", normalizedName: "factory" },
    { id: "m-night", name: "Night Factory", normalizedName: "night-factory" },
    { id: "m-infected", name: "Infected Factory", normalizedName: "infected-factory" },
    { id: "m-gz", name: "Ground Zero", normalizedName: "ground-zero" },
    { id: "m-gz21", name: "Ground Zero 21+", normalizedName: "ground-zero-21" },
    { id: "m-orphan", name: "Orphan Night", normalizedName: "the-lab-dark" },
]);

const on = (...ids: string[]) => ({ maps: ids.map((id) => ({ id })) });

test("joins the quest's map and its objectives' maps", () => {
    const quest = { map: { id: "m-woods" }, objectives: [on("m-customs"), on("m-woods")] };
    expect(questMaps(quest, index)).toEqual([
        { key: "customs", name: "Customs" },
        { key: "woods", name: "Woods" },
    ]);
});

test("variants count as their base map", () => {
    expect(questMaps({ objectives: [on("m-factory", "m-night")] }, index)).toEqual([
        { key: "factory", name: "Factory" },
    ]);
    expect(questMaps({ objectives: [on("m-gz21")] }, index)).toEqual([{ key: "ground-zero", name: "Ground Zero" }]);
    expect(questMaps({ objectives: [on("m-infected")] }, index)).toEqual([{ key: "factory", name: "Factory" }]);
});

test("a variant whose base map is missing keeps its own key", () => {
    expect(questMaps({ objectives: [on("m-orphan")] }, index)).toEqual([{ key: "the-lab-dark", name: "Orphan Night" }]);
});

test("a key that is no map stays as it is", () => {
    expect(baseMapKey("constructor")).toBe("constructor");
});

test("a quest without maps has none", () => {
    expect(questMaps({ map: null, objectives: [{}, { maps: [] }] }, index)).toEqual([]);
});

test("an unknown map has a name", () => {
    expect(questMaps({ objectives: [on("nope")] }, index)).toEqual([{ key: "unknown", name: "Unknown map" }]);
});
