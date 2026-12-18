import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import type { Trail } from "./types";

export type PositionSliceState = {
    // The current raid's trail, or null when there is nothing to draw.
    trail: Trail;
};

const initialState: PositionSliceState = { trail: null };

const positionSlice = createSlice({
    name: "position",
    initialState,
    reducers: {
        trailSet(state, action: PayloadAction<Trail>) {
            state.trail = action.payload;
        },
    },
});

export const positionReducer = positionSlice.reducer;
export const { trailSet } = positionSlice.actions;
