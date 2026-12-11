import { expect, test } from "@rstest/core";

import type { QuestEvent } from "../game-files/types";
import {
    logEventsReceived,
    objectiveTicked,
    pinOverrideSet,
    questMarked,
    trackerLoaded,
    trackerReducer,
    type TrackerSliceState,
} from "./trackerSlice";
import { emptyTrackerData } from "./types";

const initial: TrackerSliceState = trackerReducer(undefined, { type: "init" });
const event = (at: number, taskId = "5936d90786f7742b1420ba5b"): QuestEvent => ({
    type: "questAccepted",
    taskId,
    at,
});

test("merges and de-duplicates events", () => {
    const once = trackerReducer(initial, logEventsReceived([event(200)]));
    const twice = trackerReducer(once, logEventsReceived([event(200), event(100)]));
    expect(twice.data.events).toEqual([event(100), event(200)]);
});

test("questMarked null removes the mark", () => {
    const marked = trackerReducer(initial, questMarked({ questId: "A", state: "turnedIn", at: 5 }));
    expect(marked.data.marks).toEqual({ A: { state: "turnedIn", at: 5 } });
    expect(trackerReducer(marked, questMarked({ questId: "A", state: null, at: 6 })).data.marks).toEqual({});
});

test("objectiveTicked toggles", () => {
    const ticked = trackerReducer(initial, objectiveTicked({ objectiveId: "o1", ticked: true }));
    expect(ticked.data.ticked).toEqual(["o1"]);
    expect(trackerReducer(ticked, objectiveTicked({ objectiveId: "o1", ticked: true })).data.ticked).toEqual(["o1"]);
    expect(trackerReducer(ticked, objectiveTicked({ objectiveId: "o1", ticked: false })).data.ticked).toEqual([]);
});

test("pinOverrideSet null removes it", () => {
    const hidden = trackerReducer(initial, pinOverrideSet({ id: "o1", value: "hidden" }));
    expect(hidden.data.pinOverrides).toEqual({ o1: "hidden" });
    expect(trackerReducer(hidden, pinOverrideSet({ id: "o1", value: null })).data.pinOverrides).toEqual({});
});

test("trackerLoaded sets loaded", () => {
    expect(initial.loaded).toBe(false);
    const loaded = trackerReducer(initial, trackerLoaded({ ...emptyTrackerData, faction: "BEAR" }));
    expect(loaded.loaded).toBe(true);
    expect(loaded.data.faction).toBe("BEAR");
});

test("trackerLoaded keeps events that arrived first", () => {
    const early = trackerReducer(initial, logEventsReceived([event(300)]));
    const loaded = trackerReducer(early, trackerLoaded({ ...emptyTrackerData, events: [event(100)] }));
    expect(loaded.data.events).toEqual([event(100), event(300)]);
});
