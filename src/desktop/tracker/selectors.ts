import { createSelector } from "@reduxjs/toolkit";

import { shownObjectiveIds } from "./pins";
import { questStatuses } from "./rules";
import type { TrackerSliceState } from "./trackerSlice";
import type { QuestStatus, TrackerQuest } from "./types";

type TrackerRootState = { quests: { data: { tasks: TrackerQuest[] } }; tracker: TrackerSliceState };

export type TrackerView = {
    statuses: Map<string, QuestStatus>;
    shownObjectiveIds: string[];
    unknownEventCount: number;
};

export const selectTrackerView = createSelector(
    [(state: TrackerRootState) => state.quests.data.tasks, (state: TrackerRootState) => state.tracker.data],
    (quests, data): TrackerView => {
        const { statuses, unknownEventCount } = questStatuses(quests, data);
        return {
            statuses,
            shownObjectiveIds: shownObjectiveIds(quests, statuses, data),
            // With no quest data yet (still loading, or the fetch failed) every event would look unknown.
            unknownEventCount: quests.length > 0 ? unknownEventCount : 0,
        };
    },
);
