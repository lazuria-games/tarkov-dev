import { expect, rs, test } from "@rstest/core";
import L from "leaflet";

import { pinPlace } from "./pin-place";
import { addPopupControls, type PopupObjective, questPopup } from "./pin-popup";

const position = { x: 10.5, y: 3, z: -20.25 };
const actions = { isTicked: () => false, onTick: rs.fn(), onOpenQuest: rs.fn() };
const quest = { id: "q1", name: "Debut" };

const element = (html: string) => {
    const content = document.createElement("div");
    content.innerHTML = html;
    return content;
};
const pin = (options: Record<string, unknown> = {}) => L.marker([-20.25, 10.5], { position, ...options });

test.each([
    ["spawn_pmc", "spawn"],
    ["spawn_sniper_scav", "spawn"],
    ["spawn_cultist-priest", "spawn"],
    ["container_weapon-box", "container"],
    ["hazard_minefield", "hazard"],
    ["hazard_mortar", "hazard"],
    ["extract_pmc", "extract_pmc"],
    ["extract_scav", "extract_scav"],
    ["extract_shared", "extract_shared"],
    ["extract_transit", "transit"],
    ["stationarygun", "stationarygun"],
    ["btr-stop", "btr-stop"],
    ["switch", "switch"],
    ["lock", "lock"],
])("a pin of the layer %s is a %s", (layerKey, kind) => {
    expect(pinPlace(pin({ title: "Its name" }), layerKey, "customs")).toEqual({
        place: { kind: "pin", pin: kind, map: "customs", position },
        name: "Its name",
    });
});

test("loose loot is one kind in every category", () => {
    const loot = pin({ title: "Info items", categories: ["info-items", "keys"] });
    for (const category of ["info-items", "keys", "lock"]) {
        expect(pinPlace(loot, category, "customs")).toMatchObject({ place: { kind: "pin", pin: "loose-loot" } });
    }
    expect(pinPlace(pin({ title: "Salewa", categories: [] }), "medical-supplies", "customs")).not.toBeNull();
});

test("place names and the player aren't pins", () => {
    for (const layerKey of ["place-names", "player-position", "player-trail", "info-items", undefined]) {
        expect(pinPlace(pin({ title: "Dorms" }), layerKey, "customs")).toBeNull();
    }
});

test("a marker without a place in the game isn't a pin", () => {
    expect(pinPlace(L.marker([0, 0], { title: "Crate" }), "container_crate", "customs")).toBeNull();
    const marker = L.marker([0, 0]).bindPopup(questPopup(quest, { id: "o1", description: "" }, "zone", actions));
    expect(pinPlace(marker, "quest_objective", "customs")).toBeNull();
});

test("variants of a map count as their base map", () => {
    expect(pinPlace(pin(), "lock", "night-factory")).toMatchObject({ place: { map: "factory" } });
});

test("only the position is kept of a BTR stop", () => {
    const stop = { name: "Crossroads", ...position };
    expect(pinPlace(pin({ position: stop, title: "BTR Stop: Crossroads" }), "btr-stop", "woods")).toEqual({
        place: { kind: "pin", pin: "btr-stop", map: "woods", position },
        name: "BTR Stop: Crossroads",
    });
});

test("a quest pin is known by its popup", () => {
    const objective: PopupObjective = { id: "o1", description: "Find the package" };
    const expected = {
        place: { kind: "objectivePin", objectiveId: "o1", map: "customs", position },
        name: "Debut: Find the package",
    };
    // The page's own, decorated by the app.
    const content = element("<a>Debut</a><div>- Find the package</div>");
    addPopupControls(content, content.querySelector("a")!, quest, objective, actions);
    const pagePin = pin({ title: "Find the package" }).bindPopup(L.popup().setContent(content));
    expect(pinPlace(pagePin, "quest_objective", "customs")).toEqual(expected);
    expect(pinPlace(pagePin, undefined, "customs")).toEqual(expected);

    const appPin = pin({ title: "Debut" }).bindPopup(questPopup(quest, objective, "zone", actions));
    expect(pinPlace(appPin, undefined, "customs")).toEqual(expected);

    const item = { ...objective, description: "", questItem: { name: "Secure case" } };
    const itemPin = pin().bindPopup(questPopup(quest, item, "item", actions));
    expect(pinPlace(itemPin, "quest_item", "customs")?.name).toBe("Debut: Secure case");

    // Without its controls there is no telling whose pin it is.
    expect(pinPlace(pin({ title: "Find it" }), "quest_objective", "customs")).toBeNull();
});

test("a pin without a title is named by its popup", () => {
    const nameOf = (marker: L.Marker) => pinPlace(marker, "switch", "customs")?.name;
    // Each block of the page's popups is a line of its own.
    const content = element("<div><strong>Power switch</strong></div>\n<div>Activates:</div><div>ZB-013</div>");
    expect(nameOf(pin().bindPopup(L.popup().setContent(content)))).toBe("Power switch Activates: ZB-013");
    expect(nameOf(pin().bindPopup("<strong>Power &amp; light</strong>"))).toBe("Power & light");
    expect(nameOf(pin().bindPopup(() => content))).toBe("Power switch Activates: ZB-013");
    expect(nameOf(pin().bindPopup("x".repeat(100)))).toBe(`${"x".repeat(80)}…`);
    expect(nameOf(pin().bindPopup(element(" ")))).toBe("switch");
    expect(nameOf(pin())).toBe("switch");
});

test("an own pin is known by its id, and needs no position of the game", () => {
    const own = L.marker([1, 2], { title: "Sniper <here>", ownPin: { id: "a", map: "customs" } });
    const expected = { place: { kind: "ownPin", pinId: "a", map: "customs" }, name: "Sniper <here>" };
    expect(pinPlace(own, "own_Hazards", "customs")).toEqual(expected);
    expect(pinPlace(own, undefined, "customs")).toEqual(expected);
    // Loose loot is known by its categories, which own pins have for the page's sake.
    const loot = L.marker([1, 2], { title: "Ammo", ownPin: { id: "b", map: "woods" }, categories: [] });
    expect(pinPlace(loot, "own_Loose Loot", "woods")).toMatchObject({ place: { kind: "ownPin", pinId: "b" } });
});
