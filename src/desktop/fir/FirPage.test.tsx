import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import * as actualItems from "../../features/items/index.js" with { rstest: "importActual" };
import { trackerReducer } from "../tracker/trackerSlice";
import { firViewChanged, viewsReducer } from "../views/viewsSlice";
import { firReducer, itemCategoryCreated, itemCategoryToggled, ownedSet } from "./firSlice";
import FirPage from "./FirPage";

const handbook = { current: [] as unknown[], status: "succeeded" };

rs.mock("../../features/quests/index.js", () => ({
    default: () => ({ data: TASKS, status: "succeeded" }),
}));
rs.mock("../../features/hideout/index.js", () => ({
    default: () => ({ data: [], status: "succeeded" }),
}));
rs.mock("../../features/items/index.js", () => ({
    ...actualItems,
    default: () => ({ data: ITEMS, status: "succeeded" }),
    useHandbookData: () => ({ data: handbook.current, status: handbook.status }),
}));

const ITEMS = [
    { id: "gpu", name: "GPU", shortName: "GPU", handbookCategories: [{ id: "cat-elec" }] },
    { id: "bread", name: "Bread", shortName: "Bread", handbookCategories: [{ id: "cat-food" }] },
];
const HANDBOOK = [
    { id: "cat-elec", name: "Electronics", normalizedName: "electronics" },
    { id: "cat-food", name: "Food", normalizedName: "food" },
];
const give = (id: string, itemId: string) => ({
    id,
    type: "giveItem",
    foundInRaid: true,
    count: 1,
    items: [{ id: itemId }],
    optional: false,
});
const TASKS = [
    {
        id: "q1",
        name: "Quest one",
        factionName: "Any",
        trader: { name: "Prapor" },
        taskRequirements: [],
        failConditions: [],
        objectives: [give("o-gpu", "gpu"), give("o-bread", "bread")],
    },
];

function makeStore() {
    return configureStore({
        reducer: {
            tracker: trackerReducer,
            fir: firReducer,
            views: viewsReducer,
            quests: (state = { data: { tasks: TASKS } }) => state,
        },
        middleware: (getDefault) => getDefault({ immutableCheck: false, serializableCheck: false }),
    });
}

function renderPage() {
    const store = makeStore();
    render(
        <Provider store={store}>
            <FirPage />
        </Provider>,
    );
    return store;
}

const sectionOf = (title: string) => {
    const header = screen.getByRole("button", { name: new RegExp(`^${title} \\d+ still needed$`) });
    return within(header.closest("section") as HTMLElement);
};

beforeEach(() => {
    handbook.current = HANDBOOK;
    handbook.status = "succeeded";
});
afterEach(cleanup);

test("starts grouped by category", () => {
    renderPage();
    expect(screen.getByRole("button", { name: "Electronics 1 still needed" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Food 1 still needed" })).toBeTruthy();
    expect(sectionOf("Electronics").getByText("GPU")).toBeTruthy();
});

test("groups by the player's categories", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Edit categories of GPU" }));
    const field = screen.getByRole("textbox", { name: "New category" });
    fireEvent.change(field, { target: { value: "Sell" } });
    fireEvent.keyDown(field, { key: "Enter" });
    fireEvent.keyDown(screen.getByRole("presentation"), { key: "Escape" });

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Group by" }));
    fireEvent.click(screen.getByRole("option", { name: "My categories" }));

    expect(sectionOf("Sell").getByText("GPU")).toBeTruthy();
    expect(sectionOf("No category").getByText("Bread")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Electronics/ })).toBeNull();
});

test("deleting a category keeps the owned count", () => {
    const store = renderPage();
    act(() => {
        store.dispatch(itemCategoryCreated({ id: "c1", name: "Sell" }));
    });
    act(() => {
        store.dispatch(itemCategoryToggled({ targetId: "gpu", labelId: "c1" }));
    });
    act(() => {
        store.dispatch(ownedSet({ sourceId: "o-gpu", count: 1 }));
    });
    expect(screen.getByText("1 / 1")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Manage categories" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Sell" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete category" }));

    expect(store.getState().fir.data.categories.labels).toEqual([]);
    expect(screen.getByText("1 / 1")).toBeTruthy();
});

test("closing a section is saved, and deleting its category forgets that", () => {
    const store = renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Electronics 1 still needed" }));
    expect(store.getState().views.data.fir.collapsed).toEqual(["category:cat-elec"]);
    expect(screen.queryByText("GPU")).toBeNull();

    act(() => {
        store.dispatch(itemCategoryCreated({ id: "c1", name: "Sell" }));
    });
    act(() => {
        store.dispatch(itemCategoryToggled({ targetId: "bread", labelId: "c1" }));
    });
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Group by" }));
    fireEvent.click(screen.getByRole("option", { name: "My categories" }));
    fireEvent.click(screen.getByRole("button", { name: "Sell 1 still needed" }));
    expect(store.getState().views.data.fir.collapsed).toContain("custom:c1");

    fireEvent.click(screen.getByRole("button", { name: "Manage categories" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Sell" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete category" }));
    expect(store.getState().views.data.fir.collapsed).not.toContain("custom:c1");
});

test("without handbook data the rows go under Other", () => {
    handbook.current = [];
    handbook.status = "failed";
    renderPage();
    expect(screen.getByRole("button", { name: "Other 2 still needed" })).toBeTruthy();
    expect(screen.getByText("2 items still needed")).toBeTruthy();
});

function renderGroupedByCategories() {
    const store = renderPage();
    act(() => {
        store.dispatch(itemCategoryCreated({ id: "c1", name: "Sell" }));
        store.dispatch(itemCategoryCreated({ id: "c2", name: "Keep" }));
        store.dispatch(firViewChanged({ groupBy: "custom" }));
    });
    return store;
}

test("grouped by my categories, two labels can be ticked without reopening the picker", () => {
    const store = renderGroupedByCategories();
    fireEvent.click(screen.getByRole("button", { name: "Edit categories of GPU" }));
    expect(screen.getByText("Categories of GPU")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Sell" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Keep" }));
    expect(store.getState().fir.data.categories.assigned.gpu).toEqual(["c1", "c2"]);
    expect((screen.getByRole("checkbox", { name: "Sell" }) as HTMLInputElement).checked).toBe(true);
});

test("the picker stays open when the only row of its section moves away", () => {
    const store = renderGroupedByCategories();
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "GPU" } });
    fireEvent.click(screen.getByRole("button", { name: "Edit categories of GPU" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Sell" }));
    expect(store.getState().fir.data.categories.assigned.gpu).toEqual(["c1"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Keep" }));
    expect(store.getState().fir.data.categories.assigned.gpu).toEqual(["c1", "c2"]);
});
