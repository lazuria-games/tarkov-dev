import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Provider } from "react-redux";
import { MemoryRouter, Route, Routes, useParams } from "react-router";

import { fetchMaps } from "../../features/maps/index.js";
import { fetchQuests } from "../../features/quests/index.js";
import { fetchTraders } from "../../features/traders/index.js";
import "../../modules/leaflet-control-groupedlayer.js";
import { notebookLoaded, photoAdded, photoRestored, photosAllowed } from "../notebook/notebookSlice";
import { emptyNotebook, type PhotoPlace } from "../notebook/types";
import { showFloor, shownFloor } from "../pins/floors";
import PinMessages from "../pins/PinMessages";
import { pinsLoaded } from "../pins/pinsSlice";
import { defaultLook, type OwnPin } from "../pins/types";
import store from "../store";
import { selectTrackerView } from "../tracker/selectors";
import { objectiveTicked, pinOverrideSet, trackerLoaded } from "../tracker/trackerSlice";
import { emptyTrackerData } from "../tracker/types";
import { defaultViews } from "../views/types";
import { mapViewChanged, viewsLoaded } from "../views/viewsSlice";
import MapTab, { type PinFocus } from "./MapTab";
import type { PopupObjective, PopupQuest } from "./pin-popup";

const invoke = rs.hoisted(() => rs.fn<(command: string) => Promise<void>>());
rs.mock("@tauri-apps/api/core", () => ({
    invoke,
    convertFileSrc: (name: string, protocol: string) => `http://${protocol}.localhost/${name}`,
}));

// jsdom's blobs can't be read this way.
Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.readAsArrayBuffer(this);
    });
};

type Companion = {
    onMapDrawn: (map: L.Map, mapKey: string, showLevelOf: (marker: L.Marker) => void) => void;
    decoratePopup: (
        content: HTMLElement,
        link: HTMLAnchorElement,
        quest: PopupQuest,
        objective: PopupObjective,
    ) => void;
};

// What the fake page leaves for the tests.
const page = {
    map: null as unknown as L.Map,
    layers: null as unknown as HTMLElement,
    companions: [] as Companion[],
    renders: 0,
    level: rs.fn<(marker: L.Marker) => void>(),
    draw: () => {},
    renew: () => {}, // a new page, and so a new map, in the same tab
    panOnDraw: false,
    slow: false, // draws only when the test says so
    drawPins: (() => {}) as (map: L.Map, mapKey: string) => void,
};

// The floors of its maps, as maps.json names them.
const FLOORS: Record<string, string[]> = { customs: ["2nd Floor", "Underground"] };

// As the page does on every map it draws.
function drawFloors(map: L.Map, mapKey: string) {
    const control = map.layerControl;
    for (const { layer } of [...control._layers]) {
        if (layer.options.layerType === "level") {
            control.removeLayer(layer);
            layer.remove();
        }
    }
    for (const name of FLOORS[mapKey] ?? []) {
        const layer = L.layerGroup();
        Object.assign(layer.options, { layerType: "level", overlay: true, name });
        control.addOverlay(layer, name, { groupKey: "Levels", groupName: "Levels" });
    }
}

function FakeMapPage(props: { companion: Companion }) {
    page.renders++;
    const [version, setVersion] = useState(0);
    useEffect(() => {
        page.renew = () => setVersion((old) => old + 1);
    }, []);
    return <FakeMap key={version} {...props} />;
}

// Stands in for the map page: one Leaflet map for its whole life, drawn again when the map changes.
function FakeMap({ companion }: { companion: Companion }) {
    const { currentMap } = useParams();
    const hostRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<L.Map>(null);
    useEffect(() => {
        const element = hostRef.current as HTMLDivElement;
        // jsdom measures everything 0×0, and Leaflet pans a popup into view. A hidden panel leaves the map
        // 268px more.
        Object.defineProperties(element, {
            clientWidth: { get: () => (document.querySelector(".desktop-panel-closed") ? 1068 : 800) },
            clientHeight: { value: 600 },
        });
        // Leaflet doesn't recognize jsdom's SVG by itself.
        const renderer = new L.SVG();
        const map = L.map(element, { crs: L.CRS.Simple, minZoom: 1, maxZoom: 5, renderer }).setView([0, 0], 3);
        renderer.addTo(map);
        map.layerControl = L.control
            .groupedLayers(null, null, {
                collapsed: false,
                groupCheckboxes: true,
                groupsCollapsable: true,
                exclusiveOptionalGroups: ["Levels"],
                sortLayers: false,
            })
            .addTo(map);
        map.layerControl.addOverlay(L.layerGroup().addTo(map), "PMC", { groupKey: "Spawns", groupName: "Spawns" });
        mapRef.current = map;
        Object.assign(page, { map, layers: map.layerControl.getContainer() });
        return () => {
            map.setView([1, 1], 3, { animate: false }); // throws on a map that was removed
        };
    }, []);
    useEffect(() => {
        page.companions.push(companion);
        page.draw = () => {
            const map = mapRef.current as L.Map;
            drawFloors(map, currentMap as string);
            map.setView([0, 0], 3, { animate: false });
            companion.onMapDrawn(map, currentMap as string, page.level);
            page.drawPins(map, currentMap as string); // in the same round of effects, like the page's
            if (page.panOnDraw) {
                map.setView([-30, -30], 3, { animate: true }); // like its pan to the player
            }
        };
        if (!page.slow) page.draw();
    }, [currentMap, companion]);
    return <div ref={hostRef} data-testid="map-page" />;
}
rs.mock("../../pages/map/index.jsx", () => ({ default: FakeMapPage }));

// As src/features/*/do-fetch-*.mjs return them.
const noRewards = { skillLevelReward: [] };
const zone = (mapId: string, x: number, z: number) => ({
    id: `zone-${mapId}-${x}`,
    map: { id: mapId },
    position: { x, y: 1, z },
    outline: [
        { x: x - 5, y: 1, z: z - 5 },
        { x: x + 5, y: 1, z: z - 5 },
        { x, y: 1, z: z + 5 },
    ],
    top: 4,
    bottom: -1,
});
const objective = (id: string, zones: ReturnType<typeof zone>[]) => ({
    id,
    type: "visit",
    description: `Objective ${id}`,
    optional: false,
    maps: [{ id: "m-customs" }],
    zones,
});
const QUESTS = {
    achievements: [],
    prestige: [],
    tasks: [
        {
            id: "q1",
            name: "Delivery From the Past",
            factionName: "Any",
            trader: { id: "t1" },
            map: { id: "m-customs" },
            minPlayerLevel: 1,
            taskRequirements: [],
            traderRequirements: [],
            failConditions: [],
            objectives: [
                objective("o1", [zone("m-customs", 10, 20)]),
                objective("o2", [zone("m-customs", 40, 30), zone("m-woods", 5, 5)]),
                objective("o3", []),
            ],
            startRewards: noRewards,
            finishRewards: noRewards,
            failureOutcome: noRewards,
        },
    ],
};
const MAPS = {
    maps: [
        { id: "m-customs", name: "Customs", normalizedName: "customs", bosses: [] },
        { id: "m-woods", name: "Woods", normalizedName: "woods", bosses: [] },
    ],
    mobs: [],
};

const loadQuests = (data = structuredClone(QUESTS)) => store.dispatch(fetchQuests.fulfilled(data, "r", undefined));
const loadMaps = (data = MAPS) => store.dispatch(fetchMaps.fulfilled(data, "r", undefined));

beforeEach(() => {
    // No network: every request stays pending.
    rs.stubGlobal(
        "fetch",
        rs.fn(() => new Promise(() => {})),
    );
    store.dispatch(trackerLoaded({ ...emptyTrackerData, marks: { q1: { state: "accepted", at: 1 } } }));
    store.dispatch(viewsLoaded(defaultViews));
    store.dispatch(fetchTraders.fulfilled([{ id: "t1", name: "Prapor", normalizedName: "prapor" }], "r", undefined));
    loadQuests();
    loadMaps();
    store.dispatch(notebookLoaded(emptyNotebook));
    store.dispatch(pinsLoaded([]));
    localStorage.clear();
    store.dispatch(photosAllowed());
    invoke.mockReset().mockResolvedValue(undefined);
    rs.stubGlobal(
        "createImageBitmap",
        rs.fn(async () => ({ width: 800, height: 600, close: () => {} })),
    );
    page.drawPins = () => {};
    page.companions = [];
    page.level.mockClear();
    page.panOnDraw = false;
    page.slow = false;
});

afterEach(async () => {
    rs.useRealTimers();
    cleanup();
    await pause(5); // the tab frees the map a moment later
    rs.unstubAllGlobals();
});

type Shown = { mapKey?: string; focus?: PinFocus | null };

async function setup(first: Shown = {}) {
    const onShowPins = rs.fn<(mapKeys: string[], objectiveId: string) => void>();
    const onOpenQuest = rs.fn<(questId: string) => void>();
    const tree = ({ mapKey = "customs", focus = null }: Shown) => (
        <Provider store={store}>
            <MemoryRouter>
                <Routes location={`/map/${mapKey}`}>
                    <Route
                        path="/map/:currentMap"
                        element={
                            <MapTab
                                mapKey={mapKey}
                                focus={focus}
                                onShowPins={onShowPins}
                                // A new function on every render: the page must not notice.
                                onOpenQuest={(questId) => onOpenQuest(questId)}
                            />
                        }
                    />
                </Routes>
                <PinMessages />
            </MemoryRouter>
        </Provider>
    );
    const view = render(tree(first));
    await screen.findByTestId("map-page");
    return { onShowPins, onOpenQuest, show: (next: Shown) => view.rerender(tree(next)), unmount: view.unmount };
}

const container = () => page.map.getContainer();
const focusPins = () => [...container().querySelectorAll<HTMLElement>(".desktop-focus-pin")];
const popup = () => container().querySelector<HTMLElement>(".leaflet-popup");
const doneBox = () => container().querySelector<HTMLInputElement>("input[data-objective-id]") as HTMLInputElement;
const tracker = () => store.getState().tracker.data;
const shownPins = () => selectTrackerView(store.getState()).shownObjectiveIds;
const message = () => screen.queryByText("Marked as done");
const pause = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

// Opens a popup as the page makes them: built long before it opens, then decorated by the app.
function pagePopup(objectiveId: string) {
    const content = document.createElement("div");
    const link = document.createElement("a");
    link.textContent = "Delivery From the Past";
    content.append(link);
    page.companions[0].decoratePopup(
        content,
        link,
        { id: "q1", name: "Delivery From the Past" },
        { id: objectiveId, description: `Objective ${objectiveId}` },
    );
    return L.marker([0, 0]).addTo(page.map).bindPopup(content);
}

test("goes to the objective's pin once the map is drawn", async () => {
    loadQuests({ ...QUESTS, tasks: [] });
    loadMaps({ ...MAPS, maps: [] });
    await setup({ focus: { objectiveId: "o1", token: "a" } });
    expect(focusPins()).toHaveLength(0);
    act(() => void loadQuests());
    expect(focusPins()).toHaveLength(0); // still no telling which pins are on this map
    act(() => void loadMaps());

    expect(focusPins()).toHaveLength(1);
    expect(page.map.getCenter().lat).toBeCloseTo(20);
    expect(page.map.getCenter().lng).toBeCloseTo(10);
    expect(popup()?.textContent).toContain("Delivery From the Past");
    expect(popup()?.textContent).toContain("Objective o1");
    expect(page.level).toHaveBeenCalledTimes(1);
});

test("the page's pan to the player doesn't take the map away from the pin, a later one does", async () => {
    page.panOnDraw = true;
    await setup({ focus: { objectiveId: "o1", token: "a" } });
    await pause(400);
    expect(page.map.getCenter().lat).toBeCloseTo(20);
    expect(page.map.getCenter().lng).toBeCloseTo(10);

    act(() => void page.map.setView([-30, -30], 3, { animate: true }));
    await pause(400);
    expect(page.map.getCenter().lat).toBeCloseTo(-30);
});

test("an objective without a pin on this map changes nothing", async () => {
    const { show } = await setup({ focus: { objectiveId: "o3", token: "a" } });
    show({ focus: { objectiveId: "gone", token: "b" } });
    expect(focusPins()).toHaveLength(0);
    expect(page.map.getCenter().lat).toBeCloseTo(0);
    expect(page.map.getCenter().lng).toBeCloseTo(0);
});

test("asks again with a new token, and not after a redraw", async () => {
    const { show } = await setup({ focus: { objectiveId: "o1", token: "a" } });
    expect(focusPins()).toHaveLength(1);

    // A refresh of the data or a redraw while they show leaves one pin.
    act(() => void loadQuests(structuredClone({ ...QUESTS, achievements: [] })));
    act(() => page.draw());
    expect(focusPins()).toHaveLength(1);

    fireEvent.click(container());
    await waitFor(() => expect(focusPins()).toHaveLength(0));
    act(() => page.draw());
    act(() => void loadQuests(structuredClone({ ...QUESTS, tasks: [{ ...QUESTS.tasks[0], name: "Renamed" }] })));
    show({ focus: { objectiveId: "o1", token: "a" } });
    expect(focusPins()).toHaveLength(0);

    show({ focus: { objectiveId: "o1", token: "b" } });
    expect(focusPins()).toHaveLength(1);
    show({ focus: { objectiveId: "o2", token: "c" } });
    expect(focusPins()).toHaveLength(1);
    expect(page.map.getCenter().lng).toBeCloseTo(40);
});

test("going to another map drops the pins being looked at", async () => {
    const { show, unmount } = await setup({ focus: { objectiveId: "o1", token: "a" } });
    expect(focusPins()).toHaveLength(1);
    show({ mapKey: "woods" });
    expect(focusPins()).toHaveLength(0);

    show({ mapKey: "customs", focus: { objectiveId: "o2", token: "b" } });
    expect(page.map.getCenter().lng).toBeCloseTo(40);
    show({ mapKey: "woods", focus: { objectiveId: "o2", token: "c" } });
    expect(focusPins()).toHaveLength(1);
    expect(page.map.getCenter().lng).toBeCloseTo(5);

    // Nothing is drawn on the map that is still there.
    page.slow = true;
    show({ mapKey: "customs", focus: { objectiveId: "o1", token: "d" } });
    expect(focusPins()).toHaveLength(0);
    act(() => page.draw());
    expect(focusPins()).toHaveLength(1);

    unmount();
    expect(focusPins()).toHaveLength(0);
});

test("ticking a pin marks it done and Undo takes it back", async () => {
    await setup({ focus: { objectiveId: "o1", token: "a" } });
    fireEvent.click(doneBox());
    expect(tracker().ticked).toEqual(["o1"]);
    expect(shownPins()).not.toContain("o1");
    expect(focusPins()).toHaveLength(0);
    expect(message()).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(tracker().ticked).toEqual([]);
    expect(tracker().pinOverrides).toEqual({});
    expect(shownPins()).toContain("o1");
    expect(message()).toBeNull();
});

test("ticking a pin shown by hand removes it, and Undo restores the choice", async () => {
    await setup();
    act(() => {
        store.dispatch(pinOverrideSet({ id: "q1", value: "hidden" }));
        store.dispatch(pinOverrideSet({ id: "o1", value: "shown" }));
    });
    expect(shownPins()).toEqual(["o1"]);
    act(() => void pagePopup("o1").openPopup());
    fireEvent.click(doneBox());
    expect(tracker().ticked).toEqual(["o1"]);
    expect(tracker().pinOverrides).toEqual({ q1: "hidden" });
    expect(shownPins()).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(tracker().ticked).toEqual([]);
    expect(tracker().pinOverrides).toEqual({ q1: "hidden", o1: "shown" });
    expect(shownPins()).toEqual(["o1"]);
});

test("ticking a pin of a quest shown by hand leaves the quest's choice alone", async () => {
    await setup();
    act(() => void store.dispatch(pinOverrideSet({ id: "q1", value: "shown" })));
    act(() => void pagePopup("o1").openPopup());
    fireEvent.click(doneBox());
    expect(shownPins()).not.toContain("o1");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(tracker().pinOverrides).toEqual({ q1: "shown" });
    expect(shownPins()).toContain("o1");
});

test("a second tick replaces the message, and Undo takes back only that one", async () => {
    await setup();
    for (const id of ["o1", "o2"]) {
        act(() => void pagePopup(id).openPopup());
        fireEvent.click(container().querySelector(`[data-objective-id="${id}"]`) as HTMLElement);
    }
    expect(screen.getAllByText("Marked as done")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(tracker().ticked).toEqual(["o1"]);
});

test("the message stays 6 seconds, counted from the last tick, even when the window isn't in front", async () => {
    await setup();
    const first = pagePopup("o1");
    const second = pagePopup("o2");
    rs.useFakeTimers();
    const advance = (ms: number) => act(() => void rs.advanceTimersByTime(ms));
    act(() => void first.openPopup());
    fireEvent.click(doneBox());
    advance(4000);
    act(() => void second.openPopup());
    fireEvent.click(container().querySelector('[data-objective-id="o2"]') as HTMLElement);
    advance(10); // a click counts as "away" only from the next moment on
    fireEvent.click(document.body);
    fireEvent.blur(window); // back to the game
    advance(5800);
    expect(message()).toBeTruthy();
    advance(300);
    expect(message()).toBeNull();
});

test("unticking shows no message and takes back the one about that objective", async () => {
    await setup();
    act(() => void pagePopup("o1").openPopup());
    fireEvent.click(doneBox());
    expect(message()).toBeTruthy();
    fireEvent.click(doneBox());
    expect(tracker().ticked).toEqual([]);
    expect(message()).toBeNull();
});

test("open popups follow the ticks", async () => {
    await setup();
    const marker = pagePopup("o1");
    act(() => void store.dispatch(objectiveTicked({ objectiveId: "o1", ticked: true })));
    act(() => void marker.openPopup());
    expect(doneBox().checked).toBe(true); // built before the tick
    act(() => void store.dispatch(objectiveTicked({ objectiveId: "o1", ticked: false })));
    expect(doneBox().checked).toBe(false);
});

test("the page gets one companion for good, which calls the newest callbacks", async () => {
    const { show, onOpenQuest } = await setup();
    show({ mapKey: "woods" });
    act(() => void store.dispatch(mapViewChanged({ panelOpen: false })));
    expect(page.companions).toHaveLength(2); // one per map drawn
    expect(page.companions[0]).toBe(page.companions[1]);
    act(() => void pagePopup("o1").openPopup());
    fireEvent.click(popup()?.querySelector("a:not(.leaflet-popup-close-button)") as HTMLElement);
    expect(onOpenQuest.mock.calls).toEqual([["q1"]]);
});

test("opening the panel tells the map its size", async () => {
    await setup();
    const invalidateSize = rs.spyOn(page.map, "invalidateSize");
    fireEvent.click(screen.getByRole("button", { name: "Hide panel" }));
    expect(invalidateSize.mock.calls).toEqual([[{ animate: false }]]);
    fireEvent.click(screen.getByRole("button", { name: "Show panel" }));
    expect(invalidateSize).toHaveBeenCalledTimes(2);
});

test("leaving the tab frees the map once, after the page has let go of it", async () => {
    const { unmount } = await setup({ focus: { objectiveId: "o1", token: "a" } });
    const remove = rs.spyOn(page.map, "remove");
    unmount();
    await pause(5);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(container().querySelector(".leaflet-pane")).toBeNull();
    await pause(50);
    expect(remove).toHaveBeenCalledTimes(1);
});

test("leaving the tab in the middle of a zoom frees the map without an error", async () => {
    const { unmount } = await setup();
    const map = page.map;
    // jsdom has no transitions, so Leaflet wouldn't animate by itself.
    Object.assign(map, { _zoomAnimated: true });
    map.setView([1, 1], 4, { animate: true });
    await waitFor(() => expect(map._animatingZoom).toBe(true));
    const remove = rs.spyOn(map, "remove");
    unmount();
    await pause(400); // an error in a timer fails the run
    expect(remove).toHaveBeenCalledTimes(1);
});

test("nor does a pan under way give one", async () => {
    const { unmount } = await setup();
    const map = page.map;
    // This pan interrupts Leaflet's own way back into these bounds, and Leaflet loses hold of that one.
    map.setMaxBounds([
        [20, 20],
        [900, 900],
    ]);
    map.setView([70, 80], 3, { animate: true });
    const remove = rs.spyOn(map, "remove");
    unmount();
    await pause(400);
    expect(remove).toHaveBeenCalledTimes(1);
});

test("leaving the tab before the map was drawn works, also in the moment it is", async () => {
    page.slow = true;
    const first = await setup();
    first.unmount();
    await pause(5);

    const second = await setup();
    const remove = rs.spyOn(page.map, "remove");
    act(() => {
        page.draw();
        second.unmount();
    });
    await pause(5);
    expect(remove).toHaveBeenCalledTimes(1);
});

test("a new map in the same tab frees the old one", async () => {
    const { unmount } = await setup({ focus: { objectiveId: "o1", token: "a" } });
    const old = page.map;
    const removeOld = rs.spyOn(old, "remove");
    act(() => page.renew());
    await pause(5);
    expect(page.map).not.toBe(old);
    expect(removeOld).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("complementary", { name: "Map panel" }).contains(page.layers)).toBe(true);

    const removeNew = rs.spyOn(page.map, "remove");
    act(() => page.draw());
    await pause(5);
    expect(removeNew).not.toHaveBeenCalled();
    unmount();
    await pause(5);
    expect(removeNew).toHaveBeenCalledTimes(1);
    expect(removeOld).toHaveBeenCalledTimes(1);
});

test("the layer control ends up in the panel", async () => {
    await setup();
    const panel = screen.getByRole("complementary", { name: "Map panel" });
    expect(panel.contains(page.layers)).toBe(true);
    expect(container().contains(page.layers)).toBe(false);
});

test("the panel's pin button asks for this very map", async () => {
    const { onShowPins } = await setup();
    fireEvent.click(screen.getByRole("button", { name: /^Delivery From the Past/ }));
    fireEvent.click(screen.getByRole("button", { name: "Go to pin: Objective o2" }));
    expect(onShowPins.mock.calls).toEqual([[["customs"], "o2"]]);
});

// A pin of the page that isn't a quest's, alone in its layer.
function pagePin(map: L.Map, layerKey: string, x: number, title: string, content?: string) {
    const marker = L.marker([0, x], { position: { x, y: 1, z: 0 }, title });
    if (content) {
        marker.bindPopup(content);
    }
    Object.assign(L.layerGroup([marker]), { key: layerKey }).addTo(map);
    return marker;
}

const WEBP = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 \0\0\0\0\0");
const FIELD = "Paste an image or its address";
const photos = () => store.getState().notebook.data.photos;
const addButton = () => screen.getByRole("button", { name: "+ Photo" });
const field = () => screen.getByLabelText(FIELD);
const openField = () => {
    fireEvent.click(addButton());
    return field();
};
const paste = () =>
    fireEvent.paste(field(), { clipboardData: { files: [new File([WEBP], "a.webp")], getData: () => "" } });
const thumbnails = () => screen.queryAllByRole("button", { name: /^Photo \d+ of \d+: / });
const centre = () => ({ ...page.map.getCenter(), zoom: page.map.getZoom() });

let lastPhoto = 0;
const addPhotoTo = (place: PhotoPlace) => {
    lastPhoto++;
    const id = `00000000-0000-4000-8000-${String(lastPhoto).padStart(12, "0")}`;
    act(() => void store.dispatch(photoAdded({ id, place, placeName: "", addedAt: lastPhoto })));
    return id;
};

test("a photo added in a popup shows there, and neither the popup nor the map moves", async () => {
    await setup();
    const marker = pagePopup("o1");
    marker.options.position = { x: 10, y: 1, z: 20 };
    marker.remove().addTo(page.map);
    const update = rs.spyOn(marker.getPopup() as L.Popup, "update");
    act(() => void marker.openPopup());
    const opened = popup();
    expect(opened?.contains(addButton())).toBe(true);
    const updates = update.mock.calls.length;

    // Half out of view: Leaflet would pan to a popup that is updated now.
    act(() => void page.map.setView([75, 0], 3, { animate: false }));
    const before = centre();
    openField();
    paste();
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText("Adding…")).toBeNull());
    paste();
    await waitFor(() => expect(thumbnails()).toHaveLength(2));
    await pause(300); // a pan's time

    expect(opened?.contains(thumbnails()[0])).toBe(true);
    expect(popup()).toBe(opened);
    expect(marker.isPopupOpen()).toBe(true);
    expect(centre()).toEqual(before);
    expect(update).toHaveBeenCalledTimes(updates);
    expect(document.activeElement).toBe(field());
    expect(page.companions).toHaveLength(1);
    expect(photos()[0]).toMatchObject({
        place: { kind: "objectivePin", objectiveId: "o1", map: "customs", position: { x: 10, y: 1, z: 20 } },
        placeName: "Delivery From the Past: Objective o1",
    });
});

test("a popup that opens with photos is measured again once they are in it, and only then", async () => {
    await setup();
    const marker = pagePin(page.map, "lock", 10, "Lock", "Lock");
    addPhotoTo({ kind: "pin", pin: "lock", map: "customs", position: { x: 10, y: 1, z: 0 } });
    const shown: number[] = [];
    const bound = marker.getPopup() as L.Popup;
    const update = bound.update.bind(bound);
    rs.spyOn(bound, "update").mockImplementation(() => {
        shown.push(thumbnails().length);
        update();
    });
    act(() => void marker.openPopup());
    expect(shown[shown.length - 1]).toBe(1);
    expect(shown.filter((count) => count === 1)).toHaveLength(1);

    const updates = shown.length;
    fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
    act(() => void store.dispatch(photoRestored()));
    expect(shown).toHaveLength(updates);

    // Opened again it is a popup that has to fit again.
    act(() => void marker.closePopup());
    expect(thumbnails()).toHaveLength(0);
    act(() => void marker.openPopup());
    expect(shown.filter((count) => count === 1)).toHaveLength(2);
});

test("keys typed in a popup's field don't reach the map", async () => {
    await setup();
    const marker = pagePin(page.map, "lock", 10, "Lock", "Lock");
    act(() => void marker.openPopup());
    const before = centre();
    // Leaflet listens for keys of the whole document while the map has the focus.
    const press = (target: Element, key: string, keyCode: number) => {
        container().focus();
        fireEvent.keyDown(target, { key, keyCode });
    };
    for (const [key, keyCode] of [
        ["ArrowLeft", 37],
        ["Escape", 27],
    ] as const) {
        press(screen.queryByLabelText(FIELD) ?? openField(), key, keyCode);
        press(addButton(), key, keyCode);
    }
    await pause(300);
    expect(centre()).toEqual(before);
    expect(marker.isPopupOpen()).toBe(true);

    // The map does hear the same key from elsewhere.
    press(container(), "Escape", 27);
    expect(marker.isPopupOpen()).toBe(false);
});

test("the mouse in the strip doesn't act on the map", async () => {
    await setup();
    const marker = pagePin(page.map, "lock", 10, "Lock", "Lock");
    act(() => void marker.openPopup());
    const heard = rs.fn();
    page.map.on("preclick click dblclick mousedown", heard);
    const before = centre();

    const input = openField();
    fireEvent.mouseDown(input);
    fireEvent.mouseUp(input);
    fireEvent.click(input);
    fireEvent.doubleClick(input);
    expect(fireEvent.wheel(input, { deltaY: 120 })).toBe(true); // left to the list to scroll
    expect(heard).not.toHaveBeenCalled();

    // Text selected past the popup's edge: the click goes to what the two ends have in common.
    const pane = page.map.getPane("mapPane") as HTMLElement;
    fireEvent.mouseDown(input);
    fireEvent.mouseUp(container());
    fireEvent.click(pane);
    await pause(300);
    expect(heard).not.toHaveBeenCalled();
    expect(marker.isPopupOpen()).toBe(true);
    expect(centre()).toEqual(before);

    // A click of the map's own still closes it.
    fireEvent.click(pane);
    expect(marker.isPopupOpen()).toBe(false);
});

test("removing a photo leaves the popup open", async () => {
    await setup();
    const marker = pagePin(page.map, "lock", 10, "Lock", "Lock");
    addPhotoTo({ kind: "pin", pin: "lock", map: "customs", position: { x: 10, y: 1, z: 0 } });
    act(() => void marker.openPopup());
    const cross = screen.getByRole("button", { name: "Remove photo" });
    // After a real click React renders before the next listener runs: by then the ✕ is in no popup.
    // eslint-disable-next-line @eslint-react/dom-no-flush-sync
    cross.closest(".desktop-pin-photos")?.addEventListener("click", () => flushSync(() => {}));
    fireEvent.click(cross);
    expect(photos()).toHaveLength(0);
    expect(cross.isConnected).toBe(false);
    expect(marker.isPopupOpen()).toBe(true);
});

test("a transit takes a photo", async () => {
    await setup();
    const marker = pagePin(page.map, "extract_transit", 10, "Transit to Woods");
    act(() => void marker.openPopup());
    expect(popup()?.textContent).toContain("Transit to Woods");
    openField();
    paste();
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect(photos()).toMatchObject([
        {
            place: { kind: "pin", pin: "transit", map: "customs", position: { x: 10, y: 1, z: 0 } },
            placeName: "Transit to Woods",
        },
    ]);
    expect(marker.getElement()?.classList.contains("desktop-has-photos")).toBe(true);
});

test("a photo of one pin shows on that pin only, one of the objective on all", async () => {
    await setup();
    const spots = [10, 40].map((x) => ({ x, y: 1, z: 20 }));
    const markers = spots.map((position) => {
        const marker = pagePopup("o2").remove();
        marker.options.position = position;
        return marker.addTo(page.map);
    });
    const shown = markers.map((marker) => () => {
        act(() => void marker.openPopup());
        return thumbnails().length;
    });
    addPhotoTo({ kind: "objectivePin", objectiveId: "o2", map: "customs", position: spots[0] });
    expect(shown.map((count) => count())).toEqual([1, 0]);
    addPhotoTo({ kind: "objective", objectiveId: "o2" });
    expect(shown.map((count) => count())).toEqual([2, 1]);
});

test("a pin gone to with 📍 takes photos too", async () => {
    await setup({ focus: { objectiveId: "o1", token: "a" } });
    expect(popup()?.contains(addButton())).toBe(true);
    openField();
    paste();
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect(photos()[0].place).toEqual({
        kind: "objectivePin",
        objectiveId: "o1",
        map: "customs",
        position: { x: 10, y: 1, z: 20 },
    });
    expect(focusPins()[0].classList.contains("desktop-has-photos")).toBe(true);
    expect(page.map.getCenter().lng).toBeCloseTo(10);
});

test("undoing a removal brings the photo back to the open popup", async () => {
    await setup();
    const marker = pagePin(page.map, "switch", 10, "", "Power switch");
    addPhotoTo({ kind: "pin", pin: "switch", map: "customs", position: { x: 10, y: 1, z: 0 } });
    act(() => void marker.openPopup());
    fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
    expect(thumbnails()).toHaveLength(0);
    expect(marker.getElement()?.classList.contains("desktop-has-photos")).toBe(false);
    act(() => void store.dispatch(photoRestored()));
    expect(thumbnails()).toHaveLength(1);
    expect(marker.getElement()?.classList.contains("desktop-has-photos")).toBe(true);
    expect(marker.isPopupOpen()).toBe(true);
});

test("the next pin's strip starts afresh", async () => {
    await setup();
    const [first, second] = [10, 40].map((x) => pagePin(page.map, "lock", x, `Lock ${x}`, "Lock"));
    act(() => void first.openPopup());
    fireEvent.change(openField(), { target: { value: "half an addr" } });
    act(() => void second.openPopup());
    expect(screen.queryByLabelText(FIELD)).toBeNull();
    expect(popup()).not.toBeNull();
});

test("pins drawn with a new map are known as that map's", async () => {
    const drawn: L.Marker[] = [];
    page.drawPins = (map, mapKey) => drawn.push(pagePin(map, "lock", drawn.length, mapKey, "Lock"));
    const { show } = await setup();
    show({ mapKey: "woods" });
    expect(drawn).toHaveLength(2);
    act(() => void drawn[1].openPopup());
    openField();
    paste();
    await waitFor(() => expect(photos()).toHaveLength(1));
    expect(photos()[0]).toMatchObject({ place: { map: "woods" }, placeName: "woods" });
});

test("a new map in the same tab has its pins watched", async () => {
    await setup();
    act(() => page.renew());
    const marker = pagePin(page.map, "lock", 10, "Lock", "Lock");
    act(() => void marker.openPopup());
    expect(popup()?.contains(addButton())).toBe(true);
});

test("when the page redraws a pin, the photo on its way still arrives and shows on the new one", async () => {
    let saved = () => {};
    invoke.mockImplementation(() => new Promise<void>((resolve) => (saved = resolve)));
    await setup();
    const old = pagePin(page.map, "lock", 10, "Lock", "Lock");
    act(() => void old.openPopup());
    openField();
    paste();
    await waitFor(() => expect(invoke).toHaveBeenCalled());
    let redrawn = old;
    act(() => {
        old.remove(); // closes the popup
        redrawn = pagePin(page.map, "lock", 10, "Lock", "Lock");
    });
    expect(screen.queryByLabelText(FIELD)).toBeNull();
    await act(async () => saved());
    await waitFor(() => expect(photos()).toHaveLength(1));
    expect(redrawn.getElement()?.classList.contains("desktop-has-photos")).toBe(true);
    act(() => void redrawn.openPopup());
    expect(thumbnails()).toHaveLength(1);
    expect(screen.queryByLabelText(FIELD)).toBeNull();
});

const ownPin = (id: string, more: Partial<OwnPin> = {}): OwnPin => ({
    ...defaultLook,
    id,
    map: "customs",
    name: `Pin ${id}`,
    floor: null,
    spot: { x: 10, z: 10 },
    ...more,
});
const savedPins = () => store.getState().pins.data;
const drafts = () => store.getState().pins.drafts;
const loadPins = (...pins: OwnPin[]) => act(() => void store.dispatch(pinsLoaded(pins)));
const at = (x: number, z: number) => {
    const point = page.map.latLngToContainerPoint([z, x]);
    return { clientX: point.x, clientY: point.y };
};
const clickMap = (x: number, z: number) => fireEvent.click(container(), at(x, z));
const rightClickMap = (x: number, z: number) => fireEvent.contextMenu(container(), at(x, z));
const button = (name: string) => screen.getByRole("button", { name });
const clickButton = (name: string) => fireEvent.click(button(name));
const panel = () => within(screen.getByRole("complementary", { name: "Map panel" }));
const goToPin = (name: string) => fireEvent.click(panel().getByRole("button", { name }));
const nameField = () => screen.getByLabelText<HTMLInputElement>("Name");
const typeName = (value: string) => fireEvent.change(nameField(), { target: { value } });
const form = (title = "New pin") => screen.queryByRole("heading", { name: title });
const mapPins = () =>
    [...container().querySelectorAll<HTMLElement>(".desktop-own-pin-marker")].map((element) => element.title).sort();
const editedPin = () => container().querySelector<HTMLElement>(".desktop-draft-pin");
const squares = () => container().querySelectorAll(".desktop-draft-square");
const listed = () => screen.queryAllByRole("button", { name: /^Edit / }).map((each) => each.ariaLabel?.slice(5));
// Where a place of the map is in the window: its area ends at the window's right side.
const onScreen = (x: number, z: number) => at(x, z).clientX - page.map.getContainer().clientWidth;
const setFullScreen = (element: Element | null) => {
    Object.defineProperty(document, "fullscreenElement", { configurable: true, value: element });
    fireEvent(document, new Event("fullscreenchange"));
};
const hidePanel = () => act(() => void store.dispatch(mapViewChanged({ panelOpen: false })));

test("a pin is made with a click, named and saved, and shows in list and map", async () => {
    await setup();
    act(() => showFloor(page.map, "Underground"));
    clickButton("+ New pin");
    expect(screen.getByText("Click the map where the pin goes.")).toBeTruthy();
    clickMap(12, 20);
    expect(form()).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Quests/ })).toBeNull();
    expect(editedPin()).toBeTruthy();
    expect(savedPins()).toEqual([]);

    typeName("Cache");
    clickButton("Save");
    expect(form()).toBeNull();
    expect(editedPin()).toBeNull();
    expect(listed()).toEqual(["Cache"]);
    expect(mapPins()).toEqual(["Cache"]);
    expect(savedPins()).toMatchObject([{ map: "customs", spot: { x: 12, z: 20 }, floor: "Underground" }]);
    expect(savedPins()[0].id).toMatch(/^[0-9a-f-]{36}$/);

    // The next click on the map is only a click again.
    clickMap(5, 5);
    expect(form()).toBeNull();
});

test("a copy is placed with a click and keeps everything but its place until it is saved", async () => {
    const line = { kind: "line" as const, points: [{ x: 20, z: 10 }] };
    const original = ownPin("a", {
        name: "Cache",
        icon: "run",
        group: "Loose Loot",
        color: "#57d26a",
        shape: line,
        width: 7,
        opacity: 40,
        filled: false,
    });
    loadPins(original);
    await setup();
    clickButton("Copy Cache");
    expect(screen.getByText("Click the map where the copy of Cache goes.")).toBeTruthy();
    clickMap(30, 40);
    expect(form()).toBeTruthy();
    expect(nameField().value).toBe("Cache");
    expect(savedPins()).toEqual([original]);

    clickButton("Save");
    expect(savedPins()).toHaveLength(2);
    const copy = savedPins()[1];
    expect(copy.id).not.toBe("a");
    expect(copy).toEqual({
        ...original,
        id: copy.id,
        spot: { x: 30, z: 40 },
        shape: { kind: "line", points: [{ x: 40, z: 40 }] },
    });
    expect(listed()).toEqual(["Cache", "Cache"]);
});

test("Copy in a pin's popup asks for the copy's place; a right click places it, Esc gives up", async () => {
    loadPins(ownPin("a", { name: "Cache", group: "Spawns" }));
    await setup();
    goToPin("Cache");
    const copy = [...popup()!.querySelectorAll("button")].find((each) => each.textContent === "Copy")!;
    act(() => copy.click());
    expect(popup()).toBeNull();
    fireEvent.keyDown(container(), { key: "Escape" });
    expect(screen.queryByText("Click the map where the copy of Cache goes.")).toBeNull();
    clickMap(30, 40);
    expect(form()).toBeNull();

    act(() => copy.click());
    rightClickMap(30, 40);
    expect(drafts().customs.pin).toMatchObject({ name: "Cache", group: "Spawns", spot: { x: 30, z: 40 } });
    expect(drafts().customs.isNew).toBe(true);
});

test("a right click makes a pin there, and none while one is being edited", async () => {
    await setup();
    rightClickMap(12, 20);
    const { customs } = drafts();
    expect(customs.pin.spot).toEqual({ x: 12, z: 20 });
    expect(rightClickMap(-5, -5)).toBe(false); // the browser's menu stays away all the same
    expect(drafts().customs).toBe(customs);
});

test("a right click answers the question for a place", async () => {
    await setup();
    clickButton("+ New pin");
    rightClickMap(12, 20);
    expect(drafts().customs.pin.spot).toEqual({ x: 12, z: 20 });
    clickButton("Cancel");
    expect(button("+ New pin")).toBeTruthy();
    clickMap(5, 5);
    expect(form()).toBeNull();
});

test("no pin is made in full screen, where its form isn't", async () => {
    await setup();
    clickButton("+ New pin");
    try {
        setFullScreen(container());
        clickMap(5, 5);
        rightClickMap(5, 5);
        expect(drafts()).toEqual({});
    } finally {
        setFullScreen(null);
    }
    rightClickMap(5, 5);
    expect(form()).toBeTruthy();
});

test("Edit in a popup leaves the full screen for the form", async () => {
    loadPins(ownPin("a"));
    await setup();
    goToPin("Pin a");
    const exitFullscreen = rs.fn(async () => setFullScreen(null));
    Object.assign(document, { exitFullscreen });
    try {
        setFullScreen(container());
        fireEvent.click(container().querySelector(".desktop-own-pin-edit") as HTMLElement);
        await waitFor(() => expect(form("Edit pin")).toBeTruthy());
        expect(exitFullscreen).toHaveBeenCalledTimes(1);
    } finally {
        setFullScreen(null);
        Reflect.deleteProperty(document, "exitFullscreen");
    }
});

test("Cancel leaves the saved pin as it was", async () => {
    const pin = ownPin("a");
    loadPins(pin);
    await setup();
    clickButton("Edit Pin a");
    expect(form("Edit pin")).toBeTruthy();
    expect(mapPins()).toEqual([]); // only the one being edited
    typeName("Other");
    clickButton("Circle");
    expect(squares()).toHaveLength(1);
    clickButton("Cancel");
    expect(savedPins()).toEqual([pin]);
    expect(mapPins()).toEqual(["Pin a"]);
    expect(squares()).toHaveLength(0);

    clickButton("Edit Pin a");
    expect(nameField().value).toBe("Pin a");
    fireEvent.keyDown(nameField(), { key: "Escape" });
    expect(form("Edit pin")).toBeNull();
    expect(savedPins()).toEqual([pin]);
});

test("an unsaved pin waits on its map", async () => {
    const { show, unmount } = await setup();
    rightClickMap(12, 20);
    typeName("On customs");
    show({ mapKey: "woods" }); // a raid
    expect(form()).toBeNull();
    expect(editedPin()).toBeNull();
    rightClickMap(3, 4);
    expect(nameField().value).toBe("");
    typeName("On woods");

    show({ mapKey: "customs" });
    expect(nameField().value).toBe("On customs");
    expect(editedPin()).toBeTruthy();
    unmount(); // another tab
    await setup();
    expect(nameField().value).toBe("On customs");
    clickButton("Save");
    expect(savedPins()).toMatchObject([{ name: "On customs", map: "customs", spot: { x: 12, z: 20 } }]);
    expect(drafts().woods.pin).toMatchObject({ name: "On woods", map: "woods", spot: { x: 3, z: 4 } });
});

test("a redraw keeps the pin being edited", async () => {
    loadPins(ownPin("a", { group: "Spawns" }), ownPin("b", { floor: "Underground" }));
    await setup();
    clickButton("Edit Pin b");
    expect(shownFloor(page.map)).toBe("Underground");
    typeName("Route");
    clickButton("Line");
    clickMap(20, 20);
    act(() => page.draw());
    expect(shownFloor(page.map)).toBe("Underground");
    expect(nameField().value).toBe("Route");
    expect(container().querySelectorAll(".desktop-draft-pin")).toHaveLength(1);
    expect(mapPins()).toEqual(["Pin a"]);
    clickMap(30, 20);
    clickButton("Save");
    expect(savedPins()[1]).toMatchObject({
        name: "Route",
        shape: {
            kind: "line",
            points: [
                { x: 20, z: 20 },
                { x: 30, z: 20 },
            ],
        },
    });
});

test("a redraw goes on asking for a place", async () => {
    await setup();
    clickButton("+ New pin");
    act(() => page.draw());
    clickMap(12, 20);
    expect(drafts().customs.pin.spot).toEqual({ x: 12, z: 20 });
});

test("variants of a map share their pins", async () => {
    const { show } = await setup({ mapKey: "factory" });
    rightClickMap(12, 20);
    typeName("Stairs");
    show({ mapKey: "night-factory" });
    expect(nameField().value).toBe("Stairs");
    expect(editedPin()).toBeTruthy();
    clickButton("Save");
    expect(savedPins()[0].map).toBe("factory");
    expect(mapPins()).toEqual(["Stairs"]);
    show({ mapKey: "factory" });
    expect(listed()).toEqual(["Stairs"]);
    expect(mapPins()).toEqual(["Stairs"]);
    show({ mapKey: "customs" });
    expect(listed()).toEqual([]);
    expect(mapPins()).toEqual([]);
});

test("the panel opens for the form and hides again", async () => {
    await setup();
    hidePanel();
    const invalidateSize = rs.spyOn(page.map, "invalidateSize");
    rightClickMap(12, 20);
    expect(form()).toBeTruthy();
    expect(screen.queryByRole("button", { name: /(Hide|Show) panel/ })).toBeNull();
    expect(store.getState().views.data.map.panelOpen).toBe(false);
    expect(invalidateSize).toHaveBeenCalledTimes(1);
    clickButton("Save");
    expect(form()).toBeNull();
    expect(button("Show panel")).toBeTruthy();
    expect(store.getState().views.data.map.panelOpen).toBe(false);
    expect(invalidateSize).toHaveBeenCalledTimes(2);
});

test("the map stays where it is on the screen while the panel comes and goes", async () => {
    await setup();
    hidePanel();
    const before = onScreen(12, 20);
    rightClickMap(12, 20);
    expect(page.map.getSize().x).toBe(800);
    expect(onScreen(12, 20)).toBeCloseTo(before);
    clickButton("Cancel");
    expect(page.map.getSize().x).toBe(1068);
    expect(onScreen(12, 20)).toBeCloseTo(before);
});

test("a pin made where the panel opens stays in sight", async () => {
    await setup();
    hidePanel();
    const [x, z] = [page.map.containerPointToLatLng([100, 300]).lng, 0];
    rightClickMap(x, z);
    expect(at(x, z).clientX).toBeGreaterThanOrEqual(34);
    expect(at(x, z).clientX).toBeLessThan(60);
});

test("a pan under way doesn't take a new pin out of sight", async () => {
    await setup();
    hidePanel();
    page.map.setMaxBounds([
        [-100, -100],
        [100, 100],
    ]);
    act(() => void page.map.setView([-30, -30], 3, { animate: true })); // to the player
    await pause(50);
    rightClickMap(12, 20);
    const before = onScreen(12, 20);
    await pause(400);
    expect(onScreen(12, 20)).toBeCloseTo(before);
});

test("nor does the map on its way back inside its bounds", async () => {
    await setup();
    hidePanel();
    act(() => {
        page.map.setMaxBounds([
            [-100, -50],
            [100, 400],
        ]);
    });
    await pause(50);
    rightClickMap(12, 20);
    const before = onScreen(12, 20);
    await pause(400);
    expect(onScreen(12, 20)).toBeCloseTo(before);
    expect(at(12, 20).clientX).toBeGreaterThan(0);
});

test("coming back to a map with an unsaved pin leaves the whole map in view", async () => {
    const { show } = await setup();
    hidePanel();
    rightClickMap(12, 20);
    show({ mapKey: "woods" });
    expect(page.map.getCenter().lng).toBeCloseTo(0);
    show({ mapKey: "customs" });
    expect(page.map.getSize().x).toBe(800);
    expect(page.map.getCenter().lng).toBeCloseTo(0);
});

test("✎ on a pin out of view brings it into view, one in view stays where it is", async () => {
    loadPins(ownPin("far", { spot: { x: 200, z: 100 } }), ownPin("near"));
    await setup();
    clickButton("Edit Pin near");
    expect(page.map.getCenter().lng).toBeCloseTo(0);
    clickButton("Cancel");
    clickButton("Edit Pin far");
    expect(page.map.getCenter()).toMatchObject({ lat: 100, lng: 200 });
});

test("a pin in the list is gone to", async () => {
    loadPins(ownPin("a", { spot: { x: 200, z: 100 }, floor: "Underground" }));
    await setup();
    goToPin("Pin a");
    expect(page.map.getCenter().lng).toBeCloseTo(200);
    expect(shownFloor(page.map)).toBe("Underground");
    expect(popup()?.textContent).toContain("Pin a");
    fireEvent.click(container().querySelector(".desktop-own-pin-edit") as HTMLElement);
    expect(nameField().value).toBe("Pin a");
});

test("another pin's Edit doesn't throw away the one being edited", async () => {
    loadPins(ownPin("a"), ownPin("b", { spot: { x: 20, z: 20 } }));
    await setup();
    clickButton("Edit Pin a");
    typeName("Half done");
    fireEvent.click(container().querySelector(".desktop-own-pin-marker") as HTMLElement);
    expect(popup()?.textContent).toContain("Pin b");
    fireEvent.click(container().querySelector(".desktop-own-pin-edit") as HTMLElement);
    expect(nameField().value).toBe("Half done");
    expect(container().classList.contains("desktop-pin-editing")).toBe(true); // hides that button
    clickButton("Cancel");
    expect(container().classList.contains("desktop-pin-editing")).toBe(false);
});

test("the floor chosen in the form is shown on the map", async () => {
    await setup();
    rightClickMap(12, 20);
    fireEvent.change(screen.getByLabelText("Floor"), { target: { value: "2nd Floor" } });
    expect(shownFloor(page.map)).toBe("2nd Floor");
    fireEvent.change(screen.getByLabelText("Floor"), { target: { value: "" } });
    expect(shownFloor(page.map)).toBeNull();

    // The player can look at another one meanwhile.
    act(() => showFloor(page.map, "Underground"));
    typeName("Cellar");
    expect(shownFloor(page.map)).toBe("Underground");
    expect(drafts().customs.pin.floor).toBeNull();
});

test("a pin saved into a row that is turned off shows", async () => {
    loadPins(ownPin("a"));
    await setup();
    fireEvent.click(page.layers.querySelector('[data-key="Customized"] .leaflet-control-layers-selector') as Element);
    expect(mapPins()).toEqual([]);
    rightClickMap(12, 20);
    clickButton("Save");
    expect(mapPins()).toEqual(["Pin", "Pin a"]);
});

test("a pin saved before its map is drawn shows too", async () => {
    loadPins(ownPin("a"));
    const { unmount } = await setup();
    localStorage.setItem("savedMapSettings", JSON.stringify({ hiddenLayers: ["own_Customized"] })); // its row is off
    rightClickMap(12, 20);
    unmount();
    page.slow = true;
    await setup();
    clickButton("Save");
    act(() => page.draw());
    expect(mapPins()).toEqual(["Pin", "Pin a"]);
});

test("a new circle is 60 pixels big on the screen", async () => {
    await setup();
    rightClickMap(0, 0);
    clickButton("Circle");
    expect(drafts().customs.pin.shape).toEqual({ kind: "circle", radius: 7.5 }); // 8 pixels per meter
    clickButton("Cancel");
    act(() => {
        Object.assign(page.map.options, { maxZoom: 8 });
        page.map.setView([0, 0], 7, { animate: false });
    });
    rightClickMap(0, 0);
    clickButton("Circle");
    expect(drafts().customs.pin.shape).toEqual({ kind: "circle", radius: 1 });
});

test("changes in the form and on the map add up, also when they come together", async () => {
    await setup();
    rightClickMap(0, 0);
    clickButton("Line");
    act(() => {
        typeName("Route");
        clickMap(20, 20);
        clickMap(30, 20);
    });
    expect(drafts().customs.drawing?.points).toHaveLength(2);
    expect(drafts().customs.pin.name).toBe("Route");
    expect(nameField().value).toBe("Route");
});

test("typing in the form draws neither the page nor the saved pins again", async () => {
    loadPins(ownPin("a"), ownPin("b"));
    await setup();
    clickButton("Edit Pin b");
    const saved = container().querySelector(".desktop-own-pin-marker");
    const edited = editedPin();
    const { renders } = page;
    typeName("R");
    typeName("Ro");
    fireEvent.click(button("Circle"));
    fireEvent.change(screen.getByLabelText("Opacity"), { target: { value: "40" } });
    expect(page.renders).toBe(renders);
    expect(page.companions).toHaveLength(1);
    expect(container().querySelector(".desktop-own-pin-marker")).toBe(saved);
    expect(editedPin()).toBe(edited);
    expect(container().querySelector(".desktop-draft-shape")?.getAttribute("stroke-opacity")).toBe("0.4");
});

test("going to another map gives up asking for a place", async () => {
    const { show } = await setup();
    clickButton("+ New pin");
    show({ mapKey: "woods" });
    expect(button("+ New pin")).toBeTruthy();
    clickMap(5, 5);
    show({ mapKey: "customs" });
    expect(button("+ New pin")).toBeTruthy();
    clickMap(5, 5);
    expect(drafts()).toEqual({});
});

test("giving up asking leaves the map as it was", async () => {
    await setup();
    for (const giveUp of [() => clickButton("Cancel"), () => fireEvent.keyDown(document.body, { key: "Escape" })]) {
        clickButton("+ New pin");
        giveUp();
        expect(button("+ New pin")).toBeTruthy();
        clickMap(5, 5);
        expect(drafts()).toEqual({});
    }
});

test("no pin can be made before the map is drawn", async () => {
    page.slow = true;
    await setup();
    expect((button("+ New pin") as HTMLButtonElement).disabled).toBe(true);
    rightClickMap(5, 5);
    expect(drafts()).toEqual({});
    act(() => page.draw());
    expect((button("+ New pin") as HTMLButtonElement).disabled).toBe(false);
});

test("deleting from the form offers Undo, which brings the pin back on the map", async () => {
    loadPins(ownPin("a"), ownPin("b"));
    await setup();
    clickButton("Edit Pin a");
    typeName("Not kept");
    clickButton("Delete");
    expect(form("Edit pin")).toBeNull();
    expect(mapPins()).toEqual(["Pin b"]);
    expect(listed()).toEqual(["Pin b"]);
    expect(screen.getByText("Pin deleted")).toBeTruthy();
    clickButton("Undo");
    expect(mapPins()).toEqual(["Pin a", "Pin b"]);
    expect(listed()).toEqual(["Pin a", "Pin b"]);
});

test("replacing the progress in the middle of an edit closes the form", async () => {
    loadPins(ownPin("a"));
    await setup();
    clickButton("Edit Pin a");
    clickButton("Line");
    clickMap(20, 20);
    loadPins(ownPin("c"));
    expect(form("Edit pin")).toBeNull();
    expect(editedPin()).toBeNull();
    expect(mapPins()).toEqual(["Pin c"]);
    clickMap(30, 30);
    expect(drafts()).toEqual({});
});

test("a change on its way when the edit ends doesn't bring it back", async () => {
    await setup();
    rightClickMap(0, 0);
    clickButton("Line");
    act(() => {
        store.dispatch(pinsLoaded([]));
        clickMap(20, 20); // before React took the drawing off the map
    });
    expect(drafts()).toEqual({});
    expect(form()).toBeNull();
});

test("leaving the tab in the middle of a drawing frees the map without an error", async () => {
    loadPins(ownPin("a"));
    const { unmount } = await setup();
    rightClickMap(0, 0);
    clickButton("Area");
    clickMap(20, 20);
    const remove = rs.spyOn(page.map, "remove");
    const { customs } = drafts();
    unmount();
    await pause(50);
    expect(remove).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(drafts().customs).toBe(customs);
});

test("a new map in the same tab has the pins, and the old one lets go of them before it is freed", async () => {
    loadPins(ownPin("a"));
    await setup();
    rightClickMap(0, 0);
    const old = page.map;
    const removeOld = rs.spyOn(old, "remove").mockImplementation(() => {
        expect(old.getContainer().querySelectorAll(".desktop-own-pin-marker, .desktop-draft-pin")).toHaveLength(0);
        return old;
    });
    act(() => page.renew());
    await pause(5);
    expect(removeOld).toHaveBeenCalledTimes(1);
    expect(mapPins()).toEqual(["Pin a"]);
    expect(editedPin()).toBeTruthy();
    removeOld.mockRestore();
    old.remove();
});
