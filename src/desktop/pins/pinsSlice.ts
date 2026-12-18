import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import type { Draft, OwnPin } from "./types";

export type PinsSliceState = {
    data: OwnPin[];
    // False until the progress file was read; nothing is saved before that.
    loaded: boolean;
    // The pin being edited on each map, by the base map's key. Not saved.
    drafts: Record<string, Draft>;
    // The pin last deleted, for Undo. Not saved.
    removed: OwnPin | null;
};

const initialState: PinsSliceState = { data: [], loaded: false, drafts: {}, removed: null };

const pinsSlice = createSlice({
    name: "pins",
    initialState,
    reducers: {
        pinsLoaded(state, action: PayloadAction<OwnPin[]>) {
            state.data = action.payload;
            state.loaded = true;
            // They are of the pins before: saved or brought back, they would mix with the new ones.
            state.drafts = {};
            state.removed = null;
        },
        draftSet(state, action: PayloadAction<{ map: string; draft: Draft | null }>) {
            const { map, draft } = action.payload;
            if (draft) {
                state.drafts[map] = draft;
            } else {
                delete state.drafts[map];
            }
        },
        pinSaved(state, action: PayloadAction<OwnPin>) {
            const pin = action.payload;
            const index = state.data.findIndex((each) => each.id === pin.id);
            if (index === -1) {
                state.data.push(pin);
            } else {
                state.data[index] = pin;
            }
            delete state.drafts[pin.map];
        },
        pinDeleted(state, action: PayloadAction<string>) {
            const index = state.data.findIndex((pin) => pin.id === action.payload);
            if (index === -1) {
                return;
            }
            const [pin] = state.data.splice(index, 1);
            state.removed = pin;
            if (state.drafts[pin.map]?.pin.id === pin.id) {
                delete state.drafts[pin.map];
            }
        },
        pinRestored(state) {
            if (state.removed) {
                state.data.push(state.removed);
                state.removed = null;
            }
        },
        removedPinForgotten(state) {
            state.removed = null;
        },
    },
});

export const pinsReducer = pinsSlice.reducer;
export const { pinsLoaded, draftSet, pinSaved, pinDeleted, pinRestored, removedPinForgotten } = pinsSlice.actions;
