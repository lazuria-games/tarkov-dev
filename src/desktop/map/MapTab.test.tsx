import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import { Provider } from "react-redux";
import { MemoryRouter, Route, Routes, useParams } from "react-router";

import { fetchMaps } from "../../features/maps/index.js";
import { fetchQuests } from "../../features/quests/index.js";
import { fetchTraders } from "../../features/traders/index.js";
import store from "../store";
import { selectTrackerView } from "../tracker/selectors";
import { objectiveTicked, pinOverrideSet, trackerLoaded } from "../tracker/trackerSlice";
import { emptyTrackerData } from "../tracker/types";
import { defaultViews } from "../views/types";
import { mapViewChanged, viewsLoaded } from "../views/viewsSlice";
import MapTab, { type PinFocus } from "./MapTab";
import type { PopupObjective, PopupQuest } from "./pin-popup";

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
    level: rs.fn<(marker: L.Marker) => void>(),
    draw: () => {},
    renew: () => {}, // a new page, and so a new map, in the same tab
    panOnDraw: false,
    slow: false, // draws only when the test says so
};

function FakeMapPage(props: { companion: Companion }) {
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
        // jsdom measures everything 0×0, and Leaflet pans a popup into view.
        Object.defineProperties(element, { clientWidth: { value: 800 }, clientHeight: { value: 600 } });
        // Leaflet doesn't recognize jsdom's SVG by itself.
        const renderer = new L.SVG();
        const map = L.map(element, { crs: L.CRS.Simple, minZoom: 1, maxZoom: 5, renderer }).setView([0, 0], 3);
        renderer.addTo(map);
        const layers = document.createElement("div");
        layers.innerHTML = '<input type="checkbox" aria-label="Extracts">';
        element.append(layers);
        map.layerControl = { getContainer: () => layers };
        mapRef.current = map;
        Object.assign(page, { map, layers });
        return () => {
            map.setView([1, 1], 3, { animate: false }); // throws on a map that was removed
        };
    }, []);
    useEffect(() => {
        page.companions.push(companion);
        page.draw = () => {
            const map = mapRef.current as L.Map;
            map.setView([0, 0], 3, { animate: false });
            companion.onMapDrawn(map, currentMap as string, page.level);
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
