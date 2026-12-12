import { expect, test } from "@rstest/core";

import { emptyFirData } from "./fir/types";
import { DEFAULT_LOGS_DIR, exportFileName, parsePersisted, parseProgressFile, serializePersisted } from "./persistence";
import { emptyTrackerData } from "./tracker/types";

const defaults = {
    settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
    tracker: emptyTrackerData,
    fir: emptyFirData,
};

test("defaults when there is no file or it is broken", () => {
    expect(parsePersisted(null)).toEqual(defaults);
    expect(parsePersisted("garbage")).toEqual(defaults);
    expect(parsePersisted('{"version":1,"settings":{"logsDir":42}}')).toEqual(defaults);
});

test("reads a version 1 file", () => {
    expect(parsePersisted('{"version":1,"settings":{"logsDir":"D:\\\\Logs"}}')).toEqual({
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
        tracker: emptyTrackerData,
        fir: emptyFirData,
    });
});

test("drops malformed tracker fields", () => {
    const text = JSON.stringify({
        version: 2,
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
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
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
        tracker: {
            ...emptyTrackerData,
            faction: "BEAR" as const,
            events: [{ type: "questTurnedIn" as const, taskId: "5936d90786f7742b1420ba5b", at: 9 }],
        },
        fir: { built: { gen: 2 }, owned: { r: 3 }, showNonFir: true },
    };
    expect(parsePersisted(serializePersisted(file))).toEqual(file);
});

test("file format", () => {
    expect(JSON.parse(serializePersisted(defaults))).toEqual({
        version: 3,
        settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
        tracker: emptyTrackerData,
        fir: emptyFirData,
    });
});

test("default logs folder", () => {
    expect(DEFAULT_LOGS_DIR).toBe("C:\\Battlestate Games\\Escape from Tarkov\\Logs");
});

test("copies a version 2 file's imported owned counts", () => {
    const text = JSON.stringify({
        version: 2,
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
        tracker: { imported: { done: [], owned: { o1: 2 } } },
    });
    expect(parsePersisted(text).fir).toEqual({ ...emptyFirData, owned: { o1: 2 } });
});

test("keeps owned counts above any need", () => {
    const text = JSON.stringify({ version: 3, settings: { logsDir: "D:\\Logs" }, fir: { owned: { r: 99 } } });
    expect(parsePersisted(text).fir.owned).toEqual({ r: 99 });
});

test("drops malformed fir fields", () => {
    const text = JSON.stringify({
        version: 3,
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
        fir: { built: { a: 0, b: 2, c: "x" }, owned: "x", showNonFir: 1 },
    });
    expect(parsePersisted(text).fir).toEqual({ built: { b: 2 }, owned: {}, showNonFir: false });
});

test("export file name uses the local date", () => {
    expect(exportFileName(new Date(2026, 11, 3))).toBe("tarkov-companion-progress-2026-12-03.json");
});

test("rejects a file that isn't the app's", () => {
    expect(() => parseProgressFile("nope")).toThrow("Not a JSON file.");
    expect(() => parseProgressFile('{"version":1,"done":[],"owned":{}}')).toThrow("Not a progress file from this app.");
    expect(() => parseProgressFile('{"version":1,"built":{},"owned":{}}')).toThrow(
        "Not a progress file from this app.",
    );
});

test("rejects a newer version", () => {
    expect(() => parseProgressFile('{"version":4,"settings":{}}')).toThrow(
        "Made by a newer version of the app (file version 4).",
    );
});

test("reads an exported file", () => {
    const file = {
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
        tracker: { ...emptyTrackerData, faction: "USEC" as const },
        fir: { built: { gen: 1 }, owned: { r: 2 }, showNonFir: true },
    };
    expect(parseProgressFile(serializePersisted(file))).toEqual(file);
});

test("reads the screenshots folder", () => {
    const read = (value: unknown) =>
        parsePersisted(JSON.stringify({ version: 3, settings: { logsDir: "D:\\Logs", screenshotsDir: value } }))
            .settings.screenshotsDir;
    expect(read("E:\\Shots")).toBe("E:\\Shots");
    expect(read(undefined)).toBeNull();
    expect(read("  ")).toBeNull();
    expect(read(7)).toBeNull();
});
