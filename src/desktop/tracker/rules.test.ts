import { expect, test } from "@rstest/core";

import type { QuestEvent } from "../game-files/types";
import { questStatuses } from "./rules";
import { emptyTrackerData, type TrackerData, type TrackerQuest } from "./types";

const quest = (id: string, extra: Partial<TrackerQuest> = {}): TrackerQuest => ({
    id,
    factionName: "Any",
    taskRequirements: [],
    failConditions: [],
    objectives: [{ id: `${id.toLowerCase()}1`, optional: false }],
    ...extra,
});
const requires = (id: string, status: string[] = ["complete"]) => ({ task: { id }, status });

const QUESTS: TrackerQuest[] = [
    quest("A"),
    quest("B", { taskRequirements: [requires("A")] }),
    quest("C", {
        taskRequirements: [requires("B")],
        objectives: [
            { id: "c1", optional: false },
            { id: "c2", optional: true },
        ],
    }),
    quest("D", { failConditions: [{ type: "taskStatus", task: "A", status: ["complete"] }] }),
    quest("E", { factionName: "BEAR" }),
    quest("F", { taskRequirements: [requires("A", ["active", "complete"])] }),
    quest("G", { taskRequirements: [requires("E")] }),
];

const log = (type: QuestEvent["type"], taskId: string, at: number): QuestEvent => ({ type, taskId, at });
const data = (extra: Partial<TrackerData>): TrackerData => ({ ...emptyTrackerData, ...extra });
const status = (tracker: TrackerData, id: string) => questStatuses(QUESTS, tracker).statuses.get(id);

test("untouched quests", () => {
    expect(status(emptyTrackerData, "A")).toEqual({ state: "available", source: "inferred" });
    expect(status(emptyTrackerData, "B")).toEqual({ state: "locked", source: "inferred" });
});

test("log accepted", () => {
    const tracker = data({ events: [log("questAccepted", "B", 100)] });
    expect(status(tracker, "B")).toEqual({ state: "accepted", source: "log" });
    expect(status(tracker, "A")).toEqual({ state: "turnedIn", source: "inferred" });
});

test("log after manual wins", () => {
    const tracker = data({
        marks: { B: { state: "turnedIn", at: 100 } },
        events: [log("questAccepted", "B", 200)],
    });
    expect(status(tracker, "B")).toEqual({ state: "accepted", source: "log" });
});

test("manual after log wins", () => {
    const tracker = data({
        marks: { B: { state: "notStarted", at: 200 } },
        events: [log("questAccepted", "B", 100)],
    });
    expect(status(tracker, "B")).toEqual({ state: "locked", source: "manual" });
    expect(status(tracker, "A")).toEqual({ state: "available", source: "inferred" });
});

test("tie goes to manual", () => {
    const tracker = data({
        marks: { B: { state: "failed", at: 100 } },
        events: [log("questAccepted", "B", 100)],
    });
    expect(status(tracker, "B")).toEqual({ state: "failed", source: "manual" });
});

test("fail condition", () => {
    const tracker = data({ events: [log("questTurnedIn", "A", 100)] });
    expect(status(tracker, "D")).toEqual({ state: "failed", source: "inferred" });
});

test("active requirement", () => {
    expect(status(data({ events: [log("questAccepted", "A", 100)] }), "F")).toEqual({
        state: "available",
        source: "inferred",
    });
    expect(status(emptyTrackerData, "F")).toEqual({ state: "locked", source: "inferred" });
});

test("ready to turn in", () => {
    const tracker = data({ events: [log("questAccepted", "C", 100)], ticked: ["c1"] });
    expect(status(tracker, "C")).toEqual({ state: "readyToTurnIn", source: "log" });
    expect(status(data({ events: [log("questAccepted", "C", 100)] }), "C")?.state).toBe("accepted");
});

test("other faction", () => {
    const tracker = data({ events: [log("questAccepted", "G", 100)] });
    expect(status(tracker, "E")).toEqual({ state: "locked", source: "inferred" });
    expect(status(data({ faction: "BEAR", events: [log("questAccepted", "G", 100)] }), "E")).toEqual({
        state: "turnedIn",
        source: "inferred",
    });
});

test("imported done", () => {
    const tracker = data({ imported: { done: ["B"], owned: {} } });
    expect(status(tracker, "B")).toEqual({ state: "turnedIn", source: "inferred" });
    expect(status(tracker, "A")).toEqual({ state: "turnedIn", source: "inferred" });
    const withLog = data({ imported: { done: ["B"], owned: {} }, events: [log("questAccepted", "B", 1)] });
    expect(status(withLog, "B")).toEqual({ state: "accepted", source: "log" });
});

test("unknown task ids are counted", () => {
    const result = questStatuses(QUESTS, data({ events: [log("questAccepted", "ffffffffffffffffffffffff", 1)] }));
    expect(result.unknownEventCount).toBe(1);
    expect(result.statuses.has("ffffffffffffffffffffffff")).toBe(false);
});
