import { afterEach, beforeEach, expect, test } from "@rstest/core";
import L from "leaflet";

import rawMaps from "../../data/maps.json";
import "../../modules/leaflet-control-groupedlayer.js";
import { baseMapKey } from "../quests/quest-maps";
import { floorLabel, floorOf, floorsOf, shownFloor, showFloor } from "./floors";

let map: L.Map;

beforeEach(() => {
    const element = document.createElement("div");
    document.body.append(element);
    map = L.map(element, { crs: L.CRS.Simple }).setView([0, 0], 2);
    map.layerControl = L.control.groupedLayers(null, null, { collapsed: false }).addTo(map);
    for (const name of ["2nd Floor", "Underground"]) {
        const layer = L.layerGroup();
        Object.assign(layer.options, { layerType: "level", overlay: true, name });
        map.layerControl.addOverlay(layer, name, { groupKey: "Levels", groupName: "Levels" });
    }
    map.layerControl.addOverlay(L.layerGroup().addTo(map), "PMC", { groupKey: "Spawns", groupName: "Spawns" });
});

afterEach(() => {
    map.remove();
    document.body.replaceChildren();
});

test("a map has its floors, a variant those of its base map", () => {
    expect(floorsOf("customs")).toEqual(["2nd Floor", "3rd Floor", "4th Floor", "Underground"]);
    expect(floorsOf("night-factory")).toEqual(floorsOf("factory"));
    expect(floorsOf("factory")).not.toEqual([]);
    expect(floorsOf("woods")).toEqual([]);
    expect(floorsOf("nowhere")).toEqual([]);
});

test("a floor the map lacks counts as the main one", () => {
    expect(floorOf({ floor: "2nd Floor" }, ["2nd Floor"])).toBe("2nd Floor");
    expect(floorOf({ floor: "9th Floor" }, ["2nd Floor"])).toBeNull();
    expect(floorOf({ floor: null }, ["2nd Floor"])).toBeNull();
    expect(floorLabel(null)).toBe("Ground");
    expect(floorLabel("2nd Floor")).toBe("2nd Floor");
});

test("showing a floor takes the other one away, and null takes both", () => {
    expect(shownFloor(map)).toBeNull();
    showFloor(map, "2nd Floor");
    expect(shownFloor(map)).toBe("2nd Floor");
    showFloor(map, "Underground");
    expect(shownFloor(map)).toBe("Underground");
    const [second] = map.layerControl._layers;
    expect(map.hasLayer(second.layer)).toBe(false);
    showFloor(map, null);
    expect(shownFloor(map)).toBeNull();
});

// Own pins are kept by the base map: one this list lacks would hide them on its variants.
test("every variant in maps.json has its base map", () => {
    for (const { key, altMaps } of rawMaps.flatMap(
        (group) => group.maps as { key: string; projection: string; altMaps?: string[] }[],
    )) {
        for (const variant of altMaps ?? []) {
            expect([variant, baseMapKey(variant)]).toEqual([variant, key]);
        }
    }
});
