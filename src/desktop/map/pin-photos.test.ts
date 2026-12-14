import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import L from "leaflet";

import { pinPhotos, photosByPlace } from "../notebook/places";
import type { Photo, PhotoPlace } from "../notebook/types";
import { type OpenPin, watchPins } from "./pin-photos";
import { questPopup } from "./pin-popup";

rs.mock("@tauri-apps/api/core", () => ({
    convertFileSrc: (name: string, protocol: string) => `http://${protocol}.localhost/${name}`,
}));

const MAP_WIDTH = 800;
const MAP_HEIGHT = 600;

let map: L.Map;
let photos: Photo[];
let mapKey: string;
let prepared: number; // the map's key is read once for each pin prepared
let watch: ReturnType<typeof watchPins> | null;
let opened: (OpenPin | null)[];

beforeEach(() => {
    const element = document.createElement("div");
    // jsdom measures everything 0×0, and Leaflet pans a popup into view.
    Object.defineProperties(element, { clientWidth: { value: MAP_WIDTH }, clientHeight: { value: MAP_HEIGHT } });
    document.body.append(element);
    // Leaflet doesn't recognize jsdom's SVG by itself.
    const renderer = new L.SVG();
    map = L.map(element, { crs: L.CRS.Simple, minZoom: 1, maxZoom: 5, renderer }).setView([0, 0], 2);
    renderer.addTo(map);
    photos = [];
    mapKey = "customs";
    prepared = 0;
    opened = [];
    watch = null;
});

afterEach(() => {
    watch?.stop();
    map.remove();
    document.body.replaceChildren();
    rs.restoreAllMocks();
});

const last = () => opened[opened.length - 1];

const start = () => {
    watch = watchPins(map, {
        mapKey: () => {
            prepared++;
            return mapKey;
        },
        photosOf: (place) => pinPhotos(photosByPlace(photos), place),
        onOpen: (open) => opened.push(open),
    });
    return watch;
};

let lastPhoto = 0;
const photo = (place: PhotoPlace, more: Partial<Photo> = {}): Photo => {
    lastPhoto++;
    return { id: `photo-${lastPhoto}`, place, placeName: "", addedAt: lastPhoto, ...more };
};
const spot = (x: number, z = 0) => ({ x, y: 1, z });
const crateAt = (x: number, z = 0): PhotoPlace => ({
    kind: "pin",
    pin: "container",
    map: "customs",
    position: spot(x, z),
});

const contentOf = (text: string) => {
    const content = document.createElement("div");
    content.textContent = text;
    return content;
};

// Pins as the page makes them.
const bare = (x: number, options: Record<string, unknown> = {}, z = 0) =>
    L.marker([z, x], { position: spot(x, z), title: `Crate ${x}`, riseOnHover: true, ...options });
const crate = (x: number, options: Record<string, unknown> = {}, z = 0) =>
    bare(x, options, z).bindPopup(L.popup().setContent(contentOf(`Crate ${x}`)));
const layer = (key: string, layers: L.Layer[]) => Object.assign(L.layerGroup(layers), { key });

const objective = (id: string) => ({ id, description: `Objective ${id}` });
const actions = { isTicked: () => false, onTick: rs.fn(), onOpenQuest: rs.fn() };
const questContent = (id: string) => questPopup({ id: "q1", name: "Debut" }, objective(id), "zone", actions);

const ringed = (marker: L.Marker) => marker.getElement()!.classList.contains("desktop-has-photos");
const hosts = () => [...map.getContainer().querySelectorAll<HTMLElement>(".desktop-pin-photos")];
const popupContent = () => map.getContainer().querySelector<HTMLElement>(".leaflet-popup-content");
const preview = () => map.getContainer().querySelector<HTMLElement>(".desktop-pin-preview");
const point = (marker: L.Marker) =>
    marker.getElement()!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }));
const leave = (marker: L.Marker) =>
    marker.getElement()!.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
const wait = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));

test("pins drawn before and after are watched", () => {
    const before = crate(1);
    const nested = crate(2);
    const after = crate(3);
    const nestedAfter = crate(4);
    layer("container_crate", [before, L.layerGroup([L.layerGroup([nested])])]).addTo(map);
    start();
    layer("container_crate", [after, L.layerGroup([nestedAfter])]).addTo(map);

    for (const marker of [before, nested, after, nestedAfter]) {
        marker.openPopup();
        expect(last()?.pin).toEqual({
            place: crateAt(marker.getLatLng().lng),
            name: `Crate ${marker.getLatLng().lng}`,
        });
        expect(popupContent()?.contains(last()!.host)).toBe(true);
    }
});

test("the map's key is read when a pin is added", () => {
    start();
    mapKey = "night-factory";
    const marker = crate(1);
    layer("container_crate", [marker]).addTo(map);
    marker.openPopup();
    expect(last()?.pin.place).toMatchObject({ map: "factory" });
});

test("a marker alone is watched only when it is a quest's", () => {
    start();
    const quest = bare(1).bindPopup(questContent("o1"));
    L.layerGroup([quest]).addTo(map); // like the pins gone to with 📍
    const other = crate(2).addTo(map);
    other.openPopup();
    expect(opened).toEqual([]);
    expect(hosts()).toHaveLength(0);
    quest.openPopup();
    expect(last()?.pin.place).toMatchObject({ kind: "objectivePin", objectiveId: "o1" });

    expect(ringed(quest)).toBe(false);
    photos = [photo({ kind: "objective", objectiveId: "o1" })];
    watch!.refresh();
    expect(ringed(quest)).toBe(true);
});

test("place names and the player are left alone", () => {
    start();
    const name = bare(1, { interactive: false });
    const player = crate(2);
    layer("place-names", [name]).addTo(map);
    layer("player-position", [player]).addTo(map);
    expect(name.getPopup()).toBeFalsy();
    player.openPopup();
    expect(opened).toEqual([]);
});

test("a pin without a popup gets one with its name, and its own click still works", () => {
    start();
    const marker = bare(1, { title: "Smugglers' <Boat>" });
    const clicked = rs.fn();
    marker.on("click", clicked);
    layer("extract_pmc", [L.layerGroup([marker])]).addTo(map);
    marker.getElement()!.click();
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(popupContent()?.textContent).toBe("Smugglers' <Boat>");
    expect(last()?.pin.place).toMatchObject({ pin: "extract_pmc" });
});

test("a pin in two groups is prepared once", () => {
    start();
    const loot = crate(1, { categories: ["keys", "info-items"] });
    layer("keys", [loot]).addTo(map);
    const second = layer("info-items", [loot]).addTo(map);
    second.remove();
    second.addTo(map);
    expect(prepared).toBe(1);
    photos = [photo({ kind: "pin", pin: "loose-loot", map: "customs", position: spot(1) })];
    loot.openPopup();
    expect(opened).toHaveLength(1);
    expect(hosts()).toHaveLength(1);
    loot.closePopup();
    point(loot);
    expect(map.getContainer().querySelectorAll(".desktop-pin-preview")).toHaveLength(1);
});

test("the host is there when Leaflet measures the popup", () => {
    start();
    const marker = crate(1);
    layer("container_crate", [marker]).addTo(map);
    const measured: boolean[] = [];
    rs.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
        if (this.className === "leaflet-popup-content") {
            measured.push(this.querySelector(".desktop-pin-photos") !== null);
        }
        return 0;
    });
    marker.openPopup();
    marker.getPopup()!.update();
    expect(measured).toEqual([true, true]); // and opening measured it only once
});

test("the host survives an update and new content of any kind", () => {
    start();
    const marker = bare(1).bindPopup("<b>Text</b>");
    layer("container_crate", [marker]).addTo(map);
    marker.openPopup();
    const { host, popup } = opened[0]!;
    host.append("a photo");
    const expectHost = (text: string) => {
        expect(hosts()).toEqual([host]);
        expect(popupContent()?.lastChild).toBe(host);
        expect(popupContent()?.textContent).toBe(`${text}a photo`);
    };
    expectHost("Text");
    popup.update();
    expectHost("Text");
    marker.setPopupContent(contentOf("Element"));
    expectHost("Element");
    marker.setPopupContent(() => contentOf("Made when shown"));
    expectHost("Made when shown");
    marker.bindPopup("Bound again");
    expectHost("Bound again");
    expect(opened).toHaveLength(1);
});

test("a popup the page binds later has the host too", () => {
    start();
    const marker = crate(1);
    layer("container_crate", [marker]).addTo(map);
    marker.openPopup();
    marker.bindPopup(L.popup().setContent("Another"));
    const second = marker.getPopup()!;
    marker.openPopup();
    expect(opened.map((open) => open?.popup === second)).toEqual([false, false, true]);
    expect(opened[1]).toBeNull();
    expect(second.getElement()?.contains(opened[2]!.host)).toBe(true);
    expect(opened[2]?.host).toBe(opened[0]?.host);
    second.update();
    expect(second.getElement()?.contains(opened[2]!.host)).toBe(true);
});

test("the ring follows the photos and comes back with the layer", () => {
    photos = [photo(crateAt(1))];
    const one = crate(1);
    const two = crate(2);
    const group = layer("container_crate", [one, two]).addTo(map);
    const { refresh } = start();
    expect([one, two].map(ringed)).toEqual([true, false]);

    photos = [photo(crateAt(2))];
    refresh();
    expect([one, two].map(ringed)).toEqual([false, true]);

    group.remove();
    photos = [photo(crateAt(1))];
    refresh(); // neither has an element now
    group.addTo(map);
    expect([one, two].map(ringed)).toEqual([true, false]);

    // The page puts loose loot of a layer that was turned off back one by one.
    group.remove();
    one.addTo(map);
    expect(ringed(one)).toBe(true);
});

test("pointing at a pin shows its first photo and how many more", () => {
    const first = photo(crateAt(1));
    photos = [first, photo(crateAt(1)), photo(crateAt(1)), photo(crateAt(2))];
    const one = crate(1);
    const two = crate(2);
    const three = crate(3);
    layer("container_crate", [one, two, three]).addTo(map);
    start();

    point(one);
    expect(preview()?.querySelector("img")?.src).toBe(`http://photo.localhost/${first.id}.webp`);
    expect(preview()?.textContent).toBe("+2");
    leave(one);
    expect(preview()).toBeNull();
    point(two);
    expect(preview()?.textContent).toBe("");
    leave(two);
    point(three);
    expect(preview()).toBeNull();
});

test("a photo kept online only is asked for without saying who asks", () => {
    const address = "https://example.com/a.png";
    photos = [photo(crateAt(1), { address, onlineOnly: true })];
    const marker = crate(1);
    layer("container_crate", [marker]).addTo(map);
    start();
    point(marker);
    const image = preview()!.querySelector("img")!;
    expect(image.src).toBe(address);
    expect(image.referrerPolicy).toBe("no-referrer");
});

test("the preview shows once its photo is there", () => {
    photos = [photo(crateAt(1))];
    const marker = crate(1);
    layer("container_crate", [marker]).addTo(map);
    start();
    point(marker);
    expect(preview()?.hidden).toBe(true);
    preview()!.querySelector("img")!.dispatchEvent(new Event("load"));
    expect(preview()?.hidden).toBe(false);
});

test("no preview while its popup is open", () => {
    photos = [photo(crateAt(1)), photo(crateAt(2))];
    const one = crate(1);
    const two = crate(2);
    layer("container_crate", [one, two]).addTo(map);
    start();
    point(one);
    one.openPopup();
    expect(preview()).toBeNull();
    point(one);
    expect(preview()).toBeNull();
    point(two);
    expect(preview()).not.toBeNull();
    leave(two);
    one.closePopup();
    point(one);
    expect(preview()).not.toBeNull();
});

test("the preview goes with its pin", () => {
    photos = [photo(crateAt(1))];
    const marker = crate(1);
    const group = layer("container_crate", [L.layerGroup([marker])]).addTo(map);
    const { refresh } = start();
    const shown = () => {
        leave(marker);
        point(marker);
        expect(preview()).not.toBeNull();
    };

    shown();
    group.remove();
    expect(preview()).toBeNull();
    group.addTo(map);

    for (const event of ["movestart", "zoomstart", "move"]) {
        shown();
        map.fire(event);
        expect(preview()).toBeNull();
    }

    shown();
    photos = [];
    refresh();
    expect(preview()).toBeNull();
});

test("the preview goes when the map is taken apart", () => {
    photos = [photo(crateAt(1))];
    const marker = crate(1);
    layer("container_crate", [marker]).addTo(map);
    const { stop, refresh } = start();
    point(marker);
    const container = map.getContainer();
    map.remove();
    expect(container.querySelector(".desktop-pin-preview")).toBeNull();
    refresh();
    stop();

    // Leaflet can't remove a map twice, and the next step does.
    map = L.map(document.body.appendChild(document.createElement("div")));
});

const rect = (x: number, y: number, width: number, height: number) => new DOMRect(x, y, width, height);

test("the preview stays inside the map", () => {
    // The map is 100 px from the window's left and 50 px from its top.
    const boxes = new Map<Element, DOMRect>([[map.getContainer(), rect(100, 50, MAP_WIDTH, MAP_HEIGHT)]]);
    rs.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        if (this.className === "desktop-pin-preview") return rect(0, 0, 320, 200);
        return boxes.get(this) ?? rect(0, 0, 0, 0);
    });
    photos = [photo(crateAt(1))];
    const marker = crate(1);
    layer("container_crate", [marker]).addTo(map);
    start();
    const placed = (x: number, y: number) => {
        boxes.set(marker.getElement()!, rect(100 + x, 50 + y, 24, 24));
        leave(marker);
        point(marker);
        preview()!.querySelector("img")!.dispatchEvent(new Event("load"));
        return { left: parseFloat(preview()!.style.left), top: parseFloat(preview()!.style.top) };
    };

    const middle = placed(300, 288);
    expect(middle.left).toBeGreaterThanOrEqual(324); // on its right
    expect(middle.top).toBe(200); // centered on it

    const right = placed(770, 288);
    expect(right.left + 320).toBeLessThanOrEqual(770);
    expect(right.left).toBeGreaterThan(400);

    expect(placed(300, 0).top).toBeGreaterThanOrEqual(0);
    expect(placed(300, 590).top + 200).toBeLessThanOrEqual(MAP_HEIGHT);
});

test("the preview doesn't cover an extract's name", () => {
    const boxes = new Map<Element, DOMRect>([[map.getContainer(), rect(0, 0, MAP_WIDTH, MAP_HEIGHT)]]);
    rs.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        return boxes.get(this) ?? rect(0, 0, 0, 0);
    });
    const icon = L.divIcon({ className: "extract-icon", html: "<img alt=''><span>Old Gas Station</span>" });
    const marker = bare(1, { icon });
    photos = [photo({ kind: "pin", pin: "extract_pmc", map: "customs", position: spot(1) })];
    layer("extract_pmc", [marker]).addTo(map);
    start();
    boxes.set(marker.getElement()!, rect(200, 300, 12, 12));
    boxes.set(marker.getElement()!.children[0], rect(200, 300, 24, 24));
    boxes.set(marker.getElement()!.children[1], rect(224, 300, 150, 24));
    point(marker);
    preview()!.querySelector("img")!.dispatchEvent(new Event("load"));
    expect(parseFloat(preview()!.style.left)).toBeGreaterThanOrEqual(374);
});

test("opening and closing a popup is reported", async () => {
    start();
    const one = crate(1);
    const two = crate(2);
    const group = layer("container_crate", [one, two]).addTo(map);
    const names = () => opened.map((open) => open?.pin.name ?? null);
    one.openPopup();
    expect(opened[0]?.popup).toBe(one.getPopup());
    two.openPopup();
    expect(names()).toEqual(["Crate 1", null, "Crate 2"]);
    group.remove();
    expect(names()).toEqual(["Crate 1", null, "Crate 2", null]);
    await wait(300); // the closed popups fade out
    expect(hosts()).toHaveLength(0);
});

test("a closed popup keeps its height while it fades, and is measured anew when it opens", () => {
    let height = 0;
    rs.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
        return this.className === "desktop-pin-photos" ? height : 0;
    });
    start();
    const marker = crate(0);
    layer("container_crate", [marker]).addTo(map);
    marker.openPopup();
    const { host } = last() as OpenPin;
    expect(host.style.height).toBe("");
    height = 108;
    marker.closePopup();
    expect(last()).toBeNull();
    expect(host.style.height).toBe("108px");

    const measured: string[] = [];
    const popup = marker.getPopup() as L.Popup & { _updateLayout: () => void };
    const updateLayout = popup._updateLayout.bind(popup);
    popup._updateLayout = () => {
        measured.push(host.style.height);
        updateLayout();
    };
    marker.openPopup();
    expect(measured).toEqual([""]);
    expect(host.style.height).toBe("");
});

test("a popup that is already open is reported at the start", () => {
    const marker = crate(1);
    layer("container_crate", [marker]).addTo(map);
    marker.openPopup();
    start();
    expect(opened.map((open) => open?.pin.name)).toEqual(["Crate 1"]);
    expect(hosts()).toEqual([opened[0]?.host]);
});

test("nothing is left after stop", async () => {
    photos = [photo(crateAt(1)), photo(crateAt(2)), photo(crateAt(3))];
    const open = crate(1);
    const pointed = crate(2);
    const hidden = crate(3);
    const bareOne = bare(4);
    const shown = layer("container_crate", [open, pointed, bareOne]);
    const off = layer("container_safe", [hidden]);
    // Leaflet's own listeners differ between a marker that was once on a map and one that wasn't.
    shown.addTo(map);
    off.addTo(map);
    off.remove();
    const types = ["layeradd", "layerremove", "popupopen", "popupclose", "movestart", "zoomstart", "move"];
    const listening = () => types.map((type) => map.listens(type));
    const before = listening();

    const { stop, refresh } = start();
    off.addTo(map);
    off.remove();
    open.openPopup();
    point(pointed);
    expect(preview()).not.toBeNull();
    const { host } = opened[0]!;
    stop();
    stop();
    refresh();

    expect(listening()).toEqual(before);
    expect(preview()).toBeNull();
    expect(host.isConnected).toBe(false);
    expect(open.isPopupOpen()).toBe(true); // the page's own
    expect(last()).toBeNull();
    expect(opened).toHaveLength(2);
    expect(bareOne.getPopup()).toBeFalsy();
    off.addTo(map);
    expect([open, pointed, hidden].map(ringed)).toEqual([false, false, false]);
    hidden.openPopup();
    expect(hosts()).toHaveLength(0);
    point(pointed);
    expect(preview()).toBeNull();
    expect(opened).toHaveLength(2);

    // And it can start again.
    start();
    expect(ringed(pointed)).toBe(true);
    bareOne.openPopup();
    expect(last()?.pin.name).toBe("Crate 4");
    expect(hosts()).toHaveLength(1);
});

test("a popup made for a pin goes with stop, open or not", async () => {
    const { stop } = start();
    const marker = bare(1);
    layer("stationarygun", [marker]).addTo(map);
    marker.openPopup();
    stop();
    await wait(300); // it fades out
    expect(popupContent()).toBeNull();
    expect(marker.getPopup()).toBeFalsy();
    expect(opened.map((open) => open?.pin.name ?? null)).toEqual(["Crate 1", null]);
});

test("a popup of the page's that replaced it stays", () => {
    const { stop } = start();
    const marker = bare(1);
    layer("stationarygun", [marker]).addTo(map);
    const own = L.popup().setContent("The page's");
    marker.bindPopup(own);
    stop();
    expect(marker.getPopup()).toBe(own);
});

test("an own pin gets its photos, also when added to a layer that is already there", () => {
    const own = (id: string) =>
        L.marker([0, 0], { title: `Own ${id}`, ownPin: { id, map: "customs" } }).bindPopup(contentOf(`Own ${id}`));
    const photoOf = (pinId: string) => photo({ kind: "ownPin", pinId, map: "customs" });
    const [one, two, three] = ["1", "2", "3"].map(own);
    photos = [photoOf("1"), photoOf("2")];
    start();
    const group = layer("own_Hazards", [one]).addTo(map);
    group.addLayer(two);
    group.addLayer(three);
    expect([one, two, three].map(ringed)).toEqual([true, true, false]);
    expect(prepared).toBe(3);

    two.openPopup();
    expect(last()?.pin).toEqual({ place: { kind: "ownPin", pinId: "2", map: "customs" }, name: "Own 2" });
    expect(popupContent()?.contains(last()!.host)).toBe(true);
});
