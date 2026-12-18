import { expect, test } from "@rstest/core";

import { selectTrackerView } from "./selectors";
import { emptyTrackerData, type TrackerQuest } from "./types";

const QUEST: TrackerQuest = {
    id: "aaaaaaaaaaaaaaaaaaaaaaaa",
    factionName: "Any",
    taskRequirements: [],
    failConditions: [],
    objectives: [{ id: "o1", optional: false }],
};

const state = (tasks: TrackerQuest[]) => ({
    quests: { data: { tasks } },
    tracker: {
        loaded: true,
        shownObjectiveIds: [],
        data: {
            ...emptyTrackerData,
            events: [
                { type: "questAccepted" as const, taskId: QUEST.id, at: 1 },
                { type: "questAccepted" as const, taskId: "bbbbbbbbbbbbbbbbbbbbbbbb", at: 2 },
            ],
        },
    },
});

test("counts log events for quests the data doesn't have", () => {
    expect(selectTrackerView(state([QUEST])).unknownEventCount).toBe(1);
});

test("counts no unknown events before the quest data loads", () => {
    expect(selectTrackerView(state([])).unknownEventCount).toBe(0);
});
