import { expect, test } from "@rstest/core";

import { draftSet, pinDeleted, pinRestored, pinSaved, pinsLoaded, pinsReducer, removedPinForgotten } from "./pinsSlice";
import { defaultLook, type Draft, type OwnPin } from "./types";

const pin = (id: string, more: Partial<OwnPin> = {}): OwnPin => ({
    id,
    map: "customs",
    name: `Pin ${id}`,
    floor: null,
    spot: { x: 1, z: 2 },
    ...defaultLook,
    ...more,
});
const draft = (of: OwnPin, isNew = false): Draft => ({
    pin: of,
    isNew,
    kept: { line: [], area: [], radius: null },
    drawing: null,
});

const withPins = (...pins: OwnPin[]) => pinsReducer(undefined, pinsLoaded(pins));
const ids = (state: ReturnType<typeof withPins>) => state.data.map((each) => each.id);

test("nothing counts as loaded before the progress file was read", () => {
    const initial = pinsReducer(undefined, { type: "init" });
    expect(initial).toEqual({ data: [], loaded: false, drafts: {}, removed: null });
    expect(withPins().loaded).toBe(true);
});

test("saving replaces the pin with the same id in its place and drops the map's draft only", () => {
    const changed = pin("b", { name: "Dorms" });
    let state = withPins(pin("a"), pin("b"), pin("c"));
    state = pinsReducer(state, draftSet({ map: "customs", draft: draft(changed) }));
    state = pinsReducer(state, draftSet({ map: "woods", draft: draft(pin("w", { map: "woods" }), true) }));
    state = pinsReducer(state, pinSaved(changed));
    expect(state.data).toEqual([pin("a"), changed, pin("c")]);
    expect(Object.keys(state.drafts)).toEqual(["woods"]);
});

test("saving a new pin adds it", () => {
    const state = pinsReducer(withPins(pin("a")), pinSaved(pin("b")));
    expect(ids(state)).toEqual(["a", "b"]);
});

test("a draft given up is gone, the pin stays as it was saved", () => {
    let state = withPins(pin("a"));
    state = pinsReducer(state, draftSet({ map: "customs", draft: draft(pin("a", { name: "Other" })) }));
    state = pinsReducer(state, draftSet({ map: "customs", draft: null }));
    expect(state.drafts).toEqual({});
    expect(state.data).toEqual([pin("a")]);
});

test("a deleted pin comes back with Undo", () => {
    const area = pin("b", {
        shape: {
            kind: "area",
            points: [
                { x: 0, z: 0 },
                { x: 5, z: 0 },
                { x: 5, z: 5 },
            ],
        },
    });
    const deleted = pinsReducer(withPins(pin("a"), area), pinDeleted("b"));
    expect(ids(deleted)).toEqual(["a"]);
    const restored = pinsReducer(deleted, pinRestored());
    expect(restored.data).toEqual([pin("a"), area]);
    // A second Undo has nothing to bring back.
    expect(pinsReducer(restored, pinRestored()).data).toHaveLength(2);
});

test("a deleted pin can't be saved again from its draft, other drafts stay", () => {
    let state = withPins(pin("a"), pin("w", { map: "woods" }));
    state = pinsReducer(state, draftSet({ map: "customs", draft: draft(pin("a", { name: "Other" })) }));
    state = pinsReducer(state, draftSet({ map: "woods", draft: draft(pin("w", { map: "woods" })) }));
    state = pinsReducer(state, pinDeleted("a"));
    expect(Object.keys(state.drafts)).toEqual(["woods"]);
    // Undo brings back what was saved, not what was being changed.
    expect(pinsReducer(state, pinRestored()).data).toContainEqual(pin("a"));
});

test("deleting a pin that isn't there keeps the Undo of the last one", () => {
    const deleted = pinsReducer(withPins(pin("a"), pin("b")), pinDeleted("a"));
    expect(pinsReducer(deleted, pinDeleted("a")).removed).toEqual(pin("a"));
});

test("once the Undo time is over the pin is gone, and nothing is saved again for it", () => {
    const deleted = pinsReducer(withPins(pin("a"), pin("b")), pinDeleted("a"));
    const forgotten = pinsReducer(deleted, removedPinForgotten());
    expect(forgotten.data).toBe(deleted.data);
    expect(ids(pinsReducer(forgotten, pinRestored()))).toEqual(["b"]);
});

test("loading other progress drops drafts and Undo", () => {
    let state = withPins(pin("a"), pin("b"));
    state = pinsReducer(state, draftSet({ map: "customs", draft: draft(pin("b")) }));
    state = pinsReducer(state, pinDeleted("a"));
    state = pinsReducer(state, pinsLoaded([pin("z")]));
    expect(state).toEqual({ data: [pin("z")], loaded: true, drafts: {}, removed: null });
});
