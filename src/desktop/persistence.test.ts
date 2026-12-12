import { beforeEach, expect, rs, test } from "@rstest/core";

import { emptyFirData } from "./fir/types";
import {
    DEFAULT_LOGS_DIR,
    exportFileName,
    loadPersisted,
    parsePersisted,
    parseProgressFile,
    ProgressFileError,
    serializePersisted,
} from "./persistence";
import { emptyTrackerData } from "./tracker/types";
import { defaultViews } from "./views/types";

const defaults = {
    settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
    tracker: emptyTrackerData,
    fir: emptyFirData,
    views: defaultViews,
};

// loadPersisted reads through the Tauri bridge: fake the command at its lowest level.
const tauri = rs.hoisted(() => ({ stored: null as string | null | Error }));
rs.mock("@tauri-apps/api/core", () => ({
    invoke: async () => {
        if (tauri.stored instanceof Error) throw tauri.stored;
        return tauri.stored;
    },
}));
rs.mock("@tauri-apps/api/path", () => ({ documentDir: async () => "", join: async () => "" }));

beforeEach(() => {
    tauri.stored = null;
});

test("defaults when there is no file or its fields are damaged", () => {
    expect(parsePersisted(null)).toEqual(defaults);
    expect(parsePersisted('{"version":1,"settings":{"logsDir":42}}')).toEqual(defaults);
});

test("no file yet loads the defaults", async () => {
    tauri.stored = null;
    expect(await loadPersisted()).toEqual(defaults);
});

test("a progress file that can't be read is refused, never replaced by defaults", async () => {
    for (const text of ["", "   \n", "garbage", "[]", "null", "42", '"x"']) {
        tauri.stored = text;
        await expect(loadPersisted()).rejects.toMatchObject({ kind: "damaged" });
    }
    tauri.stored = "garbage";
    await expect(loadPersisted()).rejects.toThrow("Not a JSON file.");
    tauri.stored = "[]";
    await expect(loadPersisted()).rejects.toThrow("Not a progress file from this app.");
});

test("a newer progress file is refused with the import's wording", async () => {
    tauri.stored = '{"version":5,"settings":{"logsDir":"D:\\\\Logs"}}';
    await expect(loadPersisted()).rejects.toThrow("Made by a newer version of the app (file version 5).");
    await expect(loadPersisted()).rejects.toMatchObject({ kind: "newer" });
});

test("a failed read is refused", async () => {
    tauri.stored = new Error("disk error");
    await expect(loadPersisted()).rejects.toThrow("disk error");
    // Not one of the file's own errors: the app tells it apart from a damaged file.
    await expect(loadPersisted()).rejects.not.toBeInstanceOf(ProgressFileError);
});

test("an object with damaged parts, or without a version, still loads", async () => {
    tauri.stored = '{"settings":{"logsDir":"D:\\\\Logs"},"tracker":"x","fir":7,"views":[]}';
    expect(await loadPersisted()).toEqual({ ...defaults, settings: { logsDir: "D:\\Logs", screenshotsDir: null } });
    tauri.stored = "{}";
    expect(await loadPersisted()).toEqual(defaults);
    tauri.stored = '{"version":4,"tracker":{"ticked":["o1"]}}';
    expect((await loadPersisted()).tracker.ticked).toEqual(["o1"]);
});

test("reads a version 1 file", () => {
    expect(parsePersisted('{"version":1,"settings":{"logsDir":"D:\\\\Logs"}}')).toEqual({
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
        tracker: emptyTrackerData,
        fir: emptyFirData,
        views: defaultViews,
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
        settings: { logsDir: "D:\\Logs", screenshotsDir: "E:\\Shots" },
        tracker: {
            faction: "BEAR" as const,
            events: [{ type: "questTurnedIn" as const, taskId: "5936d90786f7742b1420ba5b", at: 9 }],
            marks: { q2: { state: "failed" as const, at: 8 } },
            ticked: ["o1"],
            pinOverrides: { o2: "shown" as const },
            imported: { done: ["q3"], owned: { d1: 2 } },
            tracked: ["q1"],
            groups: { labels: [{ id: "g1", name: "Keys" }], assigned: { q1: ["g1"] } },
        },
        fir: {
            built: { gen: 2 },
            owned: { r: 3 },
            showNonFir: true,
            categories: { labels: [{ id: "c1", name: "Ammo" }], assigned: { bolts: ["c1"] } },
        },
        views: {
            quests: {
                groupBy: "group" as const,
                state: "failed" as const,
                map: "customs",
                trader: "t1",
                group: "g1",
                trackedOnly: true,
                firOnly: true,
                collapsed: ["map:woods"],
            },
            fir: { groupBy: "custom" as const, collapsed: ["cat:keys"] },
            map: { panelOpen: false, collapsed: ["layers"] },
        },
    };
    expect(parsePersisted(serializePersisted(file))).toEqual(file);
});

test("file format", () => {
    expect(JSON.parse(serializePersisted(defaults))).toEqual({
        version: 4,
        settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
        tracker: emptyTrackerData,
        fir: emptyFirData,
        views: defaultViews,
    });
});

test("a version 4 file from before the map panel keeps everything", () => {
    const views = { quests: { ...defaultViews.quests, groupBy: "trader" }, fir: { groupBy: "none", collapsed: ["a"] } };
    const loaded = parsePersisted(JSON.stringify({ version: 4, settings: {}, views }));
    expect(loaded.views).toEqual({ ...defaultViews, ...views, map: { panelOpen: true, collapsed: [] } });
});

test("a closed map panel survives saving", () => {
    const file = { ...defaults, views: { ...defaultViews, map: { panelOpen: false, collapsed: [] } } };
    expect(parsePersisted(serializePersisted(file)).views.map.panelOpen).toBe(false);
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
    expect(parsePersisted(text).fir).toEqual({ ...emptyFirData, built: { b: 2 } });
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
    expect(() => parseProgressFile('{"version":5,"settings":{}}')).toThrow(
        "Made by a newer version of the app (file version 5).",
    );
});

test("reads an exported file", () => {
    const file = {
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
        tracker: { ...emptyTrackerData, faction: "USEC" as const },
        fir: { ...emptyFirData, built: { gen: 1 }, owned: { r: 2 }, showNonFir: true },
        views: { ...defaultViews, fir: { groupBy: "none" as const, collapsed: [] } },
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

test("a version 3 file keeps everything and starts without labels", () => {
    const text = JSON.stringify({
        version: 3,
        settings: { logsDir: "D:\\Logs", screenshotsDir: "E:\\Shots" },
        tracker: {
            faction: "BEAR",
            events: [{ type: "questAccepted", taskId: "5936d90786f7742b1420ba5b", at: 7 }],
            marks: { q2: { state: "failed", at: 8 } },
            ticked: ["o1"],
            pinOverrides: { o2: "shown" },
            imported: { done: ["q3"], owned: { d1: 2 } },
        },
        fir: { built: { gen: 2 }, owned: { r: 3 }, showNonFir: true },
    });
    expect(parsePersisted(text)).toEqual({
        settings: { logsDir: "D:\\Logs", screenshotsDir: "E:\\Shots" },
        tracker: {
            faction: "BEAR",
            events: [{ type: "questAccepted", taskId: "5936d90786f7742b1420ba5b", at: 7 }],
            marks: { q2: { state: "failed", at: 8 } },
            ticked: ["o1"],
            pinOverrides: { o2: "shown" },
            imported: { done: ["q3"], owned: { d1: 2 } },
            tracked: [],
            groups: { labels: [], assigned: {} },
        },
        fir: { built: { gen: 2 }, owned: { r: 3 }, showNonFir: true, categories: { labels: [], assigned: {} } },
        views: defaultViews,
    });
});

test("drops damaged tracked quests", () => {
    const text = JSON.stringify({
        version: 4,
        settings: { logsDir: "D:\\Logs" },
        tracker: { tracked: ["q1", 2, "q1"] },
    });
    expect(parsePersisted(text).tracker.tracked).toEqual(["q1"]);
});

test("a damaged label part loses only itself", () => {
    const text = JSON.stringify({
        version: 4,
        settings: { logsDir: "D:\\Logs" },
        tracker: { ticked: ["o1"], groups: "x" },
        fir: { owned: { r: 1 }, categories: 5 },
    });
    const file = parsePersisted(text);
    expect(file.tracker.ticked).toEqual(["o1"]);
    expect(file.tracker.groups).toEqual({ labels: [], assigned: {} });
    expect(file.fir.owned).toEqual({ r: 1 });
    expect(file.fir.categories).toEqual({ labels: [], assigned: {} });
});
