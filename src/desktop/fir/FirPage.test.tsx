import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { mockAllIsIntersecting } from "react-intersection-observer/test-utils";

import * as actualChips from "../labels/LabelChips" with { rstest: "importActual" };
import * as actualItems from "../../features/items/index.js" with { rstest: "importActual" };
import { trackerReducer } from "../tracker/trackerSlice";
import { firViewChanged, viewsReducer } from "../views/viewsSlice";
import { firReducer, itemCategoryCreated, itemCategoryToggled, ownedSet } from "./firSlice";
import FirPage from "./FirPage";

const hooks = { status: "succeeded", loaded: true, categories: [] as unknown[] };
const renders: string[] = [];
let lazyObserver: typeof IntersectionObserver;

rs.mock("../../features/quests/index.js", () => ({
    default: () => ({ data: hooks.loaded ? TASKS : [], status: hooks.status }),
}));
rs.mock("../../features/hideout/index.js", () => ({
    default: () => ({ data: hooks.loaded ? STATIONS : [], status: hooks.status }),
}));
rs.mock("../../features/items/index.js", () => ({
    ...actualItems,
    default: () => ({ data: hooks.loaded ? ITEMS : [], status: hooks.status }),
    // The whole handbook, as in the items slice: the flea market categories are one part of it.
    useHandbookData: () => ({
        data: {
            fleaMarket: {},
            armorMaterials: [],
            itemCategories: [],
            handbookCategories: hooks.categories,
            playerLevels: [],
            skills: [],
        },
        status: hooks.status,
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
const STATIONS = [{ id: "s1", name: "Lavatory", levels: [] }];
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
    Object.assign(hooks, { status: "succeeded", loaded: true, categories: HANDBOOK });
    renders.length = 0;
    // Rows mount at once, as where there is no IntersectionObserver; the lazy test puts the fake one back.
    lazyObserver = window.IntersectionObserver;
    Object.assign(window, { IntersectionObserver: undefined });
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
    hooks.categories = [];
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

for (const status of ["failed", "loading"]) {
    test(`a refresh that is ${status} keeps showing the items`, () => {
        hooks.status = status;
        renderPage();
        expect(sectionOf("Electronics").getByText("GPU")).toBeTruthy();
        expect(screen.queryByText("Could not load item or hideout data.")).toBeNull();
        expect(screen.queryByText("Loading item and hideout data…")).toBeNull();
    });
}

test("without data it says whether it is loading or failed", () => {
    Object.assign(hooks, { loaded: false, status: "loading" });
    renderPage();
    expect(screen.getByText("Loading item and hideout data…")).toBeTruthy();
    cleanup();
    hooks.status = "failed";
    renderPage();
    expect(screen.getByText("Could not load item or hideout data.")).toBeTruthy();
});

test("ticking a category renders only its own row again", () => {
    const store = renderPage();
    act(() => {
        store.dispatch(itemCategoryCreated({ id: "c1", name: "Sell" }));
    });
    renders.length = 0;
    act(() => {
        store.dispatch(itemCategoryToggled({ targetId: "gpu", labelId: "c1" }));
    });
    expect(renders).toEqual(["GPU"]);
    expect(sectionOf("Electronics").getByText("Sell")).toBeTruthy();
});

test("while searching every section shows open, and the saved choice stays", () => {
    const store = renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Electronics 1 still needed" }));
    expect(screen.queryByText("GPU")).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "gpu" } });
    expect(screen.getByText("GPU")).toBeTruthy();
    const header = screen.getByRole("button", { name: "Electronics 1 still needed" });
    expect(header.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(header);
    expect(screen.getByText("GPU")).toBeTruthy();
    expect(store.getState().views.data.fir.collapsed).toEqual(["category:cat-elec"]);
});

test("a row mounts only when it comes near the visible area", () => {
    Object.assign(window, { IntersectionObserver: lazyObserver });
    renderPage();
    expect(screen.queryByText("GPU")).toBeNull();
    expect(screen.getByRole("button", { name: "Electronics 1 still needed" })).toBeTruthy();
    const options = rs.mocked(window.IntersectionObserver).mock.calls[0][1] as IntersectionObserverInit;
    expect(options.root).toBe(document.querySelector(".desktop-fir"));
    mockAllIsIntersecting(true);
    expect(screen.getByText("GPU")).toBeTruthy();
});

test("Manage categories has the page's text colour", () => {
    renderPage();
    expect(screen.getByRole("button", { name: "Manage categories" }).className).toContain("MuiButton-colorInherit");
});
