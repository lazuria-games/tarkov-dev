import { expect, test } from "@rstest/core";

import { progressImported } from "../tracker/trackerSlice";
import { builtSet, firLoaded, firReducer, hideoutImported, ownedSet } from "./firSlice";
import { emptyFirData } from "./types";

const start = firReducer(undefined, firLoaded({ ...emptyFirData, owned: { a: 1, b: 2 } }));

test("sets and clears an owned count", () => {
    const set = firReducer(start, ownedSet({ sourceId: "a", count: 4 }));
    expect(set.data.owned).toEqual({ a: 4, b: 2 });
    expect(firReducer(set, ownedSet({ sourceId: "a", count: 0 })).data.owned).toEqual({ b: 2 });
});

test("replaces built levels", () => {
    const first = firReducer(start, builtSet({ gen: 1, lav: 2 }));
    expect(firReducer(first, builtSet({ gen: 3 })).data.built).toEqual({ gen: 3 });
});

test("a Hideout Viewer import replaces built and merges owned", () => {
    const withBuilt = firReducer(start, builtSet({ lav: 1 }));
    const next = firReducer(withBuilt, hideoutImported({ built: { gen: 2 }, owned: { b: 5 } }));
    expect(next.data.built).toEqual({ gen: 2 });
    expect(next.data.owned).toEqual({ a: 1, b: 5 });
});

test("a Quest Viewer import adds its owned counts", () => {
    const next = firReducer(emptyState(), progressImported({ done: [], owned: { o1: 2 } }));
    expect(next.data.owned.o1).toBe(2);
});

function emptyState() {
    return firReducer(undefined, { type: "init" });
}
