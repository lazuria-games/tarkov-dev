import { expect, test } from "@rstest/core";

import { DEFAULT_LOGS_DIR, parsePersisted, serializePersisted } from "./persistence";
import { emptyTrackerData } from "./tracker/types";

const defaults = { settings: { logsDir: DEFAULT_LOGS_DIR }, tracker: emptyTrackerData };

test("defaults when there is no file or it is broken", () => {
    expect(parsePersisted(null)).toEqual(defaults);
    expect(parsePersisted("garbage")).toEqual(defaults);
    expect(parsePersisted('{"version":1,"settings":{"logsDir":42}}')).toEqual(defaults);
});

test("reads a version 1 file", () => {
    expect(parsePersisted('{"version":1,"settings":{"logsDir":"D:\\\\Logs"}}')).toEqual({
        settings: { logsDir: "D:\\Logs" },
        tracker: emptyTrackerData,
    });
});

test("drops malformed tracker fields", () => {
    const text = JSON.stringify({
        version: 2,
        settings: { logsDir: "D:\\Logs" },
        tracker: {
            faction: "SCAV",
            events: "x",
            marks: { A: { state: "accepted", at: 5 }, B: { state: "nope", at: 5 }, C: { state: "failed" } },
            ticked: ["o1", 3],
            pinOverrides: { o1: "hidden", o2: "maybe" },
            imported: { done: ["A"], owned: { d1: 2, d2: 0 } },
        },
    });
    expect(parsePersisted(text).tracker).toEqual({
        ...emptyTrackerData,
        marks: { A: { state: "accepted", at: 5 } },
        ticked: ["o1"],
        pinOverrides: { o1: "hidden" },
        imported: { done: ["A"], owned: { d1: 2 } },
    });
});

test("round trip", () => {
    const file = {
        settings: { logsDir: "D:\\Logs" },
        tracker: {
            ...emptyTrackerData,
            faction: "BEAR" as const,
            events: [{ type: "questTurnedIn" as const, taskId: "5936d90786f7742b1420ba5b", at: 9 }],
        },
    };
    expect(parsePersisted(serializePersisted(file))).toEqual(file);
});

test("file format", () => {
    expect(JSON.parse(serializePersisted(defaults))).toEqual({
        version: 2,
        settings: { logsDir: DEFAULT_LOGS_DIR },
        tracker: emptyTrackerData,
    });
});

test("default logs folder", () => {
    expect(DEFAULT_LOGS_DIR).toBe("C:\\Battlestate Games\\Escape from Tarkov\\Logs");
});
