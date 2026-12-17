import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { createLabel, deleteLabel, renameLabel, toggleLabel } from "../labels/labels";
import { progressImported } from "../tracker/trackerSlice";
import { addRule, type CategoryRule, removeRule } from "./rules";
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
        categoryRuleAdded(state, action: PayloadAction<{ labelId: string; rule: CategoryRule }>) {
            const { labelId, rule } = action.payload;
            if (!state.data.categories.labels.some((label) => label.id === labelId)) return;
            state.data.rules = addRule(state.data.rules, labelId, rule);
        },
        categoryRuleRemoved(state, action: PayloadAction<{ labelId: string; rule: CategoryRule }>) {
            state.data.rules = removeRule(state.data.rules, action.payload.labelId, action.payload.rule);
        },
        questIgnored(state, action: PayloadAction<string>) {
            if (!state.data.ignoredQuests.includes(action.payload)) state.data.ignoredQuests.push(action.payload);
        },
        questRestored(state, action: PayloadAction<string>) {
            state.data.ignoredQuests = state.data.ignoredQuests.filter((id) => id !== action.payload);
        },
        itemCategoryCreated(state, action: PayloadAction<{ id: string; name: string }>) {
            state.data.categories = createLabel(state.data.categories, action.payload.id, action.payload.name);
        },
        itemCategoryRenamed(state, action: PayloadAction<{ id: string; name: string }>) {
            state.data.categories = renameLabel(state.data.categories, action.payload.id, action.payload.name);
        },
        itemCategoryDeleted(state, action: PayloadAction<string>) {
            state.data.categories = deleteLabel(state.data.categories, action.payload);
            delete state.data.rules[action.payload];
        },
        itemCategoryToggled(state, action: PayloadAction<{ targetId: string; labelId: string }>) {
            state.data.categories = toggleLabel(state.data.categories, action.payload.targetId, action.payload.labelId);
        },
    },
    extraReducers: (builder) => {
        builder.addCase(progressImported, (state, action) => {
            state.data.owned = { ...state.data.owned, ...action.payload.owned };
        });
    },
});

export const firReducer = firSlice.reducer;
export const {
    firLoaded,
    ownedSet,
    builtSet,
    showNonFirSet,
    hideoutImported,
    itemCategoryCreated,
    itemCategoryRenamed,
    itemCategoryDeleted,
    itemCategoryToggled,
    categoryRuleAdded,
    categoryRuleRemoved,
    questIgnored,
    questRestored,
} = firSlice.actions;
