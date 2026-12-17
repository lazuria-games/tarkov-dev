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
import type { Photo } from "./notebook/types";
import { defaultLook, type OwnPin } from "./pins/types";
import { emptyTrackerData } from "./tracker/types";
import { defaultViews } from "./views/types";

const defaults = {
    settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
    tracker: emptyTrackerData,
    fir: emptyFirData,
    views: defaultViews,
    notes: {},
    photos: [],
    pins: [],
};

const QUEST_PHOTO: Photo = {
    id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
    place: { kind: "quest", questId: "5936d90786f7742b1420ba5b" },
    placeName: "Debut",
    addedAt: 1765447200000,
};
const PIN_PHOTO: Photo = {
    id: "3f2504e0-4f89-41d3-9a0c-0305e82c3302",
    place: { kind: "pin", pin: "transit", map: "customs", position: { x: -12.5, y: 0.25, z: 301 } },
    placeName: "Transit to Reserve",
    address: "https://static.wikia.nocookie.net/escapefromtarkov_gamepedia/images/a/ab/X.png/revision/latest?cb=1",
    onlineOnly: true,
    addedAt: 1765447201000,
};
const OWN_PIN: OwnPin = {
    id: "own-1",
    map: "customs",
    name: "Sniper rock",
    floor: null,
    spot: { x: 12.5, z: -80 },
    ...defaultLook,
    shape: { kind: "circle", radius: 15 },
};

// loadPersisted reads through the Tauri bridge: fake the command at its lowest level.
const tauri = rs.hoisted(() => ({
    stored: null as string | null | Error,
    // The versions asked to be kept, and what that call waits for.
    kept: [] as unknown[],
    keeping: Promise.resolve(),
}));
rs.mock("@tauri-apps/api/core", () => ({
    invoke: async (command: string, args?: { version?: unknown }) => {
        if (command === "keep_old_progress") {
            tauri.kept.push(args?.version);
            return tauri.keeping;
        }
        if (tauri.stored instanceof Error) throw tauri.stored;
        return tauri.stored;
    },
}));
rs.mock("@tauri-apps/api/path", () => ({ documentDir: async () => "", join: async () => "" }));

beforeEach(() => {
    tauri.stored = null;
    tauri.kept = [];
    tauri.keeping = Promise.resolve();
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
    tauri.stored = '{"version":8,"settings":{"logsDir":"D:\\\\Logs"}}';
    await expect(loadPersisted()).rejects.toThrow("Made by a newer version of the app (file version 8).");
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
        notes: {},
        photos: [],
        pins: [],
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
            rules: {},
            ignoredQuests: ["q9"],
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
            graph: { open: false, height: 250 },
            fir: {
                groupBy: "custom" as const,
                split: "origin" as const,
                hidden: ["handbook:keys"],
                collapsed: ["cat:keys"],
            },
            map: { panelOpen: false, collapsed: ["layers"] },
        },
        notes: {},
        photos: [],
        pins: [],
    };
    expect(parsePersisted(serializePersisted(file))).toEqual(file);
});

test("file format", () => {
    expect(JSON.parse(serializePersisted(defaults))).toEqual({
        version: 7,
        settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
        tracker: emptyTrackerData,
        fir: emptyFirData,
        views: defaultViews,
        notes: {},
        photos: [],
        pins: [],
    });
});

test("a version 4 file from before the map panel keeps everything", () => {
    const views = { quests: { ...defaultViews.quests, groupBy: "trader" }, fir: { groupBy: "none", collapsed: ["a"] } };
    const loaded = parsePersisted(JSON.stringify({ version: 4, settings: {}, views }));
    expect(loaded.views).toEqual({
        ...defaultViews,
        quests: views.quests,
        fir: { ...defaultViews.fir, collapsed: ["a"] },
        map: { panelOpen: true, collapsed: [] },
    });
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

test("a version 6 fir part gets no rules and no ignored quests", () => {
    const text = JSON.stringify({ version: 6, settings: {}, fir: { owned: { r: 1 } } });
    expect(parsePersisted(text).fir).toEqual({ ...emptyFirData, owned: { r: 1 }, rules: {}, ignoredQuests: [] });
});

test("keeps the rules of existing categories only", () => {
    const categories = { labels: [{ id: "end", name: "End game" }], assigned: {} };
    const rules = { end: [{ kind: "trader", id: "t" }], gone: [{ kind: "trader", id: "t" }] };
    const text = JSON.stringify({ version: 7, settings: {}, fir: { categories, rules } });
    expect(parsePersisted(text).fir.rules).toEqual({ end: [{ kind: "trader", id: "t" }] });
});

test("keeps each ignored quest once", () => {
    const text = JSON.stringify({ version: 7, settings: {}, fir: { ignoredQuests: ["A", "A", 3, ""] } });
    expect(parsePersisted(text).fir.ignoredQuests).toEqual(["A"]);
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
    expect(exportFileName(new Date(2026, 11, 3))).toBe("tarkov-companion-progress-2026-12-03.zip");
});

test("rejects a file that isn't the app's", () => {
    expect(() => parseProgressFile("nope")).toThrow("Not a JSON file.");
    expect(() => parseProgressFile('{"version":1,"done":[],"owned":{}}')).toThrow("Not a progress file from this app.");
    expect(() => parseProgressFile('{"version":1,"built":{},"owned":{}}')).toThrow(
        "Not a progress file from this app.",
    );
});

test("rejects a newer version", () => {
    expect(() => parseProgressFile('{"version":8,"settings":{}}')).toThrow(
        "Made by a newer version of the app (file version 8).",
    );
});

test("reads an exported file", () => {
    const file = {
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
        tracker: { ...emptyTrackerData, faction: "USEC" as const },
        fir: { ...emptyFirData, built: { gen: 1 }, owned: { r: 2 }, showNonFir: true },
        views: {
            ...defaultViews,
            fir: { groupBy: "origin" as const, split: "origin" as const, hidden: ["custom:none"], collapsed: [] },
        },
        notes: { q1: "Bring the key" },
        photos: [QUEST_PHOTO],
        pins: [OWN_PIN],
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
        fir: {
            built: { gen: 2 },
            owned: { r: 3 },
            showNonFir: true,
            categories: { labels: [], assigned: {} },
            rules: {},
            ignoredQuests: [],
        },
        views: defaultViews,
        notes: {},
        photos: [],
        pins: [],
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

test("a version 4 file starts without notes and photos", async () => {
    tauri.stored = JSON.stringify({
        version: 4,
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
        tracker: { faction: "BEAR", ticked: ["o1"], tracked: ["q1"] },
        fir: { owned: { r: 2 } },
        views: { fir: { groupBy: "none", collapsed: [] } },
    });
    const file = await loadPersisted();
    expect(file).toEqual({
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
        tracker: { ...emptyTrackerData, faction: "BEAR", ticked: ["o1"], tracked: ["q1"] },
        fir: { ...emptyFirData, owned: { r: 2 } },
        views: defaultViews,
        notes: {},
        photos: [],
        pins: [],
    });
});

test("keeps the version 4 file before anything is saved", async () => {
    let finish: () => void = () => {};
    tauri.keeping = new Promise((resolve) => (finish = resolve));
    tauri.stored = '{"version":4}';
    let loaded = false;
    const loading = loadPersisted().then(() => (loaded = true));
    // The caller saves once this resolves, so it must not before the copy is there.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(tauri.kept).toEqual([4]);
    expect(loaded).toBe(false);
    finish();
    await loading;
    expect(loaded).toBe(true);
});

test("only older files are kept, as version 1 when they don't say", async () => {
    const keptFor = async (stored: string | null) => {
        tauri.kept = [];
        tauri.stored = stored;
        await loadPersisted();
        return tauri.kept;
    };
    expect(await keptFor(null)).toEqual([]);
    expect(await keptFor(serializePersisted(defaults))).toEqual([]);
    expect(await keptFor('{"version":2}')).toEqual([2]);
    expect(await keptFor("{}")).toEqual([1]);
    expect(await keptFor('{"version":"4"}')).toEqual([1]);
});

test("a file that is refused is not copied", async () => {
    for (const text of ["garbage", "[]", '{"version":8}']) {
        tauri.stored = text;
        await expect(loadPersisted()).rejects.toBeInstanceOf(ProgressFileError);
    }
    expect(tauri.kept).toEqual([]);
});

test("a copy that can't be kept refuses the file", async () => {
    tauri.stored = '{"version":4}';
    // Commands of the Rust side reject with a text.
    tauri.keeping = Promise.reject("disk full");
    await expect(loadPersisted()).rejects.toThrow(
        "its version 4 could not be copied before the first save (disk full)",
    );
});

test("a file before version 6 has no pins, and is copied before the first save", async () => {
    tauri.stored = JSON.stringify({
        version: 5,
        settings: { logsDir: "D:\\Logs" },
        tracker: { ticked: ["o1"] },
        notes: { q1: "Bring the key" },
        photos: [QUEST_PHOTO],
    });
    const file = await loadPersisted();
    expect(tauri.kept).toEqual([5]);
    expect(file).toEqual({
        ...defaults,
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
        tracker: { ...emptyTrackerData, ticked: ["o1"] },
        notes: { q1: "Bring the key" },
        photos: [QUEST_PHOTO],
    });
    expect(JSON.parse(serializePersisted(file)).version).toBe(7);
});

test("pins survive saving, after the photos", () => {
    const file = { ...defaults, photos: [QUEST_PHOTO], pins: [OWN_PIN] };
    const text = serializePersisted(file);
    expect(parsePersisted(text)).toEqual(file);
    expect(Object.keys(JSON.parse(text)).slice(-2)).toEqual(["photos", "pins"]);
});

test("a damaged pin loses only itself", () => {
    const text = JSON.stringify({
        version: 6,
        settings: { logsDir: "D:\\Logs" },
        tracker: { ticked: ["o1"] },
        photos: [QUEST_PHOTO],
        pins: [{ ...OWN_PIN, id: "own-2", spot: null }, OWN_PIN],
    });
    const file = parsePersisted(text);
    expect(file.tracker.ticked).toEqual(["o1"]);
    expect(file.photos).toEqual([QUEST_PHOTO]);
    expect(file.pins).toEqual([OWN_PIN]);
    expect(parsePersisted('{"version":6,"tracker":{"ticked":["o1"]},"pins":"x"}')).toMatchObject({
        tracker: { ticked: ["o1"] },
        pins: [],
    });
});

test("notes and photos survive saving", () => {
    const file = { ...defaults, notes: { q1: "# Plan\n\n- **key**" }, photos: [QUEST_PHOTO, PIN_PHOTO] };
    const text = serializePersisted(file);
    expect(parsePersisted(text)).toEqual(file);
    // The app's Rust side reads the ids from here.
    expect(JSON.parse(text).photos.map((photo: Photo) => photo.id)).toEqual([QUEST_PHOTO.id, PIN_PHOTO.id]);
    expect(JSON.parse(text).notes).toEqual(file.notes);
});

test("a damaged photo loses only itself", () => {
    const text = JSON.stringify({
        version: 5,
        settings: { logsDir: "D:\\Logs" },
        tracker: { ticked: ["o1"] },
        notes: { q1: "kept", q2: 7 },
        photos: [{ ...QUEST_PHOTO, id: "nope" }, PIN_PHOTO],
    });
    const file = parsePersisted(text);
    expect(file.tracker.ticked).toEqual(["o1"]);
    expect(file.notes).toEqual({ q1: "kept" });
    expect(file.photos).toEqual([PIN_PHOTO]);
});

// The app's Rust side refuses a file with half an emoji: cleaning the photos and bringing an
// export in would both stop working.
test("half an emoji is saved as a replacement character, everything else as it is", () => {
    const half = "\ud83d";
    const file = {
        ...defaults,
        tracker: { ...emptyTrackerData, groups: { labels: [{ id: "g1", name: `Keys ${half}` }], assigned: {} } },
        notes: {
            first: `a${half}b`,
            second: `${"\ude00"}${half}`,
            whole: 'key 😀 \\ "x" \n\t\u0001',
            literal: "typed \\ud83d and \\\\ud83d",
            both: `\\${half}`,
        },
        photos: [{ ...QUEST_PHOTO, placeName: `Debut ${half}` }],
    };
    const text = serializePersisted(file);
    expect(text).not.toMatch(/(?<!\\)(?:\\\\)*\\ud[89a-f]/);
    const saved = parsePersisted(text);
    expect(saved.notes).toEqual({
        first: "a\ufffdb",
        second: "\ufffd\ufffd",
        whole: file.notes.whole,
        literal: file.notes.literal,
        both: "\\\ufffd",
    });
    expect(saved.tracker.groups.labels[0].name).toBe("Keys \ufffd");
    expect(saved.photos[0].placeName).toBe("Debut \ufffd");
});
