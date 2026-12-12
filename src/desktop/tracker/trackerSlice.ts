import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { questEventKey } from "../game-files/push-notifications";
import type { QuestEvent } from "../game-files/types";
import { createLabel, deleteLabel, renameLabel, toggleLabel } from "../labels/labels";
import {
    emptyTrackerData,
    type Faction,
    type ImportedProgress,
    type ManualState,
    type PinOverride,
    type TrackerData,
} from "./types";

export type TrackerSliceState = {
    data: TrackerData;
    // False until the progress file was read; nothing is saved before that.
    loaded: boolean;
    // The objectives that get a map pin, read by the fork's quests selector.
    shownObjectiveIds: string[];
};

const initialState: TrackerSliceState = { data: emptyTrackerData, loaded: false, shownObjectiveIds: [] };

const trackerSlice = createSlice({
    name: "tracker",
    initialState,
    reducers: {
        trackerLoaded(state, action: PayloadAction<TrackerData>) {
            // Events that arrived before the file was read are kept.
            const pending = state.data.events;
            state.data = action.payload;
            state.loaded = true;
            trackerSlice.caseReducers.logEventsReceived(state, { type: "", payload: pending });
        },
        logEventsReceived(state, action: PayloadAction<QuestEvent[]>) {
            const known = new Set(state.data.events.map(questEventKey));
            const added = action.payload.filter((event) => {
                const key = questEventKey(event);
                if (known.has(key)) {
                    return false;
                }
                known.add(key);
                return true;
            });
            if (added.length > 0) {
                state.data.events = [...state.data.events, ...added].sort((a, b) => a.at - b.at);
            }
        },
        questMarked(state, action: PayloadAction<{ questId: string; state: ManualState | null; at: number }>) {
            const { questId, state: mark, at } = action.payload;
            if (mark === null) {
                delete state.data.marks[questId];
            } else {
                state.data.marks[questId] = { state: mark, at };
            }
        },
        objectiveTicked(state, action: PayloadAction<{ objectiveId: string; ticked: boolean }>) {
            const { objectiveId, ticked } = action.payload;
            const rest = state.data.ticked.filter((id) => id !== objectiveId);
            state.data.ticked = ticked ? [...rest, objectiveId] : rest;
        },
        pinOverrideSet(state, action: PayloadAction<{ id: string; value: PinOverride | null }>) {
            const { id, value } = action.payload;
            if (value === null) {
                delete state.data.pinOverrides[id];
            } else {
                state.data.pinOverrides[id] = value;
            }
        },
        pinOverridesSet(state, action: PayloadAction<{ id: string; value: PinOverride | null }[]>) {
            for (const { id, value } of action.payload) {
                if (value === null) {
                    delete state.data.pinOverrides[id];
                } else {
                    state.data.pinOverrides[id] = value;
                }
            }
        },
        questTracked(state, action: PayloadAction<{ questId: string; tracked: boolean }>) {
            const { questId, tracked } = action.payload;
            const rest = state.data.tracked.filter((id) => id !== questId);
            state.data.tracked = tracked ? [...rest, questId] : rest;
        },
        questGroupCreated(state, action: PayloadAction<{ id: string; name: string }>) {
            state.data.groups = createLabel(state.data.groups, action.payload.id, action.payload.name);
        },
        questGroupRenamed(state, action: PayloadAction<{ id: string; name: string }>) {
            state.data.groups = renameLabel(state.data.groups, action.payload.id, action.payload.name);
        },
        questGroupDeleted(state, action: PayloadAction<string>) {
            state.data.groups = deleteLabel(state.data.groups, action.payload);
        },
        questGroupToggled(state, action: PayloadAction<{ targetId: string; labelId: string }>) {
            state.data.groups = toggleLabel(state.data.groups, action.payload.targetId, action.payload.labelId);
        },
        factionSet(state, action: PayloadAction<Faction>) {
            state.data.faction = action.payload;
        },
        progressImported(state, action: PayloadAction<ImportedProgress>) {
            state.data.imported = action.payload;
        },
        pinsComputed(state, action: PayloadAction<string[]>) {
            state.shownObjectiveIds = action.payload;
        },
    },
});

export const trackerReducer = trackerSlice.reducer;
export const {
    trackerLoaded,
    logEventsReceived,
    questMarked,
    objectiveTicked,
    pinOverrideSet,
    pinOverridesSet,
    questTracked,
    questGroupCreated,
    questGroupRenamed,
    questGroupDeleted,
    questGroupToggled,
    factionSet,
    progressImported,
    pinsComputed,
} = trackerSlice.actions;
