import { expect, test } from "@rstest/core";

import type { QuestEvent } from "../game-files/types";
import { createLabel, renameLabel, toggleLabel } from "../labels/labels";
import { emptyLabelSet } from "../labels/types";
import {
    logEventsReceived,
    objectiveTicked,
    pinOverrideSet,
    pinOverridesSet,
    questGroupCreated,
    questGroupDeleted,
    questGroupRenamed,
    questGroupToggled,
    questMarked,
    questTracked,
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

test("sets and removes several pin choices at once", () => {
    const start = trackerReducer(
        trackerReducer(initial, pinOverrideSet({ id: "a", value: "shown" })),
        pinOverrideSet({ id: "b", value: "hidden" }),
    );
    const next = trackerReducer(
        start,
        pinOverridesSet([
            { id: "a", value: null },
            { id: "c", value: "hidden" },
        ]),
    );
    expect(next.data.pinOverrides).toEqual({ b: "hidden", c: "hidden" });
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

test("tracks and untracks a quest", () => {
    const once = trackerReducer(initial, questTracked({ questId: "q1", tracked: true }));
    const twice = trackerReducer(once, questTracked({ questId: "q1", tracked: true }));
    expect(twice.data.tracked).toEqual(["q1"]);
    expect(trackerReducer(twice, questTracked({ questId: "q1", tracked: false })).data.tracked).toEqual([]);
});

test("a group can be created, put on a quest, renamed and deleted", () => {
    let state = trackerReducer(initial, questGroupCreated({ id: "g1", name: "Lightkeeper" }));
    let expected = createLabel(emptyLabelSet, "g1", "Lightkeeper");
    expect(state.data.groups).toEqual(expected);
    state = trackerReducer(state, questGroupToggled({ targetId: "q1", labelId: "g1" }));
    expected = toggleLabel(expected, "q1", "g1");
    expect(state.data.groups).toEqual(expected);
    expect(state.data.groups.assigned).toEqual({ q1: ["g1"] });
    state = trackerReducer(state, questGroupRenamed({ id: "g1", name: "Keys" }));
    expected = renameLabel(expected, "g1", "Keys");
    expect(state.data.groups).toEqual(expected);
    state = trackerReducer(state, questGroupDeleted("g1"));
    expect(state.data.groups).toEqual({ labels: [], assigned: {} });
});

test("deleting a group keeps the tracked quests and marks", () => {
    let state = trackerReducer(initial, questTracked({ questId: "q1", tracked: true }));
    state = trackerReducer(state, questMarked({ questId: "q1", state: "accepted", at: 1 }));
    state = trackerReducer(state, questGroupCreated({ id: "g1", name: "A" }));
    state = trackerReducer(state, questGroupDeleted("g1"));
    expect(state.data.tracked).toEqual(["q1"]);
    expect(state.data.marks).toEqual({ q1: { state: "accepted", at: 1 } });
});
