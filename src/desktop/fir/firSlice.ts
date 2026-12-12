import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { progressImported } from "../tracker/trackerSlice";
import { emptyFirData, type BuiltLevels, type FirData } from "./types";

export type FirSliceState = {
    data: FirData;
    // False until the progress file was read; nothing is saved before that.
    loaded: boolean;
};

const initialState: FirSliceState = { data: emptyFirData, loaded: false };

const firSlice = createSlice({
    name: "fir",
    initialState,
    reducers: {
        firLoaded(state, action: PayloadAction<FirData>) {
            state.data = action.payload;
            state.loaded = true;
        },
        ownedSet(state, action: PayloadAction<{ sourceId: string; count: number }>) {
            const { sourceId, count } = action.payload;
            if (count <= 0) {
                delete state.data.owned[sourceId];
            } else {
                state.data.owned[sourceId] = count;
            }
        },
        builtSet(state, action: PayloadAction<BuiltLevels>) {
            state.data.built = action.payload;
        },
        showNonFirSet(state, action: PayloadAction<boolean>) {
            state.data.showNonFir = action.payload;
        },
        hideoutImported(state, action: PayloadAction<{ built: BuiltLevels; owned: Record<string, number> }>) {
            state.data.built = action.payload.built;
            state.data.owned = { ...state.data.owned, ...action.payload.owned };
        },
    },
    extraReducers: (builder) => {
        builder.addCase(progressImported, (state, action) => {
            state.data.owned = { ...state.data.owned, ...action.payload.owned };
        });
    },
});

export const firReducer = firSlice.reducer;
export const { firLoaded, ownedSet, builtSet, showNonFirSet, hideoutImported } = firSlice.actions;
