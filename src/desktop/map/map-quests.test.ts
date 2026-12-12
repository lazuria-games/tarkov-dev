import { expect, test } from "@rstest/core";

import { mapIndex } from "../quests/quest-maps";
import { emptyTrackerData, type QuestState, type QuestStatus, type TrackerData } from "../tracker/types";
import { eyeChanges, mapQuestList, type PanelSourceQuest } from "./map-quests";

const maps = mapIndex([
    { id: "m-customs", name: "Customs", normalizedName: "customs" },
    { id: "m-woods", name: "Woods", normalizedName: "woods" },
    { id: "m-factory", name: "Factory", normalizedName: "factory" },
    { id: "m-night", name: "Night Factory", normalizedName: "night-factory" },
]);

const at = { x: 1, y: 0, z: 2 };
const zoneOn = (mapId: string) => ({ id: `z-${mapId}`, map: { id: mapId }, position: at });

// An objective with a pin (and the map it is tied to) unless `mapId` is omitted.
const obj = (id: string, mapId?: string, extra: Record<string, unknown> = {}) => ({
    id,
    description: `do ${id}`,
    optional: false,
    maps: mapId ? [{ id: mapId }] : [],
    zones: mapId ? [zoneOn(mapId)] : [],
    ...extra,
});
const quest = (id: string, objectives: PanelSourceQuest["objectives"], name = id): PanelSourceQuest => ({
    id,
    name,
    objectives,
});

const status = (...pairs: [string, QuestState][]) =>
    new Map<string, QuestStatus>(pairs.map(([id, state]) => [id, { state, source: "log" }]));

const list = (
    quests: PanelSourceQuest[],
    statuses: Map<string, QuestStatus>,
    data: Partial<TrackerData> = {},
    shown: string[] = [],
    mapId = "m-customs",
) => mapQuestList(quests, { mapId, maps, statuses, data: { ...emptyTrackerData, ...data }, shownObjectiveIds: shown });

test("lists the active quests of the map, tracked first", () => {
    const quests = [
        quest("b", [obj("b1", "m-customs")], "Bravo"),
        quest("a", [obj("a1", "m-customs")], "Alpha"),
        quest("c", [obj("c1", "m-customs")], "Charlie"),
        quest("w", [obj("w1", "m-woods")], "Woods"),
        quest("n", [obj("n1", "m-customs")], "Not started"),
    ];
    const result = list(
        quests,
        status(["a", "accepted"], ["b", "accepted"], ["c", "readyToTurnIn"], ["w", "accepted"]),
        {
            tracked: ["c"],
        },
    );
    expect(result.map((q) => q.id)).toEqual(["c", "a", "b"]);
    expect(result[0].tracked).toBe(true);
    expect(result[1].active).toBe(true);
});

test("variants list the base map's quests", () => {
    const quests = [quest("f", [obj("f1", "m-night")])];
    expect(list(quests, status(["f", "accepted"]), {}, [], "m-factory").map((q) => q.id)).toEqual(["f"]);
    expect(list(quests, status(["f", "accepted"]), {}, [], "m-night").map((q) => q.id)).toEqual(["f"]);
});

test("an active quest of no map isn't listed", () => {
    expect(list([quest("q", [obj("q1")])], status(["q", "accepted"]))).toEqual([]);
});

test("a quest shown by hand is listed while it has a pin here", () => {
    const quests = [quest("q", [obj("q1", "m-customs")]), quest("r", [obj("r1", "m-woods")])];
    const result = list(quests, status(), { pinOverrides: { q: "shown", r: "shown" } }, ["q1", "r1"]);
    expect(result.map((q) => [q.id, q.active])).toEqual([["q", false]]);
    expect(list(quests, status(), { pinOverrides: { q: "hidden" } }, [])).toEqual([]);
});

test("pins is shown when an objective's pins are shown", () => {
    const quests = [quest("q", [obj("q1", "m-customs"), obj("q2", "m-customs")])];
    expect(list(quests, status(["q", "accepted"]), { ticked: ["q2"] }, ["q1"])[0].pins).toBe("shown");
});

test("pins is hidden when they are unticked but not shown", () => {
    const quests = [quest("q", [obj("q1", "m-customs"), obj("q2", "m-customs")])];
    expect(list(quests, status(["q", "accepted"]), { ticked: ["q2"], pinOverrides: { q: "hidden" } })[0].pins).toBe(
        "hidden",
    );
});

test("pins is done when every objective with a pin is ticked", () => {
    const quests = [quest("q", [obj("q1", "m-customs"), obj("q2", "m-woods")])];
    expect(list(quests, status(["q", "accepted"]), { ticked: ["q1"] })[0].pins).toBe("done");
});

test("pins is none without a pin on this map", () => {
    const quests = [quest("q", [obj("q1", "m-customs", { zones: [] })])];
    expect(list(quests, status(["q", "accepted"]))[0].pins).toBe("none");
});

test("objectives of other maps are only counted", () => {
    const quests = [quest("q", [obj("q1", "m-customs"), obj("q2", "m-woods"), obj("q3"), obj("q4", "m-woods")])];
    const [result] = list(quests, status(["q", "accepted"]));
    expect(result.objectives.map((o) => [o.id, o.hasPin])).toEqual([
        ["q1", true],
        ["q3", false],
    ]);
    expect(result.objectives[0]).toMatchObject({ description: "do q1", optional: false });
    expect(result.elsewhere).toBe(2);
});

const eye = (
    quests: PanelSourceQuest[],
    statuses: Map<string, QuestStatus>,
    show: boolean,
    data: Partial<TrackerData>,
    shown: string[],
) => {
    const full = { ...emptyTrackerData, ...data };
    const listed = mapQuestList(quests, {
        mapId: "m-customs",
        maps,
        statuses,
        data: full,
        shownObjectiveIds: shown,
    });
    return eyeChanges(quests, listed, show, full);
};

test("the eye leaves quests without visible pins alone", () => {
    const quests = [quest("none", [obj("n1", "m-customs", { zones: [] })]), quest("done", [obj("d1", "m-customs")])];
    const statuses = status(["none", "accepted"], ["done", "accepted"]);
    const data = { ticked: ["d1"] };
    expect(eye(quests, statuses, false, data, [])).toEqual([]);
    expect(eye(quests, statuses, true, data, [])).toEqual([]);
});

test("hiding hides an active quest", () => {
    const quests = [quest("q", [obj("q1", "m-customs")])];
    expect(eye(quests, status(["q", "accepted"]), false, {}, ["q1"])).toEqual([{ id: "q", value: "hidden" }]);
});

test("hiding a quest shown by hand removes the choice", () => {
    const quests = [quest("q", [obj("q1", "m-customs")])];
    expect(eye(quests, status(), false, { pinOverrides: { q: "shown" } }, ["q1"])).toEqual([{ id: "q", value: null }]);
});

test("hiding an active quest also drops its objectives' own show", () => {
    const quests = [quest("q", [obj("q1", "m-customs"), obj("q2", "m-customs")])];
    const data = { pinOverrides: { q1: "shown", q2: "hidden" } as const };
    expect(eye(quests, status(["q", "accepted"]), false, data, ["q1"])).toEqual([
        { id: "q", value: "hidden" },
        { id: "q1", value: null },
    ]);
});

test("showing again keeps an objective hidden by hand", () => {
    const quests = [quest("q", [obj("q1", "m-customs"), obj("q2", "m-customs")])];
    const data = { pinOverrides: { q: "hidden", q1: "hidden" } as const };
    expect(eye(quests, status(["q", "accepted"]), true, data, [])).toEqual([{ id: "q", value: null }]);
});

test("showing a quest whose pins are all hidden one by one clears them", () => {
    const quests = [quest("q", [obj("q1", "m-customs"), obj("q2", "m-customs"), obj("q3", "m-customs")])];
    const data = { ticked: ["q3"], pinOverrides: { q1: "hidden", q2: "hidden" } as const };
    expect(eye(quests, status(["q", "accepted"]), true, data, [])).toEqual([
        { id: "q1", value: null },
        { id: "q2", value: null },
    ]);
});

test("only changes that differ from the stored choices are written", () => {
    const quests = [quest("q", [obj("q1", "m-customs")])];
    const data = { pinOverrides: { q: "hidden", q1: "shown" } as const };
    expect(eye(quests, status(["q", "accepted"]), false, data, ["q1"])).toEqual([{ id: "q1", value: null }]);
});
