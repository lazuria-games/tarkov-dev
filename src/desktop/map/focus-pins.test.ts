import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import L from "leaflet";

import type { Pin } from "../quests/quest-pins";
import { showFocusPins } from "./focus-pins";

const item = (x: number, z: number): Pin => ({ kind: "item", mapId: "m", position: { x, y: 3, z } });
const zone: Pin = {
    kind: "zone",
    mapId: "m",
    position: { x: 10, y: 1, z: 20 },
    outline: [
        { x: 5, y: 1, z: 15 },
        { x: 15, y: 1, z: 15 },
        { x: 15, y: 1, z: 25 },
    ],
    top: 4,
    bottom: -1,
};

let map: L.Map;

beforeEach(() => {
    const element = document.createElement("div");
    // jsdom measures everything 0×0, and Leaflet pans a popup into view.
    Object.defineProperties(element, { clientWidth: { value: 800 }, clientHeight: { value: 600 } });
    document.body.append(element);
    // Leaflet doesn't recognize jsdom's SVG by itself.
    const renderer = new L.SVG();
    map = L.map(element, { crs: L.CRS.Simple, minZoom: 1, maxZoom: 5, renderer }).setView([0, 0], 2);
    renderer.addTo(map); // Leaflet keeps it on the map after its last path
});

afterEach(() => {
    map.remove();
    document.body.replaceChildren();
});

const wait = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));
const pinElements = () => [...map.getContainer().querySelectorAll<HTMLElement>(".desktop-focus-pin")];
const popups = () => [...map.getContainer().querySelectorAll(".leaflet-popup")];
const layerCount = () => {
    let count = 0;
    map.eachLayer(() => count++);
    return count;
};

function show(pins: Pin[], onLevel?: (marker: L.Marker) => void) {
    const onGone = rs.fn<() => void>();
    const popup = (pin: Pin) => {
        const content = document.createElement("div");
        content.textContent = `pin at ${pin.position.x}`;
        return content;
    };
    const remove = showFocusPins(map, pins, { title: "Debut", popup, onLevel, onGone });
    return { remove, onGone };
}

test("shows a pin that the page doesn't draw", async () => {
    const levels: unknown[] = [];
    const { onGone } = show([zone], (marker) => {
        levels.push([marker.options.position, marker.options.top, marker.options.bottom]);
        expect(marker.getElement()?.isConnected).toBe(true);
    });
    await wait();

    expect(pinElements()).toHaveLength(1);
    expect(pinElements()[0].closest<HTMLElement>(".leaflet-pane")?.style.zIndex).toBe("660");
    expect(pinElements()[0].querySelector("img")?.getAttribute("src")).toContain("quest_objective.png");
    expect(map.getContainer().querySelectorAll("path")).toHaveLength(1);
    expect(levels).toEqual([[zone.position, 4, -1]]);
    expect(popups().map((popup) => popup.textContent)).toEqual([expect.stringContaining("pin at 10")]);
    expect(map.getCenter().lat).toBeCloseTo(20);
    expect(map.getCenter().lng).toBeCloseTo(10);
    expect(map.getZoom()).toBe(3); // halfway between 1 and 5
    expect(onGone).not.toHaveBeenCalled();
});

test("a closer zoom is kept", () => {
    map.setView([0, 0], 5);
    show([zone]);
    expect(map.getZoom()).toBe(5);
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

async function beginZoom() {
    queueZoom();
    while (!map._animatingZoom) {
        await wait(1);
    }
}

const expectCenter = (lat: number, lng: number) => {
    expect(map.getCenter().lat).toBeCloseTo(lat);
    expect(map.getCenter().lng).toBeCloseTo(lng);
};

test("a queued zoom animation doesn't take the map away from the pin", async () => {
    queueZoom();
    show([zone]);
    await wait(400);
    expectCenter(20, 10);
    expect(map.getZoom()).toBe(3);
});

test("neither does one that ends before the next frame", async () => {
    await beginZoom();
    show([zone]);
    (map as L.Map & { _onZoomTransitionEnd: () => void })._onZoomTransitionEnd();
    expectCenter(20, 10);
    await wait(400);
    expectCenter(20, 10);
});

// Like the page on a new map while a raid is on: the view is outside the map's bounds, and the pan to the
// player is on its way back inside when the pins are asked for.
async function panFromOutside() {
    map.setMaxBounds([
        [-30, -30],
        [300, 300],
    ]);
    map.setView([70, 100], 2, { animate: true });
    await wait(30);
    expect(map.getBounds().contains([-31, -31])).toBe(true); // still outside
}

test("a pan that comes from outside the map's bounds doesn't take the map away from the pin", async () => {
    await panFromOutside();
    show([item(60, 60)]);
    expectCenter(60, 60);
    await wait(400);
    expectCenter(60, 60);
});

test("nor from several pins", async () => {
    await panFromOutside();
    show([item(40, 30), item(128, 90)]);
    await wait(400);
    expect(map.getBounds().contains([30, 40])).toBe(true);
    expect(map.getBounds().contains([90, 128])).toBe(true);
});

test("nor when a zoom animation ends during that pan", async () => {
    await beginZoom();
    show([item(80, 80)]);
    map.setMaxBounds([
        [30, 30],
        [300, 300],
    ]);
    map.setView([70, 100], map.getZoom(), { animate: true });
    (map as L.Map & { _onZoomTransitionEnd: () => void })._onZoomTransitionEnd();
    expectCenter(80, 80);
    await wait(400);
    expectCenter(80, 80);
});

test("the map's bounds still hold, without a move afterwards", async () => {
    await panFromOutside();
    show([item(-28, 60)]);
    expectCenter(60, 20); // half a view from the edge at -30
    await wait(400);
    expectCenter(60, 20);
    map.setView([60, -100], 3, { animate: false });
    expectCenter(60, 20);
});

test("a map without bounds gets none", () => {
    show([zone]);
    expect(map.options.maxBounds ?? null).toBeNull();
});

test("removing during a zoom animation leaves the map to it", async () => {
    await beginZoom();
    show([zone]).remove(); // before the next frame
    const { remove } = show([zone]);
    await new Promise(requestAnimationFrame);
    remove(); // and after it
    expect(map._animatingZoom).toBe(true);
    await wait(400);
    expectCenter(0, 0);
});

test("several pins are all in view and none opens", () => {
    const onLevel = rs.fn();
    show([item(-200, 10), item(150, -120), zone], onLevel);
    expect(pinElements()).toHaveLength(3);
    for (const position of [
        [10, -200],
        [-120, 150],
        [20, 10],
    ] as [number, number][]) {
        expect(map.getBounds().contains(position)).toBe(true);
    }
    expect(popups()).toHaveLength(0);
    expect(onLevel).not.toHaveBeenCalled();
});

test("several pins close together keep their surroundings in view", () => {
    show([item(0, 0), item(1, 0), item(0, 1)]);
    expect(map.getZoom()).toBe(4); // one more than a single pin gets
});

test("clicking the map reports once", async () => {
    const { onGone } = show([zone]);
    map.getContainer().click();
    map.getContainer().click();
    await wait();
    expect(onGone).toHaveBeenCalledTimes(1);
});

test("opening another of the pins keeps them", async () => {
    const { onGone } = show([item(0, 0), item(50, 50)]);
    pinElements()[0].click();
    pinElements()[1].click();
    await wait(300); // the closed popup fades out
    expect(popups().map((popup) => popup.textContent)).toEqual([expect.stringContaining("pin at 50")]);
    expect(onGone).not.toHaveBeenCalled();
});

test("closing the popup reports", async () => {
    const { onGone } = show([zone]);
    map.getContainer().querySelector<HTMLElement>(".leaflet-popup-close-button")!.click();
    await wait();
    expect(onGone).toHaveBeenCalledTimes(1);
});

test("removing leaves no layer and no listener and reports nothing", async () => {
    const before = layerCount();
    const { remove, onGone } = show([zone]);
    remove();
    remove();
    map.getContainer().click();
    await wait();
    expect(layerCount()).toBe(before);
    expect(pinElements()).toHaveLength(0);
    expect(popups().length).toBeLessThanOrEqual(1); // may still be fading out
    expect(map.listens("click")).toBe(false);
    expect(onGone).not.toHaveBeenCalled();
});

test("removing after the popup closed reports nothing", async () => {
    const { remove, onGone } = show([zone]);
    map.getContainer().querySelector<HTMLElement>(".leaflet-popup-close-button")!.click();
    remove();
    await wait();
    expect(onGone).not.toHaveBeenCalled();
});
