import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { defaultViews, type FirView, type GraphView, type MapView, type QuestView, type Views } from "./types";

export type ViewsSliceState = {
    data: Views;
    // False until the progress file was read; nothing is saved before that.
    loaded: boolean;
};

const initialState: ViewsSliceState = { data: defaultViews, loaded: false };

const viewsSlice = createSlice({
    name: "views",
    initialState,
    reducers: {
        viewsLoaded(state, action: PayloadAction<Views>) {
            state.data = action.payload;
            state.loaded = true;
        },
        questViewChanged(state, action: PayloadAction<Partial<QuestView>>) {
            state.data.quests = { ...state.data.quests, ...action.payload };
        },
        graphViewChanged(state, action: PayloadAction<Partial<GraphView>>) {
            state.data.graph = { ...state.data.graph, ...action.payload };
        },
        firViewChanged(state, action: PayloadAction<Partial<FirView>>) {
            state.data.fir = { ...state.data.fir, ...action.payload };
        },
        mapViewChanged(state, action: PayloadAction<Partial<MapView>>) {
            state.data.map = { ...state.data.map, ...action.payload };
        },
    },
});

export const viewsReducer = viewsSlice.reducer;
export const { viewsLoaded, questViewChanged, graphViewChanged, firViewChanged, mapViewChanged } = viewsSlice.actions;
