import { configureStore } from "@reduxjs/toolkit";
import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";

import { firReducer } from "../fir/firSlice";
import { trackerReducer, trackerLoaded } from "../tracker/trackerSlice";
import { emptyTrackerData } from "../tracker/types";
import { viewsReducer } from "../views/viewsSlice";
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

rs.mock("../../features/quests/index.js", () => ({ default: () => ({ data: TASKS }) }));
rs.mock("../../features/maps/index.js", () => ({
    default: () => ({ data: [{ id: "m-customs", name: "Customs", normalizedName: "customs" }] }),
}));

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
