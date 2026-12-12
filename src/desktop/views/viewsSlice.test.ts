import { expect, test } from "@rstest/core";

import { sanitizeViews } from "./sanitize";
import { firViewChanged, mapViewChanged, questViewChanged, viewsLoaded, viewsReducer } from "./viewsSlice";
import { defaultViews } from "./types";

const start = viewsReducer(undefined, viewsLoaded(defaultViews));

test("starts unloaded, and loading marks it", () => {
    expect(viewsReducer(undefined, { type: "init" }).loaded).toBe(false);
    expect(start.loaded).toBe(true);
});

test("changes only the given fields", () => {
    const next = viewsReducer(start, questViewChanged({ groupBy: "trader" }));
    expect(next.data.quests).toEqual({ ...defaultViews.quests, groupBy: "trader" });
    expect(next.data.fir).toEqual(defaultViews.fir);
    const fir = viewsReducer(next, firViewChanged({ collapsed: ["cat:keys"] }));
    expect(fir.data.fir).toEqual({ groupBy: "category", collapsed: ["cat:keys"] });
    expect(fir.data.quests.groupBy).toBe("trader");
});

test("changing the map view leaves the other views alone", () => {
    const quests = viewsReducer(start, questViewChanged({ groupBy: "trader" }));
    const next = viewsReducer(quests, mapViewChanged({ panelOpen: false }));
    expect(next.data.map).toEqual({ panelOpen: false, collapsed: [] });
    expect(next.data.quests).toEqual(quests.data.quests);
    expect(next.data.fir).toEqual(quests.data.fir);
});

test("a missing or malformed map view gives the default", () => {
    expect(sanitizeViews({}).map).toEqual({ panelOpen: true, collapsed: [] });
    expect(sanitizeViews({ map: 3 }).map).toEqual({ panelOpen: true, collapsed: [] });
    expect(sanitizeViews({ map: { panelOpen: "no", collapsed: "x" } }).map).toEqual({ panelOpen: true, collapsed: [] });
    expect(sanitizeViews({ map: { panelOpen: false, collapsed: ["layers", 1] } }).map).toEqual({
        panelOpen: false,
        collapsed: ["layers"],
    });
});

test("falls back field by field", () => {
    const raw = {
        quests: { groupBy: "x", state: "failed", map: 3, trackedOnly: "yes", collapsed: ["map:customs", 1] },
        fir: null,
    };
    expect(sanitizeViews(raw)).toEqual({
        ...defaultViews,
        quests: { ...defaultViews.quests, state: "failed", collapsed: ["map:customs"] },
    });
});

test("keeps valid fields and any non-empty filter string", () => {
    const raw = {
        quests: { groupBy: "none", map: "any", trader: "abc", group: "g1", trackedOnly: true, firOnly: true },
        fir: { groupBy: "custom", collapsed: ["a"] },
    };
    expect(sanitizeViews(raw)).toEqual({
        quests: {
            ...defaultViews.quests,
            groupBy: "none",
            map: "any",
            trader: "abc",
            group: "g1",
            trackedOnly: true,
            firOnly: true,
        },
        fir: { groupBy: "custom", collapsed: ["a"] },
        map: defaultViews.map,
    });
    expect(sanitizeViews({ quests: { map: "" } }).quests.map).toBe("all");
    expect(sanitizeViews(undefined)).toEqual(defaultViews);
});

test("an unknown quest state or fir grouping falls back to the default", () => {
    const views = sanitizeViews({ quests: { state: "gone" }, fir: { groupBy: "gone", collapsed: ["a"] } });
    expect(views.quests.state).toBe(defaultViews.quests.state);
    expect(views.fir).toEqual({ groupBy: defaultViews.fir.groupBy, collapsed: ["a"] });
});

test("names from Object.prototype are not valid groupings", () => {
    expect(sanitizeViews({ quests: { groupBy: "constructor", state: "toString" } }).quests).toEqual(
        defaultViews.quests,
    );
});
