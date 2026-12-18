import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";

import { fetchHideout } from "../../features/hideout/index.js";
import { fetchItems } from "../../features/items/index.js";
import { fetchQuests } from "../../features/quests/index.js";
import { fetchTraders } from "../../features/traders/index.js";
import store from "../store";
import FirPage from "./FirPage";

// The page on the real data hooks and the real store, so a wrong idea of the data's shape can't hide
// behind a mock. The payloads are what src/features/*/do-fetch-*.mjs return, cut to one entry each.
const noRewards = { skillLevelReward: [] };
const QUESTS = {
    achievements: [],
    prestige: [],
    tasks: [
        {
            id: "q1",
            name: "The Extortionist",
            factionName: "Any",
            trader: { id: "t1" },
            map: null,
            minPlayerLevel: 1,
            taskRequirements: [],
            traderRequirements: [],
            failConditions: [],
            objectives: [
                {
                    id: "o1",
                    type: "giveItem",
                    description: "Hand over the GPU",
                    optional: false,
                    maps: [],
                    foundInRaid: true,
                    count: 2,
                    items: [{ id: "gpu" }],
                },
            ],
            startRewards: noRewards,
            finishRewards: noRewards,
            failureOutcome: noRewards,
        },
    ],
};
const ITEMS = {
    items: [
        {
            id: "gpu",
            name: "Graphics card",
            shortName: "GPU",
            iconLink: null,
            width: 2,
            height: 1,
            weight: 0.7,
            properties: {},
            types: ["barter"],
            containsItems: [],
            buyFor: [],
            sellFor: [],
            handbookCategories: [{ id: "c-elec" }, { id: "c-barter" }],
        },
    ],
    handbook: {
        fleaMarket: {},
        armorMaterials: [],
        itemCategories: [],
        handbookCategories: [
            {
                id: "c-barter",
                name: "Barter items",
                normalizedName: "barter-items",
                parent: null,
                children: ["c-elec"],
            },
            { id: "c-elec", name: "Electronics", normalizedName: "electronics", parent: "c-barter", children: [] },
        ],
        playerLevels: [],
        skills: [],
    },
};
const HIDEOUT = [{ id: "s1", name: "Lavatory", normalizedName: "lavatory", levels: [] }];
const TRADERS = [{ id: "t1", name: "Skier", normalizedName: "skier", currencyISO: "RUB" }];

beforeEach(() => {
    // No network: every request stays pending.
    rs.stubGlobal(
        "fetch",
        rs.fn(() => new Promise(() => {})),
    );
    Object.assign(window, { IntersectionObserver: undefined });
});

afterEach(() => {
    cleanup();
    rs.unstubAllGlobals();
});

test("renders with the store as it starts, and then with loaded data", () => {
    render(
        <Provider store={store}>
            <FirPage />
        </Provider>,
    );
    expect(screen.getByText("Loading item and hideout data…")).toBeTruthy();

    act(() => {
        store.dispatch(fetchTraders.fulfilled(TRADERS, "r1", undefined));
        store.dispatch(fetchHideout.fulfilled(HIDEOUT, "r2", undefined));
        store.dispatch(fetchItems.fulfilled(ITEMS, "r3", undefined));
        store.dispatch(fetchQuests.fulfilled(QUESTS, "r4", undefined));
    });
    expect(screen.getByRole("button", { name: "Electronics 1 still needed" })).toBeTruthy();
    expect(screen.getByText("Graphics card")).toBeTruthy();
    expect(screen.getByText("0 / 2")).toBeTruthy();
});
