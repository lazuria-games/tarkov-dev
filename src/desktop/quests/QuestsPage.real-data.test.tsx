import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";

import { fetchMaps } from "../../features/maps/index.js";
import { fetchQuests } from "../../features/quests/index.js";
import { fetchTraders } from "../../features/traders/index.js";
import store from "../store";
import { questMarked } from "../tracker/trackerSlice";
import QuestsPage from "./QuestsPage";

// The page on the real data hooks and the real store, so a wrong idea of the data's shape can't hide
// behind a mock. The payloads are what src/features/*/do-fetch-*.mjs return, cut to one entry each.
const noRewards = { skillLevelReward: [] };
const QUESTS = {
    achievements: [],
    prestige: [],
    tasks: [
        {
            id: "q1",
            name: "Delivery From the Past",
            factionName: "Any",
            trader: { id: "t1" },
            map: { id: "m1" },
            minPlayerLevel: 1,
            taskRequirements: [],
            traderRequirements: [],
            failConditions: [],
            objectives: [
                {
                    id: "o1",
                    type: "visit",
                    description: "Find it",
                    optional: false,
                    maps: [{ id: "m1" }],
                    zones: [{ id: "z1", map: { id: "m1" }, position: { x: 1, y: 2, z: 3 } }],
                },
            ],
            startRewards: noRewards,
            finishRewards: noRewards,
            failureOutcome: noRewards,
        },
    ],
};
const MAPS = { maps: [{ id: "m1", name: "Customs", normalizedName: "customs", bosses: [] }], mobs: [] };
const TRADERS = [{ id: "t1", name: "Prapor", normalizedName: "prapor", currencyISO: "RUB" }];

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
            <QuestsPage />
        </Provider>,
    );
    expect(screen.getByText("Loading quests…")).toBeTruthy();

    act(() => {
        store.dispatch(fetchTraders.fulfilled(TRADERS, "r1", undefined));
        store.dispatch(fetchMaps.fulfilled(MAPS, "r2", undefined));
        store.dispatch(fetchQuests.fulfilled(QUESTS, "r3", undefined));
        store.dispatch(questMarked({ questId: "q1", state: "accepted", at: 1 }));
    });
    expect(screen.getByRole("button", { name: /Customs 1$/ })).toBeTruthy();
    expect(screen.getByText("Delivery From the Past")).toBeTruthy();
    expect(screen.getByText("Prapor")).toBeTruthy();
});

test("an objective's pin button works on the real hooks", () => {
    const onShowPins = rs.fn();
    render(
        <Provider store={store}>
            <QuestsPage onShowPins={onShowPins} />
        </Provider>,
    );
    act(() => {
        store.dispatch(fetchTraders.fulfilled(TRADERS, "r1", undefined));
        store.dispatch(fetchMaps.fulfilled(MAPS, "r2", undefined));
        store.dispatch(fetchQuests.fulfilled(QUESTS, "r3", undefined));
    });
    fireEvent.click(screen.getByText("Delivery From the Past"));
    fireEvent.click(screen.getByRole("button", { name: "Show on Customs: Find it" }));
    expect(onShowPins).toHaveBeenCalledWith(["customs"], "o1");
});
