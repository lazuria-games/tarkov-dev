import { configureStore, type Middleware, type UnknownAction } from "@reduxjs/toolkit";
import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";

import { newDraft } from "../pins/draft";
import { defaultLook, type OwnPin } from "../pins/types";
import type { OwnPinsControl } from "../pins/use-own-pins";
import { pinOverrideSet, trackerLoaded, trackerReducer } from "../tracker/trackerSlice";
import { emptyTrackerData } from "../tracker/types";
import { mapViewChanged, viewsReducer } from "../views/viewsSlice";
import MapPanel from "./MapPanel";

// Objectives as do-fetch-quests.mjs leaves them in the store: zones and locations hold a map's id only.
const zoneOn = (mapId: string) => ({ id: `z-${mapId}`, map: { id: mapId }, position: { x: 1, y: 0, z: 2 } });
const objective = (id: string, mapId: string | null, pinned: boolean, optional = false) => ({
    id,
    description: `Objective ${id}`,
    optional,
    type: pinned ? "visit" : "shoot",
    maps: mapId ? [{ id: mapId }] : [],
    ...(pinned && mapId ? { zones: [zoneOn(mapId)] } : {}),
});
const task = (id: string, name: string, objectives: ReturnType<typeof objective>[]) => ({
    id,
    name,
    factionName: "Any",
    trader: { id: "t-prapor", name: "Prapor" },
    map: null,
    taskRequirements: [],
    failConditions: [],
    objectives,
});

const TASKS = [
    task("q-alpha", "Alpha", [
        objective("a-pin", "m-customs", true),
        objective("a-kill", null, false, true),
        objective("a-woods", "m-woods", true),
    ]),
    task("q-bravo", "Bravo", [objective("b-kill", "m-customs", false)]),
    task("q-charlie", "Charlie", [objective("c-pin", "m-customs", true)]),
    task("q-delta", "Delta", [objective("d-pin", "m-customs", true)]),
    task("q-woods", "Elsewhere", [objective("w-pin", "m-woods", true)]),
    task("q-new", "Not started", [objective("n-pin", "m-customs", true)]),
];
const MAPS = [
    { id: "m-customs", name: "Customs", normalizedName: "customs" },
    { id: "m-woods", name: "Woods", normalizedName: "woods" },
    { id: "m-factory", name: "Factory", normalizedName: "factory" },
    { id: "m-night", name: "Night Factory", normalizedName: "night-factory" },
];

const hooks = { questsStatus: "succeeded", quests: TASKS, mapsStatus: "succeeded", maps: MAPS };

// A fresh copy on every call, like the real selector when the shown pins change.
rs.mock("../../features/quests/index.js", () => ({
    default: () => ({
        data: hooks.quests.map((quest) => ({ ...quest, objectives: quest.objectives.map((o) => ({ ...o })) })),
        status: hooks.questsStatus,
    }),
}));
rs.mock("../../features/maps/index.js", () => ({
    default: () => ({ data: hooks.maps, status: hooks.mapsStatus }),
}));

beforeEach(() => {
    Object.assign(hooks, { questsStatus: "succeeded", quests: TASKS, mapsStatus: "succeeded", maps: MAPS });
});
afterEach(cleanup);

const ownPinsCalls = () => ({
    ask: rs.fn<() => void>(),
    giveUp: rs.fn<() => void>(),
    goTo: rs.fn<(id: string) => void>(),
    edit: rs.fn<(id: string) => void>(),
    copy: rs.fn<(id: string) => void>(),
    change: rs.fn<OwnPinsControl["change"]>(),
    save: rs.fn<() => void>(),
    cancel: rs.fn<() => void>(),
    remove: rs.fn<() => void>(),
});
const noOwnPins = {
    pins: [],
    draft: null,
    floors: [],
    asking: false,
    copying: null,
    ready: true,
    newRadius: () => 10,
};

// Alpha, Bravo, Charlie, Delta and Elsewhere are accepted, Delta's only pin is ticked, Charlie is tracked.
function setup({
    mapKey = "customs",
    layers = null as HTMLElement | null,
    pins = {} as Partial<OwnPinsControl>,
    panelOpen = true,
} = {}) {
    const actions: UnknownAction[] = [];
    const record: Middleware = () => (next) => (action) => {
        actions.push(action as UnknownAction);
        return next(action);
    };
    const store = configureStore({
        reducer: {
            quests: (state = { data: { tasks: hooks.quests } }) => state,
            tracker: trackerReducer,
            views: viewsReducer,
        },
        middleware: (getDefault) => getDefault({ serializableCheck: false, immutableCheck: false }).concat(record),
    });
    const accepted = ["q-alpha", "q-bravo", "q-charlie", "q-delta", "q-woods"];
    store.dispatch(
        trackerLoaded({
            ...emptyTrackerData,
            marks: Object.fromEntries(accepted.map((id) => [id, { state: "accepted" as const, at: 1 }])),
            ticked: ["d-pin"],
            tracked: ["q-charlie"],
        }),
    );
    store.dispatch(mapViewChanged({ panelOpen }));
    actions.length = 0;
    const onShowPins = rs.fn();
    const ownPins = ownPinsCalls();
    const tree = (more: Partial<OwnPinsControl>) => (
        <Provider store={store}>
            <MapPanel
                mapKey={mapKey}
                layers={layers}
                ownPins={{ ...noOwnPins, ...ownPins, ...pins, ...more }}
                onShowPins={onShowPins}
            />
        </Provider>
    );
    const { rerender } = render(tree({}));
    return { store, actions, onShowPins, ownPins, show: (more: Partial<OwnPinsControl>) => rerender(tree(more)) };
}

const eye = (name: string) => screen.queryByRole("button", { name: `Show pins of ${name}` });
const rowButton = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });
const questNames = () =>
    screen.getAllByRole("button", { name: /^Track / }).map((star) => star.getAttribute("aria-label")?.slice(6));

test("lists the map's quests, tracked first, with their eyes", () => {
    setup();
    expect(screen.getByRole("complementary", { name: "Map panel" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Quests on Customs\s*4$/, expanded: true })).toBeTruthy();
    expect(questNames()).toEqual(["Charlie", "Alpha", "Bravo", "Delta"]);

    expect(eye("Alpha")?.getAttribute("aria-pressed")).toBe("true");
    expect(eye("Charlie")?.getAttribute("aria-pressed")).toBe("true");
    expect(eye("Bravo")).toBeNull();
    expect(within(rowButton("Bravo")).getByText("no pins")).toBeTruthy();
    expect(eye("Delta")).toBeNull();
    expect(within(rowButton("Delta")).getByText("done")).toBeTruthy();
});

test("a variant is titled after its base map, and a map the API doesn't list is just Quests", () => {
    setup({ mapKey: "night-factory" });
    expect(screen.getByRole("button", { name: /Quests on Factory/ })).toBeTruthy();
    expect(screen.getByText("No active quests on this map.")).toBeTruthy();
    cleanup();
    setup({ mapKey: "icebreaker" });
    expect(screen.getByRole("button", { name: /^Quests\s*0$/ })).toBeTruthy();
    expect(screen.getByText("No active quests on this map.")).toBeTruthy();
});

test("the star tracks a quest, and its row stays open when it moves up", () => {
    const { store } = setup();
    fireEvent.click(rowButton("Delta"));
    fireEvent.click(screen.getByRole("button", { name: "Track Delta" }));
    expect(store.getState().tracker.data.tracked).toEqual(["q-charlie", "q-delta"]);
    expect(questNames()).toEqual(["Charlie", "Delta", "Alpha", "Bravo"]);
    expect(rowButton("Delta").getAttribute("aria-expanded")).toBe("true");
});

test("the eye hides and shows one quest", () => {
    const { store } = setup();
    fireEvent.click(eye("Alpha") as HTMLElement);
    expect(store.getState().tracker.data.pinOverrides).toEqual({ "q-alpha": "hidden" });
    expect(eye("Alpha")?.getAttribute("aria-pressed")).toBe("false");
    expect(eye("Charlie")?.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(eye("Alpha") as HTMLElement);
    expect(store.getState().tracker.data.pinOverrides).toEqual({});
    expect(eye("Alpha")?.getAttribute("aria-pressed")).toBe("true");
});

test("Hide all and Show all are one change each", () => {
    const { store, actions } = setup();
    const showAll = screen.getByRole("button", { name: "Show all" }) as HTMLButtonElement;
    const hideAll = screen.getByRole("button", { name: "Hide all" }) as HTMLButtonElement;
    expect([showAll.disabled, hideAll.disabled]).toEqual([true, false]);

    fireEvent.click(hideAll);
    expect(store.getState().tracker.data.pinOverrides).toEqual({ "q-alpha": "hidden", "q-charlie": "hidden" });
    expect([showAll.disabled, hideAll.disabled]).toEqual([false, true]);

    fireEvent.click(showAll);
    expect(store.getState().tracker.data.pinOverrides).toEqual({});
    expect(actions.map((action) => action.type)).toEqual(["tracker/pinOverridesSet", "tracker/pinOverridesSet"]);
});

test("opening a quest shows its objectives, its pins and how many are elsewhere", () => {
    setup();
    expect(rowButton("Alpha").getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(rowButton("Alpha"));
    expect(rowButton("Alpha").getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("checkbox", { name: "Objective a-pin" })).toBeTruthy();
    expect(screen.getByText("Objective a-kill (optional)")).toBeTruthy();
    expect(screen.queryByText("Objective a-woods")).toBeNull();
    expect(screen.getByText("1 more on other maps")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Go to pin: / })).toHaveLength(1);

    fireEvent.click(rowButton("Alpha"));
    expect(screen.queryByRole("checkbox")).toBeNull();
});

test("ticking in the panel ticks the objective", () => {
    const { store } = setup();
    fireEvent.click(rowButton("Alpha"));
    const box = () => screen.getByRole("checkbox", { name: "Objective a-pin" }) as HTMLInputElement;
    expect(box().checked).toBe(false);
    fireEvent.click(box());
    expect(store.getState().tracker.data.ticked).toEqual(["d-pin", "a-pin"]);
    // The row is still open, and the quest's only pin here is done.
    expect(box().checked).toBe(true);
    expect(within(rowButton("Alpha")).getByText("done")).toBeTruthy();
});

test("📍 asks for that objective", () => {
    const { onShowPins } = setup();
    fireEvent.click(rowButton("Alpha"));
    fireEvent.click(screen.getByRole("button", { name: "Go to pin: Objective a-pin" }));
    expect(onShowPins.mock.calls).toEqual([["a-pin"]]);
});

test("a quest shown by hand leaves the list when it is hidden", () => {
    const { store } = setup();
    expect(eye("Not started")).toBeNull();
    act(() => void store.dispatch(pinOverrideSet({ id: "q-new", value: "shown" })));
    fireEvent.click(eye("Not started") as HTMLElement);
    expect(store.getState().tracker.data.pinOverrides).toEqual({});
    expect(eye("Not started")).toBeNull();
});

test("hiding the panel is remembered", () => {
    const { store } = setup();
    fireEvent.click(rowButton("Alpha"));
    fireEvent.click(screen.getByRole("button", { name: "Hide panel" }));
    expect(store.getState().views.data.map.panelOpen).toBe(false);
    expect(screen.queryByRole("button", { name: /Quests on/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Show panel" }));
    expect(store.getState().views.data.map.panelOpen).toBe(true);
    expect(rowButton("Alpha").getAttribute("aria-expanded")).toBe("true");
});

test("a closed section is remembered", () => {
    const { store } = setup();
    fireEvent.click(screen.getByRole("button", { name: /Quests on Customs/ }));
    expect(store.getState().views.data.map.collapsed).toEqual(["quests"]);
    expect(screen.queryByRole("button", { name: "Show all" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Quests on Customs/ }));
    expect(store.getState().views.data.map.collapsed).toEqual([]);
});

// Leaflet's element: its state lives in the DOM and its listeners, so it must be moved, never copied.
function layerControl() {
    const element = document.createElement("div");
    element.innerHTML = '<input type="checkbox" aria-label="Extracts">';
    const clicked = rs.fn();
    element.addEventListener("click", clicked);
    return { element, clicked, box: element.querySelector("input") as HTMLInputElement };
}

test("the layer control survives closing and reopening", () => {
    const { element, clicked, box } = layerControl();
    const { store } = setup({ layers: element });
    const panel = () => screen.getByRole("complementary", { name: "Map panel" });
    expect(panel().contains(element)).toBe(true);
    fireEvent.click(box);

    fireEvent.click(screen.getByRole("button", { name: "Hide panel" }));
    expect(element.isConnected).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Show panel" }));
    expect(panel().contains(element)).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: /Layers$/ }));
    expect(store.getState().views.data.map.collapsed).toEqual(["layers"]);
    expect(element.isConnected).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Layers$/ }));

    const again = screen.getByRole("checkbox", { name: "Extracts" }) as HTMLInputElement;
    expect(again).toBe(box);
    expect(again.checked).toBe(true);
    fireEvent.click(again);
    expect(clicked).toHaveBeenCalledTimes(2);
});

test("the layers stay when the quests fail to load", () => {
    Object.assign(hooks, { questsStatus: "failed", quests: [] });
    const { element } = layerControl();
    setup({ layers: element });
    expect(screen.getByText("Could not load quests.")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Extracts" })).toBeTruthy();
    cleanup();

    hooks.questsStatus = "loading";
    setup({ layers: element });
    expect(screen.getByText("Loading quests…")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Extracts" })).toBeTruthy();
});

const ownPin = (id: string): OwnPin => ({
    ...defaultLook,
    id,
    map: "customs",
    name: `Pin ${id}`,
    floor: null,
    spot: { x: 1, z: 2 },
});
const draft = newDraft("n", "customs", { x: 1, z: 2 }, null);

test("My pins is between the quests and the layers, with its count, and can be closed", () => {
    const { store, ownPins } = setup({ pins: { pins: [ownPin("b"), ownPin("a")] } });
    const headers = screen.getAllByRole("button", { expanded: true }).map((header) => header.textContent);
    expect(headers.map((text) => text?.replace(/^\W*/, ""))).toEqual(["Quests on Customs4", "My pins2", "Layers"]);
    fireEvent.click(screen.getByRole("button", { name: "Pin b" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit Pin a" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy Pin b" }));
    fireEvent.click(screen.getByRole("button", { name: "+ New pin" }));
    expect(ownPins.goTo.mock.calls).toEqual([["b"]]);
    expect(ownPins.edit.mock.calls).toEqual([["a"]]);
    expect(ownPins.copy.mock.calls).toEqual([["b"]]);
    expect(ownPins.ask).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /My pins/ }));
    expect(store.getState().views.data.map.collapsed).toEqual(["pins"]);
    expect(screen.queryByRole("button", { name: "+ New pin" })).toBeNull();
});

test("while a place is asked for the list says so, and before the map is there none can be asked for", () => {
    const { ownPins, show } = setup({ pins: { asking: true } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(ownPins.giveUp).toHaveBeenCalledTimes(1);
    show({ asking: false, ready: false });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "+ New pin" }).disabled).toBe(true);
});

test("a pin being edited has the panel for itself, also a hidden one", () => {
    const { element } = layerControl();
    const { actions, ownPins, show } = setup({ layers: element, pins: { draft }, panelOpen: false });
    const panel = screen.getByRole("complementary", { name: "Map panel" });
    expect(panel.classList.contains("desktop-panel-closed")).toBe(false);
    expect(screen.getByRole("heading", { name: "New pin" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /panel$|Quests|My pins|Layers/ })).toBeNull();
    expect(element.isConnected).toBe(false);

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Cache" } });
    expect(ownPins.change.mock.calls[0][0].pin.name).toBe("Cache");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect([ownPins.save, ownPins.cancel].map((call) => call.mock.calls.length)).toEqual([1, 1]);

    show({ draft: null });
    expect(panel.classList.contains("desktop-panel-closed")).toBe(true);
    expect(screen.getByRole("button", { name: "Show panel" })).toBeTruthy();
    expect(actions).toEqual([]);
});

test("the open quests are still open after an edit", () => {
    const { element, box } = layerControl();
    const { show } = setup({ layers: element });
    fireEvent.click(rowButton("Alpha"));
    show({ draft });
    expect(screen.queryByRole("checkbox", { name: "Objective a-pin" })).toBeNull();
    show({ draft: null });
    expect(screen.getByRole("checkbox", { name: "Objective a-pin" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Extracts" })).toBe(box);
});

test("after an edit the panel is where it was scrolled to", () => {
    const { show } = setup();
    const panel = () => screen.getByRole("complementary", { name: "Map panel" });
    fireEvent.scroll(panel(), { target: { scrollTop: 480 } });
    show({ draft: newDraft("a", "customs", { x: 0, z: 0 }, null) });
    expect(panel().scrollTop).toBe(0); // the form from its beginning
    fireEvent.scroll(panel(), { target: { scrollTop: 90 } });
    show({});
    expect(panel().scrollTop).toBe(480);
});
