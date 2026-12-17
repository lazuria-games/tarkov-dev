import { expect, test } from "@rstest/core";

import { progressImported } from "../tracker/trackerSlice";
import {
    builtSet,
    firLoaded,
    firReducer,
    hideoutImported,
    itemCategoryCreated,
    itemCategoryDeleted,
    itemCategoryRenamed,
    itemCategoryToggled,
    categoryRuleAdded,
    categoryRuleRemoved,
    ownedSet,
    questIgnored,
    questRestored,
} from "./firSlice";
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

test("deleting an item category keeps the owned counts", () => {
    let state = firReducer(start, firLoaded({ ...emptyFirData, owned: { r: 2 } }));
    state = firReducer(state, itemCategoryCreated({ id: "c1", name: "Ammo cases" }));
    state = firReducer(state, itemCategoryToggled({ targetId: "bolts", labelId: "c1" }));
    expect(state.data.categories.assigned).toEqual({ bolts: ["c1"] });
    state = firReducer(state, itemCategoryRenamed({ id: "c1", name: "Cases" }));
    expect(state.data.categories.labels).toEqual([{ id: "c1", name: "Cases" }]);
    state = firReducer(state, itemCategoryDeleted("c1"));
    expect(state.data.owned).toEqual({ r: 2 });
    expect(state.data.categories).toEqual({ labels: [], assigned: {} });
});

test("ignores a quest once and restores it", () => {
    const labelled = firReducer(start, itemCategoryCreated({ id: "c", name: "Now" }));
    const once = firReducer(firReducer(labelled, questIgnored("A")), questIgnored("A"));
    expect(once.data.ignoredQuests).toEqual(["A"]);
    expect(once.data.owned).toEqual(labelled.data.owned);
    expect(once.data.categories).toEqual(labelled.data.categories);
    expect(firReducer(once, questRestored("A")).data.ignoredQuests).toEqual([]);
});

test("adds and removes a category's rules without touching its items", () => {
    const labelled = firReducer(
        firReducer(start, itemCategoryCreated({ id: "end", name: "End game" })),
        itemCategoryToggled({ targetId: "gpu", labelId: "end" }),
    );
    const rule = { kind: "trader" as const, id: "t-jaeger" };
    const added = firReducer(labelled, categoryRuleAdded({ labelId: "end", rule }));
    expect(added.data.rules).toEqual({ end: [rule] });
    expect(added.data.categories).toEqual(labelled.data.categories);
    const removed = firReducer(added, categoryRuleRemoved({ labelId: "end", rule }));
    expect(removed.data.rules).toEqual({});
    expect(removed.data.categories).toEqual(labelled.data.categories);
});

test("a rule needs an existing category", () => {
    const rule = { kind: "trader" as const, id: "t-jaeger" };
    expect(firReducer(start, categoryRuleAdded({ labelId: "nope", rule })).data.rules).toEqual({});
});

test("deleting a category deletes its rules", () => {
    const made = firReducer(start, itemCategoryCreated({ id: "end", name: "End game" }));
    const ruled = firReducer(made, categoryRuleAdded({ labelId: "end", rule: { kind: "quest", id: "A" } }));
    expect(firReducer(ruled, itemCategoryDeleted("end")).data.rules).toEqual({});
});
