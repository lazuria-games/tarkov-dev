import { expect, test } from "@rstest/core";

import { shownObjectiveIds } from "./pins";
import { emptyTrackerData, type QuestState, type QuestStatus, type TrackerData, type TrackerQuest } from "./types";

const C: TrackerQuest = {
    id: "C",
    factionName: "Any",
    taskRequirements: [],
    failConditions: [],
    objectives: [
        { id: "c1", optional: false },
        { id: "c2", optional: true },
    ],
};

const statusesWith = (state: QuestState) => new Map<string, QuestStatus>([["C", { state, source: "log" }]]);
const data = (extra: Partial<TrackerData>): TrackerData => ({ ...emptyTrackerData, ...extra });

test("accepted quest shows unticked objectives", () => {
    expect(shownObjectiveIds([C], statusesWith("accepted"), data({ ticked: ["c1"] }))).toEqual(["c2"]);
});

test("other states show nothing", () => {
    for (const state of ["available", "locked", "turnedIn", "failed"] as QuestState[]) {
        expect(shownObjectiveIds([C], statusesWith(state), emptyTrackerData)).toEqual([]);
    }
});

test("quest override shows a turned-in quest", () => {
    expect(shownObjectiveIds([C], statusesWith("turnedIn"), data({ pinOverrides: { C: "shown" } }))).toEqual([
        "c1",
        "c2",
    ]);
});

test("objective override beats quest override", () => {
    const tracker = data({ pinOverrides: { C: "shown", c1: "hidden" } });
    expect(shownObjectiveIds([C], statusesWith("turnedIn"), tracker)).toEqual(["c2"]);
});

test("a ticked objective leaves even when its quest is shown by hand", () => {
    const tracker = data({ ticked: ["c1"], pinOverrides: { C: "shown" } });
    expect(shownObjectiveIds([C], statusesWith("turnedIn"), tracker)).toEqual(["c2"]);
});

test("objective override shows a ticked objective", () => {
    const tracker = data({ ticked: ["c1"], pinOverrides: { c1: "shown" } });
    expect(shownObjectiveIds([C], statusesWith("accepted"), tracker)).toEqual(["c1", "c2"]);
});
