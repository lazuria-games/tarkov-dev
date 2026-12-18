import { expect, test } from "@rstest/core";

import { positionReducer, trailSet } from "./positionSlice";

test("starts without a trail", () => {
    expect(positionReducer(undefined, { type: "init" })).toEqual({ trail: null });
});

test("trailSet replaces the trail", () => {
    const trail = { map: "customs", points: [] };
    const state = positionReducer(undefined, trailSet(trail));
    expect(state.trail).toEqual(trail);
    expect(positionReducer(state, trailSet(null)).trail).toBeNull();
});
