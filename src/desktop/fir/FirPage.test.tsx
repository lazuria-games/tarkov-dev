import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { mockAllIsIntersecting } from "react-intersection-observer/test-utils";

import * as actualChips from "../labels/LabelChips" with { rstest: "importActual" };
import * as actualItems from "../../features/items/index.js" with { rstest: "importActual" };
import { trackerReducer } from "../tracker/trackerSlice";
import { firViewChanged, viewsReducer } from "../views/viewsSlice";
import { categoryRuleAdded, firReducer, itemCategoryCreated, itemCategoryToggled, ownedSet } from "./firSlice";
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
const STATIONS = [
    {
        id: "s1",
        name: "Lavatory",
        levels: [
            {
                level: 1,
                itemRequirements: [
                    {
                        id: "lav-1-gpu",
                        item: { id: "gpu" },
                        count: 1,
                        attributes: [{ name: "foundInRaid", value: true }],
                    },
                ],
                stationLevelRequirements: [],
            },
        ],
    },
];
const TASKS = [
    {
        id: "q1",
        name: "Quest one",
        factionName: "Any",
        trader: { id: "t-prapor", name: "Prapor" },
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

function renderPage(onOpenQuest?: (questId: string) => void) {
    const store = makeStore();
    render(
        <Provider store={store}>
            <FirPage onOpenQuest={onOpenQuest} />
        </Provider>,
    );
    return store;
}

const chooseIn = (combobox: string, option: string) => {
    fireEvent.mouseDown(screen.getByRole("combobox", { name: combobox }));
    fireEvent.click(screen.getByRole("option", { name: option }));
};
const countLine = () => document.querySelector(".fir-count-line")?.textContent;
const openRow = (name: string) => fireEvent.click(screen.getByText(name));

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

    chooseIn("Group by", "My categories");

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
    expect(screen.getByText("1 / 2")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Manage categories" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Sell" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete category" }));

    expect(store.getState().fir.data.categories.labels).toEqual([]);
    expect(screen.getByText("1 / 2")).toBeTruthy();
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
    chooseIn("Group by", "My categories");
    fireEvent.click(screen.getByRole("button", { name: "Sell 1 still needed" }));
    expect(store.getState().views.data.fir.collapsed).toContain("custom:c1");

    fireEvent.click(screen.getByRole("button", { name: "Manage categories" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Sell" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete category" }));
    expect(store.getState().views.data.fir.collapsed).not.toContain("custom:c1");
});

test("deleting a hidden category also drops its filter", () => {
    const store = renderPage();
    act(() => {
        store.dispatch(itemCategoryCreated({ id: "c1", name: "Sell" }));
    });
    act(() => {
        store.dispatch(firViewChanged({ hidden: ["custom:c1"] }));
    });
    expect(screen.getByRole("button", { name: "Filter (1)" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Manage categories" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Sell" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete category" }));
    expect(store.getState().views.data.fir.hidden).toEqual([]);
});

test("a filter on a category the data no longer has is not counted", () => {
    const store = renderPage();
    act(() => {
        store.dispatch(firViewChanged({ hidden: ["handbook:gone", "custom:gone"] }));
    });
    expect(screen.getByRole("button", { name: "Filter" })).toBeTruthy();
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

test("groups by category, my categories or origin", () => {
    renderPage();
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Group by" }));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Category", "My categories", "Origin"]);
});

test("No category can be split only when grouped by my categories", () => {
    const store = renderPage();
    expect(screen.queryByRole("combobox", { name: 'Split "No category" by' })).toBeNull();
    chooseIn("Group by", "My categories");
    chooseIn('Split "No category" by', "Origin");
    expect(store.getState().views.data.fir.split).toBe("origin");
    expect(sectionOf("Quest one").getByText("Bread")).toBeTruthy();
});

test("grouped by origin, a quest's section opens the quest", () => {
    const onOpenQuest = rs.fn();
    renderPage(onOpenQuest);
    chooseIn("Group by", "Origin");
    expect(screen.getByRole("button", { name: "Prapor 2 still needed" })).toBeTruthy();
    expect(sectionOf("Quest one").getByText("GPU")).toBeTruthy();
    expect(sectionOf("Level 1").getByText("GPU")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Hideout 1 still needed" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open Quest one" }));
    expect(onOpenQuest).toHaveBeenCalledWith("q1");
});

test("a quest's name in a row opens the quest", () => {
    const onOpenQuest = rs.fn();
    renderPage(onOpenQuest);
    openRow("GPU");
    fireEvent.click(screen.getByRole("button", { name: "Quest one" }));
    expect(onOpenQuest).toHaveBeenCalledWith("q1");
});

test("searching while grouped by origin opens every section", () => {
    const store = renderPage();
    chooseIn("Group by", "Origin");
    fireEvent.click(screen.getByRole("button", { name: "Prapor 2 still needed" }));
    expect(store.getState().views.data.fir.collapsed).toEqual(["origin:trader:t-prapor"]);
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "gpu" } });
    const headers = document.querySelectorAll(".desktop-section-header");
    expect(headers.length).toBe(5);
    for (const header of headers) expect(header.getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByText("Bread")).toBeNull();
});

test("the filter hides items and says how many", () => {
    const store = renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Hide Electronics" }));
    expect(store.getState().views.data.fir.hidden).toEqual(["handbook:cat-elec"]);
    fireEvent.keyDown(screen.getByRole("presentation"), { key: "Escape" });
    expect(screen.queryByText("GPU")).toBeNull();
    expect(countLine()).toBe("1 items still needed · 1 hidden");
    expect(screen.getByRole("button", { name: "Filter (1)" })).toBeTruthy();
});

test("the filter leaves out a handbook category with no name", () => {
    hooks.categories = [...HANDBOOK, { id: "cat-blank", name: "", normalizedName: "", parent: null }];
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(screen.queryByRole("checkbox", { name: "Hide" })).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Hide Electronics" })).toBeTruthy();
});

test("with every item hidden the page says so", () => {
    const store = renderPage();
    act(() => {
        store.dispatch(firViewChanged({ hidden: ["handbook:cat-elec", "handbook:cat-food"] }));
    });
    expect(screen.getByText("Every item is hidden by the filter.")).toBeTruthy();
});

test("ignoring a quest drops its needs and the page says so", () => {
    const store = renderPage();
    openRow("GPU");
    fireEvent.click(screen.getByRole("button", { name: "Ignore Quest one for FIR" }));
    expect(store.getState().fir.data.ignoredQuests).toEqual(["q1"]);
    expect(screen.queryByText("Bread")).toBeNull();
    expect(screen.getByText("GPU")).toBeTruthy();
    expect(countLine()).toBe("1 items still needed · 1 quest ignored");
});

test("a category a rule gives shows apart and is locked in the picker", () => {
    const store = renderPage();
    act(() => {
        store.dispatch(itemCategoryCreated({ id: "c1", name: "End game" }));
        store.dispatch(categoryRuleAdded({ labelId: "c1", rule: { kind: "stationLevel", id: "s1", level: 1 } }));
    });
    const chip = sectionOf("Electronics").getByText("End game");
    expect(chip.className).toContain("desktop-label-chip-rule");
    expect(chip.getAttribute("title")).toBe('From rule "Station level: Lavatory 1"');
    fireEvent.click(screen.getByRole("button", { name: "Edit categories of GPU" }));
    const box = screen.getByRole("checkbox", { name: /End game/ }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(box.disabled).toBe(true);
});

test("with a rule present, ticking a category renders only its own row again", () => {
    const store = renderPage();
    act(() => {
        store.dispatch(itemCategoryCreated({ id: "c1", name: "Sell" }));
        store.dispatch(itemCategoryCreated({ id: "c2", name: "End game" }));
        store.dispatch(categoryRuleAdded({ labelId: "c2", rule: { kind: "station", id: "s1" } }));
    });
    renders.length = 0;
    act(() => {
        store.dispatch(itemCategoryToggled({ targetId: "bread", labelId: "c1" }));
    });
    expect(renders).toEqual(["Bread"]);
});

test("Manage categories edits rules and restores ignored quests", () => {
    const store = renderPage();
    act(() => {
        store.dispatch(itemCategoryCreated({ id: "c1", name: "End game" }));
    });
    openRow("GPU");
    fireEvent.click(screen.getByRole("button", { name: "Ignore Quest one for FIR" }));
    fireEvent.click(screen.getByRole("button", { name: "1 quest ignored" }));

    fireEvent.click(screen.getByRole("button", { name: "Add include to End game" }));
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Kind" }));
    fireEvent.click(screen.getByRole("option", { name: "Station" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Include" }), { target: { value: "Lav" } });
    fireEvent.click(screen.getByRole("option", { name: "Station: Lavatory" }));
    expect(store.getState().fir.data.rules).toEqual({ c1: [{ kind: "station", id: "s1" }] });

    fireEvent.click(screen.getByRole("button", { name: "Restore Quest one" }));
    expect(store.getState().fir.data.ignoredQuests).toEqual([]);
});
