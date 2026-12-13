import { configureStore } from "@reduxjs/toolkit";
import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { mockAllIsIntersecting, mockIsIntersecting } from "react-intersection-observer/test-utils";

import { firReducer } from "../fir/firSlice";
import { notebookReducer } from "../notebook/notebookSlice";
import * as actualChips from "../labels/LabelChips" with { rstest: "importActual" };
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
import QuestsPage from "./QuestsPage";

const { openUrl } = rs.hoisted(() => ({ openUrl: rs.fn<(url: string | URL) => Promise<void>>(async () => {}) }));
rs.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));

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

beforeEach(() => {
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
