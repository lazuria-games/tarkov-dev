import { configureStore } from "@reduxjs/toolkit";
import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { mockAllIsIntersecting, mockIsIntersecting } from "react-intersection-observer/test-utils";

import { firReducer } from "../fir/firSlice";
import { notebookReducer, photoAdded, photosAllowed } from "../notebook/notebookSlice";
import type { PhotoPlace } from "../notebook/types";
import * as actualChips from "../labels/LabelChips" with { rstest: "importActual" };
import * as actualStrip from "../photos/PhotoStrip" with { rstest: "importActual" };
import {
    questGroupCreated,
    questGroupToggled,
    questMarked,
    questTracked,
    trackerLoaded,
    trackerReducer,
} from "../tracker/trackerSlice";
import { emptyTrackerData } from "../tracker/types";
import { questViewChanged, viewsReducer } from "../views/viewsSlice";
import type GraphPanel from "./graph/GraphPanel";
import { forgetGraph, graphMemory } from "./graph/graph-memory";
import QuestsPage from "./QuestsPage";

const { openUrl } = rs.hoisted(() => ({ openUrl: rs.fn<(url: string | URL) => Promise<void>>(async () => {}) }));
rs.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));
const invoke = rs.hoisted(() => rs.fn<(command: string) => Promise<void>>());
rs.mock("@tauri-apps/api/core", () => ({
    invoke,
    convertFileSrc: (name: string, protocol: string) => `http://${protocol}.localhost/${name}`,
}));

const objective = (id: string, type = "visit") => ({
    id,
    description: `Objective ${id}`,
    optional: false,
    type,
    maps: [],
});

const TASKS = [
    {
        id: "q-alpha",
        name: "Alpha",
        wikiLink: "https://escapefromtarkov.fandom.com/wiki/Alpha",
        factionName: "Any",
        trader: { id: "t-prapor", name: "Prapor" },
        map: { id: "m-customs" },
        taskRequirements: [],
        failConditions: [],
        objectives: [objective("o-alpha")],
    },
    {
        id: "q-bravo",
        name: "Bravo",
        factionName: "Any",
        trader: { id: "t-skier", name: "Skier" },
        map: null,
        taskRequirements: [],
        failConditions: [],
        objectives: [objective("o-bravo")],
    },
];

const MAPS = [{ id: "m-customs", name: "Customs", normalizedName: "customs" }];

const hooks = { questsStatus: "succeeded", quests: TASKS, mapsStatus: "succeeded", maps: MAPS };
const renders: string[] = [];
const stripRenders: string[] = [];
const panelProps: React.ComponentProps<typeof GraphPanel>[] = [];
let lazyObserver: typeof IntersectionObserver;

// A fresh copy on every call, like the real selector when the shown pins change.
rs.mock("../../features/quests/index.js", () => ({
    default: () => ({
        data: hooks.quests.map((task) => ({ ...task, objectives: task.objectives.map((o) => ({ ...o })) })),
        status: hooks.questsStatus,
    }),
}));
rs.mock("../../features/maps/index.js", () => ({
    default: () => ({ data: hooks.maps, status: hooks.mapsStatus }),
}));
// Counts the renders of each row: the chips are rendered by their row and by nothing else.
rs.mock("../labels/LabelChips", () => ({
    ...actualChips,
    default: (props: { targetName: string }) => {
        renders.push(props.targetName);
        return <actualChips.default {...(props as React.ComponentProps<typeof actualChips.default>)} />;
    },
}));

// And those of each place's photos.
rs.mock("../photos/PhotoStrip", () => ({
    ...actualStrip,
    default: (props: React.ComponentProps<typeof actualStrip.default>) => {
        stripRenders.push(props.placeName);
        return <actualStrip.default {...props} />;
    },
}));

rs.mock("./graph/GraphPanel", () => ({
    default: (props: React.ComponentProps<typeof GraphPanel>) => {
        panelProps.push(props);
        return <div data-testid="graph" />;
    },
}));

beforeEach(() => {
    forgetGraph();
    panelProps.length = 0;
    Object.assign(hooks, { questsStatus: "succeeded", quests: TASKS, mapsStatus: "succeeded", maps: MAPS });
    renders.length = 0;
    // Rows mount at once, as where there is no IntersectionObserver; the lazy test puts the fake one back.
    lazyObserver = window.IntersectionObserver;
    Object.assign(window, { IntersectionObserver: undefined });
});

afterEach(cleanup);

function makeStore() {
    const store = configureStore({
        reducer: {
            quests: (state = { data: { tasks: hooks.quests } }) => state,
            tracker: trackerReducer,
            fir: firReducer,
            views: viewsReducer,
            notebook: notebookReducer,
        },
        middleware: (getDefault) => getDefault({ serializableCheck: false, immutableCheck: false }),
    });
    const now = Date.now();
    store.dispatch(
        trackerLoaded({
            ...emptyTrackerData,
            marks: Object.fromEntries(hooks.quests.map((quest) => [quest.id, { state: "accepted" as const, at: now }])),
        }),
    );
    return store;
}

const renderPage = (store = makeStore()) => {
    const view = render(
        <Provider store={store}>
            <QuestsPage />
        </Provider>,
    );
    return { store, ...view };
};

test("starts grouped by map", () => {
    renderPage();
    expect(screen.getByRole("button", { name: /^.*Customs/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^.*Any map/ })).toBeTruthy();
});

test("changing the grouping is saved", () => {
    const { store } = renderPage();
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Group by" }));
    fireEvent.click(within(screen.getByRole("listbox")).getByText("Trader"));
    expect(store.getState().views.data.quests.groupBy).toBe("trader");
    expect(screen.getByRole("button", { name: /Prapor/, expanded: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Skier/, expanded: true })).toBeTruthy();
});

test("the star tracks a quest", () => {
    const { store } = renderPage();
    const star = screen.getByRole("button", { name: "Track Alpha" });
    expect(star.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(star);
    expect(store.getState().tracker.data.tracked).toEqual(["q-alpha"]);
    expect(screen.getByRole("button", { name: /★ Tracked/ })).toBeTruthy();
    for (const pressed of screen.getAllByRole("button", { name: "Track Alpha" })) {
        expect(pressed.getAttribute("aria-pressed")).toBe("true");
    }
});

test("naming a group in a row does not open it", () => {
    const { store } = renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Edit groups of Alpha" }));
    const field = screen.getByRole("textbox", { name: "New group" });
    fireEvent.change(field, { target: { value: "Raid night" } });
    fireEvent.keyDown(field, { key: " " });
    fireEvent.keyUp(field, { key: " " });
    fireEvent.keyDown(field, { key: "Enter" });
    fireEvent.keyUp(field, { key: "Enter" });
    const { groups } = store.getState().tracker.data;
    expect(groups.labels.map((label) => label.name)).toEqual(["Raid night"]);
    expect(groups.assigned["q-alpha"]).toEqual([groups.labels[0].id]);
    expect(screen.queryByText("Objective o-alpha")).toBeNull();
});

test("keys on the star do not open the row", () => {
    renderPage();
    const star = screen.getByRole("button", { name: "Track Alpha" });
    fireEvent.keyDown(star, { key: " " });
    fireEvent.keyUp(star, { key: " " });
    expect(screen.queryByText("Objective o-alpha")).toBeNull();
});

test("a collapsed section stays collapsed", () => {
    const { store, unmount } = renderPage();
    expect(screen.getByText("Alpha")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Customs/ }));
    expect(screen.queryByText("Alpha")).toBeNull();
    expect(store.getState().views.data.quests.collapsed).toEqual(["map:customs"]);
    unmount();
    renderPage(store);
    expect(screen.queryByText("Alpha")).toBeNull();
    expect(screen.getByText("Bravo")).toBeTruthy();
});

test("no match says so", () => {
    renderPage();
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "zzz" } });
    expect(screen.getByText("No quests match.")).toBeTruthy();
});

test("Wiki opens the quest's page and leaves the row as it was", () => {
    openUrl.mockClear();
    renderPage();
    expect(screen.queryByRole("button", { name: "Wiki page of Bravo" })).toBeNull();
    const wiki = screen.getByRole("button", { name: "Wiki page of Alpha" });
    fireEvent.click(wiki);
    fireEvent.keyDown(wiki, { key: "Enter" });
    fireEvent.keyUp(wiki, { key: "Enter" });
    expect(openUrl).toHaveBeenCalledWith("https://escapefromtarkov.fandom.com/wiki/Alpha");
    expect(screen.queryByText("Objective o-alpha")).toBeNull();
    fireEvent.click(rowHeader("Alpha"));
    fireEvent.click(screen.getByRole("button", { name: "Wiki page of Alpha" }));
    expect(screen.getByText("Objective o-alpha")).toBeTruthy();
});

test("typing a note renders no other row", () => {
    const { store } = renderPage();
    fireEvent.click(rowHeader("Alpha"));
    fireEvent.click(rowHeader("Bravo"));
    fireEvent.click(screen.getAllByRole("button", { name: "Add note" })[0]);
    renders.length = 0;
    const box = screen.getByRole("textbox", { name: "Notes" });
    for (const text of ["a", "ab", "ab "]) {
        fireEvent.change(box, { target: { value: text } });
    }
    expect(store.getState().notebook.data.notes["q-alpha"]).toBe("ab ");
    expect(renders).toEqual([]);
});

let lastPhoto = 0;
const addPhotoTo = (store: ReturnType<typeof makeStore>, place: PhotoPlace) => {
    lastPhoto++;
    const id = `00000000-0000-4000-8000-${String(lastPhoto).padStart(12, "0")}`;
    act(() => void store.dispatch(photoAdded({ id, place, placeName: "", addedAt: lastPhoto })));
};
const thumbnailNames = (within: Element | null | undefined) =>
    [...(within?.querySelectorAll(".desktop-photo-open") ?? [])].map((button) => button.getAttribute("aria-label"));
const objectiveBlock = (id: string) => screen.getByText(`Objective ${id}`).closest(".desktop-objective");
const questPhotos = () => screen.getByRole("heading", { name: "Photos" }).parentElement;

test("a photo of a pin shows under its objective", () => {
    const { store } = renderPage();
    fireEvent.click(rowHeader("Alpha"));
    const position = { x: 1, y: 2, z: 3 };
    addPhotoTo(store, { kind: "objectivePin", objectiveId: "o-alpha", map: "customs", position });
    addPhotoTo(store, { kind: "objective", objectiveId: "o-alpha" });
    addPhotoTo(store, { kind: "objective", objectiveId: "o-bravo" });
    const name = "Alpha: Objective o-alpha";
    expect(thumbnailNames(objectiveBlock("o-alpha"))).toEqual([`Photo 1 of 2: ${name}`, `Photo 2 of 2: ${name}`]);
    expect(thumbnailNames(questPhotos())).toEqual([]);
});

test("the quest's photos show apart from its objectives'", () => {
    const { store } = renderPage();
    fireEvent.click(rowHeader("Alpha"));
    addPhotoTo(store, { kind: "quest", questId: "q-alpha" });
    addPhotoTo(store, { kind: "quest", questId: "q-bravo" });
    expect(thumbnailNames(questPhotos())).toEqual(["Photo 1 of 1: Alpha"]);
    expect(thumbnailNames(objectiveBlock("o-alpha"))).toEqual([]);
});

test("a photo can be added to an objective and to the quest", async () => {
    invoke.mockReset().mockResolvedValue(undefined);
    const bytes = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 \0\0\0\0\0");
    const image = Object.assign(new Blob([bytes]), { arrayBuffer: async () => bytes.buffer }); // jsdom's has none
    rs.stubGlobal(
        "fetch",
        rs.fn(async () => ({ ok: true, headers: new Headers(), blob: async () => image })),
    );
    rs.stubGlobal(
        "createImageBitmap",
        rs.fn(async () => ({ width: 8, height: 6, close: () => {} })),
    );
    try {
        const { store } = renderPage();
        store.dispatch(photosAllowed());
        fireEvent.click(rowHeader("Alpha"));
        for (const block of [objectiveBlock("o-alpha"), questPhotos()]) {
            fireEvent.click(within(block as HTMLElement).getByRole("button", { name: "+ Photo" }));
            const field = within(block as HTMLElement).getByLabelText("Paste an image or its address");
            fireEvent.paste(field, { clipboardData: { files: [], getData: () => "https://example.com/a.webp" } });
            await waitFor(() => expect(thumbnailNames(block)).toHaveLength(1));
        }
        expect(store.getState().notebook.data.photos).toMatchObject([
            { place: { kind: "objective", objectiveId: "o-alpha" }, placeName: "Alpha: Objective o-alpha" },
            { place: { kind: "quest", questId: "q-alpha" }, placeName: "Alpha" },
        ]);
    } finally {
        rs.unstubAllGlobals();
    }
});

test("adding a photo renders no other row", () => {
    const { store } = renderPage();
    fireEvent.click(rowHeader("Alpha"));
    fireEvent.click(rowHeader("Bravo"));
    renders.length = 0;
    stripRenders.length = 0;
    addPhotoTo(store, { kind: "objective", objectiveId: "o-alpha" });
    addPhotoTo(store, { kind: "quest", questId: "q-alpha" });
    expect(renders).toEqual([]);
    expect(stripRenders).toEqual(["Alpha: Objective o-alpha", "Alpha"]);
});

const rowHeader = (name: string) => screen.getByRole("button", { name: new RegExp(`${name} Accepted`) });

test("a click opens a row, and so does Enter on its header", () => {
    renderPage();
    fireEvent.click(rowHeader("Alpha"));
    expect(screen.getByText("Objective o-alpha")).toBeTruthy();
    fireEvent.keyDown(rowHeader("Bravo"), { key: "Enter" });
    expect(screen.getByText("Objective o-bravo")).toBeTruthy();
});

test("the Map filter keeps the quests of that map", () => {
    renderPage();
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Map" }));
    fireEvent.click(within(screen.getByRole("listbox")).getByText("Customs"));
    expect(screen.getByText("Alpha")).toBeTruthy();
    expect(screen.queryByText("Bravo")).toBeNull();
    expect(screen.queryByRole("button", { name: /Any map/ })).toBeNull();
});

test("Tracked only leaves out the untracked quests and the Tracked section", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Track Alpha" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Tracked only" }));
    expect(screen.queryByText("Bravo")).toBeNull();
    expect(screen.getByText("Alpha")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /★ Tracked/ })).toBeNull();
});

test("marking one quest does not render another row again", () => {
    const onShowPins = rs.fn();
    const store = makeStore();
    render(
        <Provider store={store}>
            <QuestsPage onShowPins={onShowPins} />
        </Provider>,
    );
    renders.length = 0;
    act(() => {
        store.dispatch(questMarked({ questId: "q-bravo", state: "turnedIn", at: Date.now() }));
    });
    expect(renders).not.toContain("Alpha");
    expect(renders.length).toBeLessThanOrEqual(1);
});

test("says it is loading, and builds no sections, while quests or maps load", () => {
    Object.assign(hooks, { mapsStatus: "loading", maps: [] });
    renderPage();
    expect(screen.getByText("Loading quests…")).toBeTruthy();
    expect(screen.queryByText("No quests match.")).toBeNull();
    expect(screen.queryByText(/Unknown map/)).toBeNull();
});

test("without maps the page still lists the quests, and the saved filter stays", () => {
    Object.assign(hooks, { mapsStatus: "failed", maps: [] });
    const store = makeStore();
    store.dispatch(questViewChanged({ map: "customs" }));
    renderPage(store);
    expect(screen.getByText("Bravo")).toBeTruthy();
    expect(store.getState().views.data.quests.map).toBe("customs");
});

const addGroups = (store: ReturnType<typeof makeStore>) => {
    store.dispatch(questGroupCreated({ id: "g1", name: "Kappa" }));
    store.dispatch(questGroupCreated({ id: "g2", name: "Raid night" }));
    store.dispatch(questViewChanged({ groupBy: "group" }));
};

test("grouped by my groups, two labels can be ticked without reopening the picker", () => {
    const store = makeStore();
    addGroups(store);
    renderPage(store);
    fireEvent.click(screen.getByRole("button", { name: "Edit groups of Alpha" }));
    expect(screen.getByText("Groups of Alpha")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Kappa" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Raid night" }));
    expect(store.getState().tracker.data.groups.assigned["q-alpha"]).toEqual(["g1", "g2"]);
    expect((screen.getByRole("checkbox", { name: "Kappa" }) as HTMLInputElement).checked).toBe(true);
});

test("the picker stays open when the only row of its section moves away", () => {
    const store = makeStore();
    addGroups(store);
    renderPage(store);
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "Alpha" } });
    fireEvent.click(screen.getByRole("button", { name: "Edit groups of Alpha" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Kappa" }));
    expect(store.getState().tracker.data.groups.assigned["q-alpha"]).toEqual(["g1"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Raid night" }));
    expect(store.getState().tracker.data.groups.assigned["q-alpha"]).toEqual(["g1", "g2"]);
});

for (const status of ["failed", "loading"]) {
    test(`a refresh that is ${status} keeps showing the quests`, () => {
        Object.assign(hooks, { questsStatus: status, mapsStatus: status });
        renderPage();
        expect(screen.getByText("Alpha")).toBeTruthy();
        expect(screen.getByRole("button", { name: /Customs/ })).toBeTruthy();
        expect(screen.queryByText("Could not load quests.")).toBeNull();
        expect(screen.queryByText("Loading quests…")).toBeNull();
    });
}

test("without any quests a failed fetch says so", () => {
    Object.assign(hooks, { questsStatus: "failed", quests: [] });
    renderPage();
    expect(screen.getByText("Could not load quests.")).toBeTruthy();
});

test("trying the maps again after a failure doesn't hide the quests", () => {
    Object.assign(hooks, { mapsStatus: "failed", maps: [] });
    const { store } = renderPage();
    hooks.mapsStatus = "loading";
    act(() => {
        store.dispatch(questViewChanged({ groupBy: "trader" }));
    });
    expect(screen.getByText("Bravo")).toBeTruthy();
    expect(screen.queryByText("Loading quests…")).toBeNull();
});

test("ticking a group renders only its own row again", () => {
    const store = makeStore();
    store.dispatch(questGroupCreated({ id: "g1", name: "Kappa" }));
    renderPage(store);
    renders.length = 0;
    act(() => {
        store.dispatch(questGroupToggled({ targetId: "q-bravo", labelId: "g1" }));
    });
    expect(renders).toEqual(["Bravo"]);
    expect(rowHeader("Bravo").textContent).toContain("Kappa");
});

test("while searching every section shows open, and the saved choice stays", () => {
    const store = makeStore();
    store.dispatch(questViewChanged({ collapsed: ["map:customs"] }));
    renderPage(store);
    expect(screen.queryByText("Alpha")).toBeNull();
    const search = screen.getByRole("textbox", { name: "Search" });
    fireEvent.change(search, { target: { value: "alp" } });
    expect(screen.getByText("Alpha")).toBeTruthy();
    const header = screen.getByRole("button", { name: /Customs/ });
    expect(header.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(header);
    expect(screen.getByText("Alpha")).toBeTruthy();
    expect(store.getState().views.data.quests.collapsed).toEqual(["map:customs"]);
    fireEvent.change(search, { target: { value: " " } });
    expect(screen.queryByText("Alpha")).toBeNull();
});

// jsdom has no layout: here every row is 40 px high, the space held for a row that isn't mounted yet
// included, and a star is at the top of its row.
function fakeLayout() {
    const scroller = document.querySelector(".desktop-quests") as HTMLElement;
    return rs.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        const index = [...document.querySelectorAll(".desktop-quest-star, .desktop-lazy-row")].indexOf(this);
        return { top: index * 40 - scroller.scrollTop } as DOMRect;
    });
}

test("starring and unstarring keep the row where it was on screen", () => {
    const { store } = renderPage();
    const layout = fakeLayout();
    try {
        const scroller = document.querySelector(".desktop-quests") as HTMLElement;
        // Grouped by map, Bravo's row is the last one before and after.
        const star = screen.getByRole("button", { name: "Track Bravo" });
        expect(star.getBoundingClientRect().top).toBe(40);
        fireEvent.click(star);
        expect(store.getState().tracker.data.tracked).toEqual(["q-bravo"]);
        expect(scroller.scrollTop).toBe(40);
        expect(star.getBoundingClientRect().top).toBe(40);
        fireEvent.click(star);
        expect(scroller.scrollTop).toBe(0);
        expect(star.getBoundingClientRect().top).toBe(40);
    } finally {
        layout.mockRestore();
    }
});

// Its real height may differ from the space held for it, and that would move the clicked row later.
test("the row a star adds to Tracked mounts at once", () => {
    Object.assign(window, { IntersectionObserver: lazyObserver });
    renderPage();
    mockAllIsIntersecting(true);
    fireEvent.click(screen.getByRole("button", { name: "Track Bravo" }));
    const section = screen.getByRole("button", { name: /★ Tracked/ }).closest("section") as HTMLElement;
    expect(within(section).getByText("Bravo")).toBeTruthy();
});

test("only a click on a star moves the scroll", () => {
    const { store } = renderPage();
    const layout = fakeLayout();
    try {
        fireEvent.click(screen.getByRole("button", { name: "Track Bravo" }));
        const scroller = document.querySelector(".desktop-quests") as HTMLElement;
        scroller.scrollTop = 0;
        act(() => {
            store.dispatch(questTracked({ questId: "q-alpha", tracked: true }));
        });
        expect(scroller.scrollTop).toBe(0);
    } finally {
        layout.mockRestore();
    }
});

test("the My group filter lists the groups A to Z", () => {
    const store = makeStore();
    store.dispatch(questGroupCreated({ id: "g1", name: "Raid night" }));
    store.dispatch(questGroupCreated({ id: "g2", name: "Kappa" }));
    renderPage(store);
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "My group" }));
    const names = within(screen.getByRole("listbox"))
        .getAllByRole("option")
        .map((option) => option.textContent);
    expect(names).toEqual(["All", "No group", "Kappa", "Raid night"]);
});

test("a row mounts only when it comes near the visible area", () => {
    Object.assign(window, { IntersectionObserver: lazyObserver });
    const { container } = renderPage();
    expect(screen.queryByText("Alpha")).toBeNull();
    expect(screen.getByRole("button", { name: /Customs/ })).toBeTruthy();
    const options = rs.mocked(window.IntersectionObserver).mock.calls[0][1] as IntersectionObserverInit;
    expect(options.root).toBe(container.querySelector(".desktop-quests"));
    mockIsIntersecting(container.querySelectorAll(".desktop-lazy-row")[0], true);
    expect(screen.getByText("Alpha")).toBeTruthy();
    expect(screen.queryByText("Bravo")).toBeNull();
    mockAllIsIntersecting(true);
    expect(screen.getByText("Bravo")).toBeTruthy();
});

test("Manage groups has the page's text colour", () => {
    renderPage();
    expect(screen.getByRole("button", { name: "Manage groups" }).className).toContain("MuiButton-colorInherit");
});

const at = (x: number) => ({ x, y: 0, z: x });
const PIN_MAPS = [
    { id: "m-customs", name: "Customs", normalizedName: "customs" },
    { id: "m-factory", name: "Factory", normalizedName: "factory" },
    { id: "m-night", name: "Night Factory", normalizedName: "night-factory" },
];
const PIN_QUEST = {
    id: "q-pins",
    name: "Pinned",
    factionName: "Any",
    trader: { id: "t-prapor", name: "Prapor" },
    map: { id: "m-customs" },
    taskRequirements: [],
    failConditions: [],
    objectives: [
        {
            ...objective("o-pins"),
            zones: [
                { id: "z1", map: { id: "m-customs" }, position: at(1) },
                { id: "z2", map: { id: "m-night" }, position: at(2) },
                { id: "z3", map: { id: "m-factory" }, position: at(3) },
            ],
        },
        objective("o-none"),
    ],
};

test("an objective leads to each map it has pins on", () => {
    Object.assign(hooks, { quests: [...TASKS, PIN_QUEST], maps: PIN_MAPS });
    const onShowPins = rs.fn();
    render(
        <Provider store={makeStore()}>
            <QuestsPage onShowPins={onShowPins} />
        </Provider>,
    );
    fireEvent.click(rowHeader("Pinned"));
    const factory = screen.getByRole("button", { name: "Show on Factory: Objective o-pins" });
    expect(factory.textContent).toBe("📍 Factory");
    fireEvent.click(factory);
    expect(onShowPins).toHaveBeenCalledWith(["factory", "night-factory"], "o-pins");
    fireEvent.click(screen.getByRole("button", { name: "Show on Customs: Objective o-pins" }));
    expect(onShowPins).toHaveBeenLastCalledWith(["customs"], "o-pins");
});

test("an objective without pins has no button, and neither does a page without the callback", () => {
    Object.assign(hooks, { quests: [...TASKS, PIN_QUEST], maps: PIN_MAPS });
    const { unmount } = render(
        <Provider store={makeStore()}>
            <QuestsPage onShowPins={rs.fn()} />
        </Provider>,
    );
    fireEvent.click(rowHeader("Pinned"));
    expect(screen.queryByRole("button", { name: "Show on Customs: Objective o-none" })).toBeNull();
    unmount();
    renderPage();
    fireEvent.click(rowHeader("Pinned"));
    expect(screen.queryByRole("button", { name: /^Show on/ })).toBeNull();
});

test("the quest from the map comes first, open, whatever the filters", () => {
    Object.assign(hooks, { quests: [...TASKS, PIN_QUEST], maps: PIN_MAPS });
    const store = makeStore();
    render(
        <Provider store={store}>
            <QuestsPage fromMap="q-pins" />
        </Provider>,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "zzz" } });
    const sections = [...document.querySelectorAll(".desktop-section")];
    expect(sections).toHaveLength(1);
    expect(within(sections[0] as HTMLElement).getByRole("button", { name: /From the map/ })).toBeTruthy();
    expect(within(sections[0] as HTMLElement).getByText("Objective o-pins")).toBeTruthy();
    expect(screen.queryByText("No quests match.")).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "" } });
    expect(document.querySelector(".desktop-section")?.textContent).toContain("From the map");
    // Its other place in the list stays.
    expect(screen.getAllByText("Pinned")).toHaveLength(2);
});

test("an unknown quest from the map adds nothing", () => {
    renderPage();
    cleanup();
    render(
        <Provider store={makeStore()}>
            <QuestsPage fromMap="nope" />
        </Provider>,
    );
    expect(screen.queryByRole("button", { name: /From the map/ })).toBeNull();
});

test("a quest from the FIR page is chosen and on top", () => {
    render(
        <Provider store={makeStore()}>
            <QuestsPage fromFir="q-alpha" />
        </Provider>,
    );
    const header = screen.getByRole("button", { name: /From FIR items/ });
    expect(within(header.closest("section") as HTMLElement).getByText("Objective o-alpha")).toBeTruthy();
    expect(chosen()).toEqual({ id: "q-alpha" });
});

test("closing sections never saves the one from the map", () => {
    const store = makeStore();
    render(
        <Provider store={store}>
            <QuestsPage fromMap="q-alpha" />
        </Provider>,
    );
    const header = screen.getByRole("button", { name: /From the map/ });
    expect(header.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(header);
    expect(screen.getByText("Objective o-alpha")).toBeTruthy();
    expect(store.getState().views.data.quests.collapsed).toEqual([]);
});

test("another quest from the map opens its row again", () => {
    Object.assign(hooks, { quests: [...TASKS, PIN_QUEST], maps: PIN_MAPS });
    const store = makeStore();
    const page = (fromMap: string) => (
        <Provider store={store}>
            <QuestsPage fromMap={fromMap} />
        </Provider>
    );
    const { rerender } = render(page("q-pins"));
    const fromSection = () => document.querySelector(".desktop-section") as HTMLElement;
    const rowHeaderIn = (name: RegExp) => within(fromSection()).getByRole("button", { name, expanded: undefined });
    fireEvent.click(rowHeaderIn(/Pinned Accepted/));
    expect(rowHeaderIn(/Pinned Accepted/).getAttribute("aria-expanded")).toBe("false");
    rerender(page("q-alpha"));
    expect(rowHeaderIn(/Alpha Accepted/).getAttribute("aria-expanded")).toBe("true");
});

const THIRD = { ...TASKS[1], id: "q-charlie", name: "Charlie", objectives: [objective("o-charlie")] };
const panel = () => panelProps[panelProps.length - 1];
const chosen = () => panel().choice;
const chooseInGraph = (id: string | null) => act(() => panel().onChoose(id));
const scroller = () => document.querySelector(".desktop-quests") as HTMLElement;
const sectionOf = (title: RegExp) => {
    const header = screen.queryByRole("button", { name: title });
    return header && within(header.closest("section") as HTMLElement);
};
const outlined = () =>
    [...document.querySelectorAll(".desktop-quest-chosen")].map(
        (row) => row.querySelector(".desktop-quest-name")?.textContent,
    );

test("opening a row chooses it in the graph, closing it doesn't", () => {
    renderPage();
    expect(chosen()).toBeNull();
    scroller().scrollTop = 300;
    fireEvent.click(rowHeader("Alpha"));
    expect(chosen()).toEqual({ id: "q-alpha" });
    expect(outlined()).toEqual(["Alpha"]);
    expect(sectionOf(/From the graph/)).toBeNull();
    expect(scroller().scrollTop).toBe(300);
    fireEvent.click(rowHeader("Bravo"));
    const choice = chosen();
    expect(choice).toEqual({ id: "q-bravo" });
    expect(outlined()).toEqual(["Bravo"]);
    fireEvent.click(rowHeader("Alpha"));
    fireEvent.click(rowHeader("Bravo"));
    expect(rowHeader("Bravo").getAttribute("aria-expanded")).toBe("false");
    expect(chosen()).toBe(choice);
    // A new object, so that the graph moves back to the quest.
    fireEvent.click(rowHeader("Bravo"));
    expect(chosen()).toEqual({ id: "q-bravo" });
    expect(chosen()).not.toBe(choice);
});

test("the star, the wiki button and the menus don't choose", () => {
    const { store } = renderPage();
    const row = () => within(rowHeader("Alpha"));
    const pick = (menu: string, option: string) => {
        fireEvent.mouseDown(row().getByRole("combobox", { name: menu }));
        fireEvent.click(within(screen.getByRole("listbox")).getByText(option));
    };
    pick("Pins", "Show");
    expect(store.getState().tracker.data.pinOverrides["q-alpha"]).toBe("shown");
    pick("State", "Accepted");
    fireEvent.click(row().getByRole("button", { name: "Wiki page of Alpha" }));
    fireEvent.click(row().getByRole("button", { name: "Track Alpha" }));
    expect(store.getState().tracker.data.tracked).toEqual(["q-alpha"]);
    fireEvent.click(screen.getAllByRole("button", { name: "Edit groups of Alpha" })[0]);
    expect(screen.getByText("Groups of Alpha")).toBeTruthy();
    expect(chosen()).toBeNull();
    expect(outlined()).toEqual([]);
});

test("a quest clicked in the graph comes first, open and outlined, whatever the filters", () => {
    const { store } = renderPage();
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "zzz" } });
    scroller().scrollTop = 300;
    chooseInGraph("q-alpha");
    expect(chosen()).toEqual({ id: "q-alpha" });
    expect(scroller().scrollTop).toBe(0);
    expect(document.querySelectorAll(".desktop-section")).toHaveLength(1);
    expect(sectionOf(/From the graph/)?.getByText("Objective o-alpha")).toBeTruthy();
    expect(outlined()).toEqual(["Alpha"]);
    expect(screen.queryByText("No quests match.")).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "" } });
    expect(document.querySelector(".desktop-section")?.textContent).toContain("From the graph");
    // Its other place in the list is outlined too.
    expect(outlined()).toEqual(["Alpha", "Alpha"]);
    fireEvent.click(screen.getByRole("button", { name: /From the graph/ }));
    expect(store.getState().views.data.quests.collapsed).toEqual([]);
    // Another row takes the outline; the section stays.
    fireEvent.click(rowHeader("Bravo"));
    expect(outlined()).toEqual(["Bravo"]);
    expect(sectionOf(/From the graph/)?.getByText("Objective o-alpha")).toBeTruthy();
});

test("clicking the same quest in the graph opens its row again", () => {
    renderPage();
    chooseInGraph("q-alpha");
    const choice = chosen();
    const header = () => sectionOf(/From the graph/)?.getByRole("button", { name: /Alpha Accepted/ }) as HTMLElement;
    fireEvent.click(header());
    expect(header().getAttribute("aria-expanded")).toBe("false");
    scroller().scrollTop = 300;
    chooseInGraph("q-alpha");
    expect(header().getAttribute("aria-expanded")).toBe("true");
    expect(scroller().scrollTop).toBe(0);
    expect(chosen()).toEqual({ id: "q-alpha" });
    expect(chosen()).not.toBe(choice);
});

test("a gate leaves the list alone", () => {
    renderPage();
    chooseInGraph("q-alpha");
    scroller().scrollTop = 300;
    chooseInGraph("gate:1");
    expect(chosen()).toEqual({ id: "gate:1" });
    expect(sectionOf(/From the graph/)?.getByText("Objective o-alpha")).toBeTruthy();
    expect(scroller().scrollTop).toBe(300);
    expect(outlined()).toEqual([]);
});

test("an empty spot takes the graph's section away but not the map's", () => {
    render(
        <Provider store={makeStore()}>
            <QuestsPage fromMap="q-alpha" />
        </Provider>,
    );
    chooseInGraph(null);
    expect(chosen()).toBeNull();
    expect(outlined()).toEqual([]);
    expect(sectionOf(/From the map/)?.getByText("Objective o-alpha")).toBeTruthy();
    // There is one such section: the latest click wins.
    chooseInGraph("q-bravo");
    expect(sectionOf(/From the map/)).toBeNull();
    expect(sectionOf(/From the graph/)?.getByText("Objective o-bravo")).toBeTruthy();
    chooseInGraph(null);
    expect(chosen()).toBeNull();
    expect(sectionOf(/From the (graph|map)/)).toBeNull();
});

test("a quest from the map is chosen in the graph too", () => {
    const store = makeStore();
    Object.assign(hooks, { questsStatus: "loading", quests: [] });
    const page = (fromMap?: string) => (
        <Provider store={store}>
            <QuestsPage fromMap={fromMap} />
        </Provider>
    );
    const { rerender } = render(page("q-alpha"));
    Object.assign(hooks, { questsStatus: "succeeded", quests: TASKS });
    rerender(page("q-alpha"));
    expect(chosen()).toEqual({ id: "q-alpha" });
    expect(outlined()).toEqual(["Alpha", "Alpha"]);
    rerender(page("q-bravo"));
    expect(chosen()).toEqual({ id: "q-bravo" });
    expect(sectionOf(/From the map/)?.getByText("Objective o-bravo")).toBeTruthy();
    // A click on the Quests tab while it shows: the link from the map is gone.
    rerender(page());
    expect(chosen()).toEqual({ id: "q-bravo" });
    expect(sectionOf(/From the map/)).toBeNull();
});

test("choosing renders only the rows whose outline changes", () => {
    hooks.quests = [...TASKS, THIRD];
    renderPage();
    renders.length = 0;
    chooseInGraph("q-alpha");
    expect(renders).toEqual(["Alpha", "Alpha"]);
    renders.length = 0;
    fireEvent.click(rowHeader("Bravo"));
    expect([...renders].sort()).toEqual(["Alpha", "Alpha", "Bravo"]);
});

test("the choice survives a visit to another tab", () => {
    const { store, unmount } = renderPage();
    chooseInGraph("q-alpha");
    const choice = chosen();
    unmount();
    expect(graphMemory.choice).toBe(choice);
    panelProps.length = 0;
    renderPage(store);
    // The very same object: the graph's camera belongs to it.
    expect(panelProps[0].choice).toBe(choice);
    expect(outlined()).toEqual(["Alpha"]);
    expect(sectionOf(/From the graph/)).toBeNull();
    chooseInGraph(null);
    expect(graphMemory.choice).toBeNull();
});

test("without quests there is no graph", () => {
    Object.assign(hooks, { questsStatus: "loading", quests: [] });
    const { store, unmount } = renderPage();
    expect(screen.getByText("Loading quests…")).toBeTruthy();
    expect(screen.queryByTestId("graph")).toBeNull();
    unmount();
    hooks.questsStatus = "failed";
    renderPage(store);
    expect(screen.getByText("Could not load quests.")).toBeTruthy();
    expect(screen.queryByTestId("graph")).toBeNull();
    cleanup();
    Object.assign(hooks, { questsStatus: "succeeded", quests: TASKS });
    renderPage();
    // Above the scrolling list, not inside it.
    expect(screen.getByTestId("graph").nextElementSibling).toBe(scroller());
});

// A list 160 px high, with the section on top of it 100 px below the list's start.
function lowList(sectionHeight: number) {
    return rs.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        if (this === scroller()) return { top: 500, bottom: 660 } as DOMRect;
        const top = 600 - scroller().scrollTop;
        return { top, bottom: top + sectionHeight } as DOMRect;
    });
}

for (const [size, height, scrolled] of [
    ["fits below the filters is not scrolled to", 50, 0],
    // 22 px of it, with the 2 px of the outline, would be out of sight.
    ["doesn't fit below the filters is scrolled to just far enough", 80, 22],
    ["is higher than the list starts at its header", 400, 100],
] as const) {
    test(`a section from the graph that ${size}`, () => {
        renderPage();
        const layout = lowList(height);
        try {
            scroller().scrollTop = 700;
            chooseInGraph("q-alpha");
            expect(scroller().scrollTop).toBe(scrolled);
            // Again, from where the last click left it.
            chooseInGraph("q-bravo");
            expect(scroller().scrollTop).toBe(scrolled);
        } finally {
            layout.mockRestore();
        }
    });
}

test("a section from the map is scrolled to once the quests are there, a row of the list never", () => {
    const store = makeStore();
    Object.assign(hooks, { questsStatus: "loading", quests: [] });
    const page = () => (
        <Provider store={store}>
            <QuestsPage fromMap="q-alpha" />
        </Provider>
    );
    const { rerender } = render(page());
    const layout = lowList(400);
    try {
        Object.assign(hooks, { questsStatus: "succeeded", quests: TASKS });
        rerender(page());
        expect(scroller().scrollTop).toBe(100);
        scroller().scrollTop = 300;
        fireEvent.click(rowHeader("Bravo"));
        expect(chosen()).toEqual({ id: "q-bravo" });
        chooseInGraph("gate:1");
        chooseInGraph(null);
        act(() => void store.dispatch(questMarked({ questId: "q-alpha", state: "turnedIn", at: Date.now() })));
        expect(scroller().scrollTop).toBe(300);
    } finally {
        layout.mockRestore();
    }
});
