import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import L from "leaflet";

import "../../modules/leaflet-control-groupedlayer.js";
import "../../modules/leaflet-control-map-search.js";
import { shownFloor, showFloor } from "./floors";
import { type OwnPinLayers, showOwnPins } from "./own-pin-layers";
import { defaultLook, type OwnPin, type PinGroup } from "./types";

const FLOORS = ["2nd Floor", "Underground"];
const SETTINGS = "savedMapSettings";

let map: L.Map;
let layers: OwnPinLayers | null;
let edited: string[];
let copied: string[];

beforeEach(() => {
    localStorage.clear();
    const element = document.createElement("div");
    // jsdom measures everything 0×0, and Leaflet pans a popup into view.
    Object.defineProperties(element, { clientWidth: { value: 800 }, clientHeight: { value: 600 } });
    document.body.append(element);
    // Leaflet doesn't recognize jsdom's SVG by itself.
    const renderer = new L.SVG();
    map = L.map(element, { crs: L.CRS.Simple, minZoom: 1, maxZoom: 5, renderer }).setView([0, 0], 2);
    renderer.addTo(map); // Leaflet keeps it on the map after its last path
    // As the page makes it.
    map.layerControl = L.control
        .groupedLayers(null, null, {
            collapsed: false,
            groupCheckboxes: true,
            groupsCollapsable: true,
            exclusiveOptionalGroups: ["Levels"],
            sortLayers: false,
        })
        .addTo(map);
    for (const name of FLOORS) {
        map.layerControl.addOverlay(floorLayer(name), name, { groupName: "Levels" });
    }
    addPageRow("PMC", "Spawns");
    layers = null;
    edited = [];
    copied = [];
});

afterEach(() => {
    layers?.stop();
    map.remove();
    document.body.replaceChildren();
    rs.restoreAllMocks();
});

const floorLayer = (name: string) => {
    const layer = L.layerGroup();
    Object.assign(layer.options, { layerType: "level", overlay: true, name });
    return layer;
};
const addPageRow = (name: string, group: string) =>
    map.layerControl.addOverlay(L.layerGroup().addTo(map), name, { groupKey: group, groupName: group });

const pin = (id: string, more: Partial<OwnPin> = {}): OwnPin => ({
    ...defaultLook,
    id,
    map: "customs",
    name: `Pin ${id}`,
    floor: null,
    spot: { x: 10, z: 20 },
    ...more,
});
const inGroup = (id: string, group: PinGroup) => pin(id, { group });

const start = (pins: OwnPin[], floors = FLOORS) => {
    layers = showOwnPins(map, { floors, onEdit: (id) => edited.push(id), onCopy: (id) => copied.push(id) });
    layers.update(pins, null);
    return layers;
};

const container = () => map.layerControl.getContainer();
const groupElement = (group: string) => container().querySelector<HTMLElement>(`[data-key="${group}"]`);
const rowsOf = (group: string) =>
    [...(groupElement(group)?.querySelectorAll("label:not(.leaflet-control-layers-group-label)") ?? [])].map((row) =>
        row.textContent?.trim(),
    );
const boxOf = (group: string) =>
    [...groupElement(group)!.querySelectorAll<HTMLInputElement>("input.leaflet-control-layers-selector")].pop()!;
const markers = () => {
    const found: L.Marker[] = [];
    map.eachLayer((layer) => {
        if (layer instanceof L.Marker) found.push(layer);
    });
    return found;
};
const markerOf = (id: string) => markers().find((marker) => marker.options.title === `Pin ${id}`)!;
const shownIds = () =>
    markers()
        .map((marker) => (marker.options.ownPin as { id: string }).id)
        .sort();
const paths = () => [...map.getContainer().querySelectorAll<SVGPathElement>("path.leaflet-interactive")];
const popup = () => map.getContainer().querySelector<HTMLElement>(".leaflet-popup-content");
const click = (element: Element) => element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
const faded = (element: Element) => element.classList.contains("desktop-off-floor");
const save = (settings: object) => localStorage.setItem(SETTINGS, JSON.stringify(settings));
const wait = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));

const area = { kind: "area" as const, points: [pin("").spot, { x: 30, z: 20 }, { x: 30, z: 40 }] };

test("each group with pins gets one row My pins, pins without a group go to Customized", () => {
    start([inGroup("a", "Spawns"), inGroup("b", "Spawns"), inGroup("c", "Loose Loot"), pin("d")]);
    expect(rowsOf("Spawns")).toEqual(["PMC", "My pins"]);
    expect(rowsOf("Loose Loot")).toEqual(["My pins"]);
    expect(rowsOf("Customized")).toEqual(["My pins"]);
    expect(groupElement("Hazards")).toBeNull();
    expect(shownIds()).toEqual(["a", "b", "c", "d"]);
    expect(markerOf("a").getLatLng()).toMatchObject({ lat: 20, lng: 10 });
    // The page saves the choice under the layer's own key.
    const keys = map.layerControl._layers.map(({ key, layer }) => [key, (layer as L.LayerGroup).key]);
    expect(keys).toContainEqual(["own_Spawns", "own_Spawns"]);
    expect(keys).toContainEqual(["own_Customized", "own_Customized"]);
});

test("pins are above the map's, shapes below them", () => {
    start([pin("a", { shape: area })]);
    expect(markerOf("a").getElement()!.closest<HTMLElement>(".leaflet-pane")!.style.zIndex).toBe("610");
    let pane = "";
    map.eachLayer((layer) => {
        if (layer.options.weight) pane = String(layer.options.pane);
    });
    expect(map.getPane(pane)?.style.zIndex).toBe("410"); // jsdom draws it elsewhere
});

test("the row goes with its last pin", () => {
    const a = inGroup("a", "Spawns");
    const b = inGroup("b", "Spawns");
    const { update } = start([a, b, pin("c")]);
    update([b], null);
    expect(rowsOf("Spawns")).toEqual(["PMC", "My pins"]);
    expect(groupElement("Customized")).toBeNull();
    update([], null);
    expect(rowsOf("Spawns")).toEqual(["PMC"]);
    expect(markers()).toEqual([]);
});

test("a pin goes to the row of its new group", () => {
    const { update } = start([inGroup("a", "Spawns")]);
    update([inGroup("a", "Hazards")], null);
    expect(rowsOf("Spawns")).toEqual(["PMC"]);
    expect(rowsOf("Hazards")).toEqual(["My pins"]);
    expect(shownIds()).toEqual(["a"]);
});

test("rows the page throws away come back, after the page's", async () => {
    start([inGroup("a", "Spawns"), pin("b")]);
    const marker = markerOf("a");
    map.layerControl.removeGroupFromMap("Spawns");
    expect(shownIds()).toEqual(["b"]);
    addPageRow("PMC", "Spawns");
    addPageRow("Scav", "Spawns");
    await wait();
    expect(rowsOf("Spawns")).toEqual(["PMC", "Scav", "My pins"]);
    expect(shownIds()).toEqual(["a", "b"]);
    expect(markerOf("a")).toBe(marker);
    expect(boxOf("Spawns").checked).toBe(true);
});

test("a row the page adds later goes before ours", async () => {
    start([inGroup("a", "Tasks")]);
    addPageRow("Item", "Tasks");
    addPageRow("Objective", "Tasks");
    await wait();
    expect(rowsOf("Tasks")).toEqual(["Item", "Objective", "My pins"]);
    expect(shownIds()).toEqual(["a"]);
});

test("a row turned off before stays off, and its pins off the map", async () => {
    save({ hiddenLayers: ["own_Spawns"] });
    start([inGroup("a", "Spawns"), pin("b")]);
    expect(shownIds()).toEqual(["b"]);
    expect(boxOf("Spawns").checked).toBe(false);
    map.layerControl.removeGroupFromMap("Spawns");
    await wait();
    expect(rowsOf("Spawns")).toEqual(["My pins"]);
    expect(shownIds()).toEqual(["b"]);
});

test.each(["{broken", "null", "[]", '{"hiddenLayers": 5, "collapsedGroups": null}'])(
    "saved settings that are %s turn nothing off",
    (text) => {
        localStorage.setItem(SETTINGS, text);
        start([pin("a")]);
        expect(shownIds()).toEqual(["a"]);
    },
);

test("a row turned off by hand stays off when the page draws again, and on again too", async () => {
    start([inGroup("a", "Spawns")]);
    boxOf("Spawns").click();
    expect(shownIds()).toEqual([]);
    map.layerControl.removeGroupFromMap("Spawns");
    await wait();
    expect(shownIds()).toEqual([]);
    expect(boxOf("Spawns").checked).toBe(false);

    // With the whole group.
    groupElement("Spawns")!.querySelector<HTMLInputElement>(".leaflet-control-layers-group-selector")!.click();
    expect(shownIds()).toEqual(["a"]);
    map.layerControl.removeGroupFromMap("Spawns");
    await wait();
    expect(shownIds()).toEqual(["a"]);
});

// The page brings back loose loot that is in another category too, and reads every layer's categories.
test("turning own loose loot off doesn't break the page's listener", () => {
    const seen: unknown[] = [];
    map.on("overlayremove", ({ layer }: { layer: L.LayerGroup }) => {
        layer.eachLayer((inner) => seen.push(inner.options.categories));
    });
    start([pin("a", { group: "Loose Loot", shape: area })]);
    boxOf("Loose Loot").click();
    expect(shownIds()).toEqual([]);
    expect(seen).toEqual([[], []]); // pin and shape
});

test("a group closed before is closed, and closing one lasts when the rows change", () => {
    save({ collapsedGroups: ["Customized"] });
    const a = pin("a");
    const { update } = start([a]);
    const closed = (group: string) => groupElement(group)!.classList.contains("collapsed");
    const toggle = (group: string) =>
        groupElement(group)!.querySelector<HTMLElement>(".leaflet-control-layers-group-name")!.click();
    expect(closed("Customized")).toBe(true);
    expect(closed("Spawns")).toBe(false);
    toggle("Customized");
    toggle("Spawns");
    toggle("undefined"); // the floors', which the page gives no key
    update([a, inGroup("b", "Hazards")], null);
    expect(closed("undefined")).toBe(true);
    expect(closed("Customized")).toBe(false);
    expect(closed("Spawns")).toBe(true);
});

test("showRow turns a hidden row on for good", async () => {
    save({ hiddenLayers: ["own_Spawns", "own_Customized"] });
    const toggled = rs.fn();
    container().addEventListener("layerToggle", (event) => toggled((event as CustomEvent).detail));
    const { showRow, update } = start([inGroup("a", "Spawns")]);
    showRow("Spawns");
    expect(toggled.mock.calls).toEqual([[{ key: "own_Spawns", checked: true }]]);
    expect(shownIds()).toEqual(["a"]);
    expect(boxOf("Spawns").checked).toBe(true);
    // The page saves it a moment later.
    map.layerControl.removeGroupFromMap("Spawns");
    await wait();
    expect(shownIds()).toEqual(["a"]);

    // Also for a row that is only made after that.
    showRow(null);
    update([inGroup("a", "Spawns"), pin("b")], null);
    expect(shownIds()).toEqual(["a", "b"]);
    showRow(null);
    expect(toggled).toHaveBeenCalledTimes(2);
});

test("a shape is drawn with its width, opacity and fill", () => {
    const look = { color: "#00ff00", width: 7, opacity: 80 };
    const attributes = () => {
        const [path] = paths();
        return ["stroke", "stroke-width", "stroke-opacity", "fill", "fill-opacity"].map((name) =>
            path.getAttribute(name),
        );
    };
    const { update } = start([pin("a", { ...look, shape: area })]);
    expect(attributes()).toEqual(["#00ff00", "7", "0.8", "#00ff00", "0.2"]);
    expect(paths()[0].getAttribute("d")).toMatch(/[zx]$/); // closed; an x in jsdom

    update([pin("a", { ...look, shape: area, filled: false })], null);
    expect(attributes().slice(0, 4)).toEqual(["#00ff00", "7", "0.8", "none"]);

    update([pin("a", { ...look, shape: { kind: "circle", radius: 5 } })], null);
    expect(attributes()).toEqual(["#00ff00", "7", "0.8", "#00ff00", "0.2"]);

    update([pin("a", { ...look, shape: { kind: "line", points: [{ x: 30, z: 20 }] } })], null);
    expect(attributes()[3]).toBe("none"); // filled counts for closed shapes only
    expect(paths()[0].getAttribute("d")).not.toMatch(/[zx]$/);

    update([pin("a", look)], null);
    expect(paths()).toEqual([]);
});

test("another floor fades pin and shape, back on their floor they don't", () => {
    const upstairs = pin("a", { floor: "2nd Floor", shape: area });
    start([upstairs, pin("b"), pin("c", { floor: "9th Floor" })]); // the map lacks the last one: main
    const state = () => [...["a", "b", "c"].map((id) => markerOf(id).getElement()!), ...paths()].map(faded);
    expect(state()).toEqual([true, false, false, true]);
    showFloor(map, "2nd Floor");
    expect(state()).toEqual([false, true, true, false]);
    showFloor(map, "Underground");
    expect(state()).toEqual([true, true, true, true]);

    // Their elements are new ones after this.
    boxOf("Customized").click();
    showFloor(map, null);
    boxOf("Customized").click();
    expect(state()).toEqual([true, false, false, true]);
});

test("a floor the page shows before it is in the layer list counts", () => {
    start([pin("a")]);
    const floor = floorLayer("3rd Floor").addTo(map);
    expect(faded(markerOf("a").getElement()!)).toBe(true);
    floor.remove();
    expect(faded(markerOf("a").getElement()!)).toBe(false);
});

test("clicking a faded pin shows its floor", () => {
    start([pin("a", { floor: "2nd Floor", shape: area }), pin("b")]);
    click(markerOf("a").getElement()!);
    expect(shownFloor(map)).toBe("2nd Floor");
    expect(markerOf("a").isPopupOpen()).toBe(true);
    expect(faded(markerOf("a").getElement()!)).toBe(false);
    click(markerOf("b").getElement()!);
    expect(shownFloor(map)).toBeNull();
    click(paths()[0]);
    expect(shownFloor(map)).toBe("2nd Floor");
    expect(markerOf("a").isPopupOpen()).toBe(true);
});

test("clicking the shape opens the pin's popup; Edit and Copy report the pin's id", () => {
    start([pin("a", { group: "Hazards", floor: "Underground", shape: area }), pin("b")]);
    const mapClicked = rs.fn();
    map.on("click", mapClicked);
    click(paths()[0]);
    expect(markerOf("a").isPopupOpen()).toBe(true);
    expect(popup()?.textContent).toContain("Pin a");
    expect(popup()?.textContent).toContain("Hazards · Underground");
    click(paths()[0]);
    expect(markerOf("a").isPopupOpen()).toBe(true);
    const [button, copy] = popup()!.querySelectorAll("button");
    expect(button.textContent).toBe("Edit");
    expect(copy.textContent).toBe("Copy");
    button.click();
    expect(edited).toEqual(["a"]);
    copy.click();
    expect(copied).toEqual(["a"]);
    expect(mapClicked).not.toHaveBeenCalled();
});

test("the popup says where the pin is", () => {
    const placeOf = (one: OwnPin, floors: string[]) => {
        layers?.stop();
        start([one], floors);
        markerOf(one.id).openPopup();
        return markerOf(one.id).getPopup()!.getElement()!.textContent;
    };
    expect(placeOf(pin("a"), FLOORS)).toContain("Customized · Ground");
    const flat = placeOf(inGroup("b", "Spawns"), []);
    expect(flat).toContain("Spawns");
    expect(flat).not.toContain("·");
});

test("a name with < and & is shown as typed", () => {
    const name = '<img src=x> & "co" &amp;';
    start([pin("a", { name })]);
    const [marker] = markers();
    expect(marker.getElement()!.title).toBe(name);
    marker.openPopup();
    expect(popup()!.querySelector("strong")!.textContent).toBe(name);
    expect(popup()!.querySelector("img")).toBeNull();
});

test("the pin being edited isn't drawn, and its row stays", () => {
    const a = pin("a", { shape: area });
    const b = inGroup("b", "Spawns");
    const { update } = start([a, b]);
    const other = markerOf("b");
    update([a, b], "a");
    expect(shownIds()).toEqual(["b"]);
    expect(paths()).toEqual([]);
    expect(rowsOf("Customized")).toEqual(["My pins"]);
    update([a, b], null);
    expect(shownIds()).toEqual(["a", "b"]);
    expect(paths()).toHaveLength(1);
    expect(markerOf("b")).toBe(other);
});

test("a change draws only the changed pin again", () => {
    const pins = [pin("a"), pin("b"), pin("c")];
    const { update } = start(pins);
    const before = ["a", "b", "c"].map(markerOf);
    const rows = [...container().querySelectorAll("label")];
    update([pins[0], { ...pins[1], spot: { x: 50, z: 60 } }, pins[2]], null);
    const after = ["a", "b", "c"].map(markerOf);
    expect(after[0]).toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
    expect(after[1].getLatLng()).toMatchObject({ lat: 60, lng: 50 });
    expect(after[2]).toBe(before[2]);
    expect(markers()).toHaveLength(3);
    expect([...container().querySelectorAll("label")]).toEqual(rows);
});

test("goTo moves there, opens the popup, and keeps a closer zoom", () => {
    save({ hiddenLayers: ["own_Customized"] });
    const { goTo, update } = start([pin("a", { floor: "Underground" }), pin("b", { spot: { x: 100, z: 50 } })]);
    const expectCenter = (lat: number, lng: number) => {
        expect(map.getCenter().lat).toBeCloseTo(lat);
        expect(map.getCenter().lng).toBeCloseTo(lng);
    };
    goTo("a");
    expectCenter(20, 10);
    expect(map.getZoom()).toBe(3); // halfway between 1 and 5
    expect(shownFloor(map)).toBe("Underground");
    expect(markerOf("a").isPopupOpen()).toBe(true);
    expect(boxOf("Customized").checked).toBe(true);

    map.setView([0, 0], 5, { animate: false });
    goTo("b");
    expectCenter(50, 100);
    expect(map.getZoom()).toBe(5);
    expect(shownFloor(map)).toBeNull();
    expect(markerOf("b").isPopupOpen()).toBe(true);
    expect(markerOf("a").isPopupOpen()).toBe(false);

    update([pin("a")], "a");
    goTo("a"); // being edited
    goTo("gone");
    expectCenter(50, 100);
});

// Asks for an animated zoom to [0, 0]; Leaflet begins it in the next frame.
function queueZoom() {
    // jsdom has no transitions, so Leaflet wouldn't animate by itself.
    Object.assign(map, { _zoomAnimated: true });
    map.fitBounds([
        [-20, -20],
        [20, 20],
    ]);
}

test("a zoom under way doesn't take the map away from the pin", async () => {
    const { goTo } = start([pin("a")]);
    queueZoom();
    goTo("a");
    await wait(400);
    expect(map.getCenter().lat).toBeCloseTo(20);
    expect(map.getCenter().lng).toBeCloseTo(10);
});

test("the last pin gone to wins, and none after stop", async () => {
    const { goTo, stop } = start([pin("a"), pin("b", { spot: { x: 100, z: 50 } })]);
    queueZoom();
    while (!map._animatingZoom) await wait(1);
    goTo("a");
    goTo("b");
    await wait(400);
    expect(map.getCenter().lat).toBeCloseTo(50);

    map.setView([0, 0], 2, { animate: false });
    queueZoom();
    while (!map._animatingZoom) await wait(1);
    goTo("b");
    goTo("a");
    stop();
    await wait(400);
    expect(map.getCenter().lat).toBeCloseTo(0);
});

test("a search of the map hides and shows a pin and its shape together", async () => {
    type Search = { new (options: object): { addTo(map: L.Map): void } };
    const { MapSearch } = (L as unknown as { Control: { MapSearch: Search } }).Control;
    new MapSearch({ quests: [{ id: "q1", name: "Debut" }] }).addTo(map);
    const field = map.getContainer().querySelector<HTMLInputElement>(".maps-search-wrapper-search-bar")!;
    const search = async (text: string) => {
        field.value = text;
        field.dispatchEvent(new Event("input"));
        await wait(350); // the control waits for more letters
    };
    const visible = () => {
        const isVisible = (element: Element) => !element.classList.contains("not-shown");
        const shapes = paths().filter(isVisible);
        return [
            ["a", "b"].filter((id) => isVisible(markerOf(id).getElement()!)),
            ["#aa0000", "#00bb00"].filter((color) => shapes.some((path) => path.getAttribute("stroke") === color)),
        ];
    };
    const both = [
        ["a", "b"],
        ["#aa0000", "#00bb00"],
    ];
    start([
        pin("a", { group: "Spawns", color: "#aa0000", shape: area }),
        pin("b", { color: "#00bb00", shape: { kind: "circle", radius: 5 } }),
    ]);

    await search("debut");
    expect(visible()).toEqual([[], []]);
    await search("");
    expect(visible()).toEqual(both);
    await search("pin a");
    expect(visible()).toEqual([["a"], ["#aa0000"]]);
    await search("pin b");
    expect(visible()).toEqual([["b"], ["#00bb00"]]);

    // The page's data comes again, and it repeats the search.
    map.layerControl.removeGroupFromMap("Spawns");
    addPageRow("PMC", "Spawns");
    await search("pin b");
    expect(visible()).toEqual([["b"], ["#00bb00"]]);
    await search("");
    expect(visible()).toEqual(both);
    expect(map.getContainer().querySelectorAll(".pulse")).toHaveLength(0);
});

test("stop leaves no layer, row, observer or listener", async () => {
    const layerCount = () => {
        let count = 0;
        map.eachLayer(() => count++);
        return count;
    };
    const listeners = () => {
        const events = (map as L.Map & { _events: Record<string, unknown[]> })._events;
        return ["layeradd", "layerremove"].map((type) => events[type]?.length ?? 0);
    };
    const added = rs.spyOn(container(), "addEventListener");
    const removed = rs.spyOn(container(), "removeEventListener");
    const disconnected = rs.spyOn(MutationObserver.prototype, "disconnect");
    const before = [layerCount(), ...listeners()];
    const { stop } = start([pin("a", { shape: area }), inGroup("b", "Spawns")]);
    markerOf("a").openPopup();
    stop();
    stop();
    expect([layerCount(), ...listeners()]).toEqual(before);
    expect(rowsOf("Spawns")).toEqual(["PMC"]);
    expect(groupElement("Customized")).toBeNull();
    const calls = (spy: typeof added) => spy.mock.calls.map(([type, listener]) => [type, listener]);
    expect(added).toHaveBeenCalled();
    expect(new Set(disconnected.mock.contexts).size).toBe(2); // rows and search
    expect(calls(removed)).toEqual(expect.arrayContaining(calls(added)));

    addPageRow("Scav", "Spawns");
    await wait();
    expect(rowsOf("Spawns")).toEqual(["PMC", "Scav"]);
    expect(markers()).toEqual([]);
});

test("stop works after the page threw the rows away, and right before the map goes", async () => {
    const pins = [pin("a", { shape: area }), inGroup("b", "Spawns")];
    start(pins);
    map.layerControl.removeGroupFromMap("Spawns");
    layers!.stop();
    expect(markers()).toEqual([]);

    start(pins);
    markerOf("a").openPopup();
    layers!.stop();
    layers = null;
    map.remove();
    await wait(300); // the popup fades out

    // Leaflet can't remove a map twice, and the next step does.
    map = L.map(document.body.appendChild(document.createElement("div")));
});
