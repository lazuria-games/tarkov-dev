import { configureStore } from "@reduxjs/toolkit";
import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";

import { firReducer } from "../fir/firSlice";
import * as actualChips from "../labels/LabelChips" with { rstest: "importActual" };
import { questGroupCreated, questMarked, trackerLoaded, trackerReducer } from "../tracker/trackerSlice";
import { emptyTrackerData } from "../tracker/types";
import { questViewChanged, viewsReducer } from "../views/viewsSlice";
import QuestsPage from "./QuestsPage";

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

const hooks = { questsStatus: "succeeded", mapsStatus: "succeeded" };
const renders: string[] = [];

// A fresh copy on every call, like the real selector when the shown pins change.
rs.mock("../../features/quests/index.js", () => ({
    default: () => ({
        data: TASKS.map((task) => ({ ...task, objectives: task.objectives.map((o) => ({ ...o })) })),
        status: hooks.questsStatus,
    }),
}));
rs.mock("../../features/maps/index.js", () => ({
    default: () => ({
        data: hooks.mapsStatus === "succeeded" ? [{ id: "m-customs", name: "Customs", normalizedName: "customs" }] : [],
        status: hooks.mapsStatus,
    }),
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
    hooks.questsStatus = "succeeded";
    hooks.mapsStatus = "succeeded";
    renders.length = 0;
});

afterEach(cleanup);

function makeStore() {
    const store = configureStore({
        reducer: {
            quests: (state = { data: { tasks: TASKS } }) => state,
            tracker: trackerReducer,
            fir: firReducer,
            views: viewsReducer,
        },
        middleware: (getDefault) => getDefault({ serializableCheck: false, immutableCheck: false }),
    });
    const now = Date.now();
    store.dispatch(
        trackerLoaded({
            ...emptyTrackerData,
            marks: { "q-alpha": { state: "accepted", at: now }, "q-bravo": { state: "accepted", at: now } },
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
    const { store } = renderPage();
    renders.length = 0;
    act(() => {
        store.dispatch(questMarked({ questId: "q-bravo", state: "turnedIn", at: Date.now() }));
    });
    expect(renders).not.toContain("Alpha");
    expect(renders.length).toBeLessThanOrEqual(1);
});

test("says it is loading, and builds no sections, while quests or maps load", () => {
    hooks.mapsStatus = "loading";
    renderPage();
    expect(screen.getByText("Loading quests…")).toBeTruthy();
    expect(screen.queryByText("No quests match.")).toBeNull();
    expect(screen.queryByText(/Unknown map/)).toBeNull();
});

test("without maps the page still lists the quests, and the saved filter stays", () => {
    hooks.mapsStatus = "failed";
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
