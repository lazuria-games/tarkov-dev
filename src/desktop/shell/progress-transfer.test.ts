import { beforeEach, expect, rs, test } from "@rstest/core";

import { emptyFirData } from "../fir/types";
import type { Photo } from "../notebook/types";
import { defaultLook, type OwnPin } from "../pins/types";
import { DEFAULT_LOGS_DIR, type PersistedFile, serializePersisted } from "../persistence";
import { emptyTrackerData } from "../tracker/types";
import { defaultViews } from "../views/types";
import { bringInPhotos, missingText, pickProgress } from "./progress-transfer";

// The Tauri boundary is faked at `invoke`, so the app's own bridge code runs for real.
const invoke = rs.hoisted(() => rs.fn<(command: string) => Promise<unknown>>());
rs.mock("@tauri-apps/api/core", () => ({ invoke, convertFileSrc: (name: string) => name }));
rs.mock("@tauri-apps/api/path", () => ({}));

const photo = (n: number, more: Partial<Photo> = {}): Photo => ({
    id: `3f2504e0-4f89-41d3-9a0c-0305e82c330${n}`,
    place: { kind: "quest", questId: "5936d90786f7742b1420ba5b" },
    placeName: "Debut",
    addedAt: 1765447200000 + n,
    ...more,
});
const pin: OwnPin = {
    id: "own-1",
    map: "customs",
    name: "Sniper rock",
    floor: null,
    spot: { x: 12.5, z: -80 },
    ...defaultLook,
    shape: { kind: "circle", radius: 15 },
};
const progress: PersistedFile = {
    settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
    tracker: { ...emptyTrackerData, faction: "BEAR" },
    fir: emptyFirData,
    views: defaultViews,
    notes: { "5936d90786f7742b1420ba5b": "Bring the **key**" },
    photos: [photo(1), photo(2), photo(3, { address: "https://example.com/a.png", onlineOnly: true })],
    pins: [pin],
};

// The player picks a file with this text: an archive with these photo files, or a .json.
const picks = (text: string, photos: string[] | null) => invoke.mockResolvedValue({ progress: text, photos });

beforeEach(() => {
    invoke.mockReset();
});

test("an archive brings its progress, and its photos later", async () => {
    picks(serializePersisted(progress), [`${photo(1).id}.webp`, `${photo(2).id}.webp`]);
    expect(await pickProgress()).toEqual({ file: progress, archive: true, missing: 0 });
    expect(invoke.mock.calls).toEqual([["pick_progress_file"]]);
});

test("a .json brings the pins, but no photos", async () => {
    picks(serializePersisted(progress), null);
    expect(await pickProgress()).toEqual({ file: { ...progress, photos: [] }, archive: false, missing: 0 });
});

test("a cancelled dialog picks nothing", async () => {
    invoke.mockResolvedValue(null);
    expect(await pickProgress()).toBeNull();
});

test("a file from a newer app is refused", async () => {
    const newer = serializePersisted(progress).replace('"version": 6', '"version": 7');
    for (const photos of [[], null]) {
        picks(newer, photos);
        await expect(pickProgress()).rejects.toThrow("Made by a newer version of the app (file version 7).");
    }
});

// The online only photo never had a file.
test("counts the photos the archive lacks", async () => {
    picks(serializePersisted(progress), [`${photo(2).id}.webp`]);
    expect((await pickProgress())?.missing).toBe(1);
});

test("files that aren't the app's are refused in plain words", async () => {
    const text = "This file is not a progress export from this app, or it is damaged.";
    for (const content of ["", "P", "holiday", "{}", "[]"]) {
        picks(content, null);
        await expect(pickProgress()).rejects.toThrow(text);
    }
    invoke.mockRejectedValue("not-a-progress-archive");
    await expect(pickProgress()).rejects.toThrow(text);
    invoke.mockRejectedValue("Access is denied. (os error 5)");
    await expect(pickProgress()).rejects.toThrow("Access is denied. (os error 5).");
});

const failures = [
    ["not-a-progress-archive", "This file is not a progress export from this app, or it is damaged."],
    ["too-big", "A photo in the file is too large."],
    ["not-webp", "A photo in the file is damaged."],
    ["damaged-photo", "A photo in the file is damaged."],
    ["file-gone", "The file is no longer there."],
    ["file-changed", "The file changed after you picked it. Pick it again."],
    ["nothing-picked", "The app no longer knows which file you picked. Pick it again."],
    ["There is not enough space on the disk. (os error 112)", "There is not enough space on the disk. (os error 112)."],
];

for (const [code, text] of failures) {
    test(`photos that fail to come in say why: ${code}`, async () => {
        invoke.mockRejectedValue(code);
        await expect(bringInPhotos()).rejects.toThrow(new Error(text));
        expect(invoke.mock.calls).toEqual([["import_photos"]]);
    });
}

test("the photos an export lacks are counted in words", () => {
    expect(missingText(0)).toBe("");
    expect(missingText(1)).toBe(" 1 photo was missing and is not in it.");
    expect(missingText(2)).toBe(" 2 photos were missing and are not in it.");
});
