import { expect, test } from "@rstest/core";

import { sanitizeViews } from "./sanitize";
import {
    firViewChanged,
    graphViewChanged,
    mapViewChanged,
    questViewChanged,
    viewsLoaded,
    viewsReducer,
} from "./viewsSlice";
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
    expect(fir.data.fir).toEqual({ ...defaultViews.fir, collapsed: ["cat:keys"] });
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
        graph: defaultViews.graph,
        fir: { ...defaultViews.fir, groupBy: "custom", collapsed: ["a"] },
        map: defaultViews.map,
    });
    expect(sanitizeViews({ quests: { map: "" } }).quests.map).toBe("all");
    expect(sanitizeViews(undefined)).toEqual(defaultViews);
});

test("an unknown quest state or fir grouping falls back to the default", () => {
    const views = sanitizeViews({ quests: { state: "gone" }, fir: { groupBy: "gone", collapsed: ["a"] } });
    expect(views.quests.state).toBe(defaultViews.quests.state);
    expect(views.fir).toEqual({ ...defaultViews.fir, collapsed: ["a"] });
});

test("names from Object.prototype are not valid groupings", () => {
    expect(sanitizeViews({ quests: { groupBy: "constructor", state: "toString" } }).quests).toEqual(
        defaultViews.quests,
    );
});

test("the graph's view is saved beside the others", () => {
    const next = viewsReducer(start, graphViewChanged({ height: 300 }));
    expect(next.data.graph).toEqual({ open: true, height: 300 });
    expect(next.data.quests).toBe(start.data.quests);
});

test("a missing or malformed graph view gives the default", () => {
    for (const graph of [undefined, 3, { open: "no", height: "x" }, { height: Number.NaN }, { height: -5 }]) {
        expect(sanitizeViews({ graph }).graph).toEqual({ open: true, height: 400 });
    }
    expect(sanitizeViews({ graph: { open: false, height: 250.4 } }).graph).toEqual({ open: false, height: 250 });
});

test("a saved FIR grouping of none reads as category", () => {
    expect(sanitizeViews({ fir: { groupBy: "none" } }).fir.groupBy).toBe("category");
    expect(sanitizeViews({ fir: { groupBy: "origin" } }).fir.groupBy).toBe("origin");
});

test("the FIR split and filter fall back on their own", () => {
    expect(sanitizeViews({ fir: {} }).fir).toEqual({
        groupBy: "category",
        split: "category",
        hidden: [],
        collapsed: [],
    });
    expect(sanitizeViews({ fir: { split: "origin", hidden: ["custom:a", 3, "custom:a"] } }).fir).toEqual({
        groupBy: "category",
        split: "origin",
        hidden: ["custom:a"],
        collapsed: [],
    });
    expect(sanitizeViews({ fir: { split: "x", hidden: "x" } }).fir.split).toBe("category");
});
