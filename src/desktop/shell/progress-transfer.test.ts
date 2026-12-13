import { beforeEach, expect, rs, test } from "@rstest/core";

import { emptyFirData } from "../fir/types";
import type { Photo } from "../notebook/types";
import { DEFAULT_LOGS_DIR, type PersistedFile, serializePersisted } from "../persistence";
import { emptyTrackerData } from "../tracker/types";
import { defaultViews } from "../views/types";
import { bringInPhotos, MAX_ARCHIVE_BYTES, missingText, readPickedFile } from "./progress-transfer";

// The Tauri boundary is faked at `invoke`, so the app's own bridge code runs for real.
const invoke = rs.hoisted(() => rs.fn<(command: string, bytes: Uint8Array) => Promise<unknown>>());
rs.mock("@tauri-apps/api/core", () => ({ invoke, convertFileSrc: (name: string) => name }));
rs.mock("@tauri-apps/api/path", () => ({}));

const photo = (n: number, more: Partial<Photo> = {}): Photo => ({
    id: `3f2504e0-4f89-41d3-9a0c-0305e82c330${n}`,
    place: { kind: "quest", questId: "5936d90786f7742b1420ba5b" },
    placeName: "Debut",
    addedAt: 1765447200000 + n,
    ...more,
});
const progress: PersistedFile = {
    settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
    tracker: { ...emptyTrackerData, faction: "BEAR" },
    fir: emptyFirData,
    views: defaultViews,
    notes: { "5936d90786f7742b1420ba5b": "Bring the **key**" },
    photos: [photo(1), photo(2), photo(3, { address: "https://example.com/a.png", onlineOnly: true })],
};

// jsdom's blobs can't be read this way.
Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.readAsArrayBuffer(this);
    });
};

const fileOf = (content: string | Uint8Array<ArrayBuffer>, name: string) => new File([content], name);
// Only its start is there; reading it whole would fail the test.
const hugeFile = (start: string | Uint8Array<ArrayBuffer>, size: number) =>
    Object.defineProperties(fileOf(start, "huge"), {
        size: { value: size },
        arrayBuffer: { value: () => Promise.reject(new Error("read whole")) },
    });
const ZIP = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0]);
const holds = (text: string, photos: string[]) => invoke.mockResolvedValue({ progress: text, photos });

beforeEach(() => {
    invoke.mockReset();
});

test("reads an archive whatever its name", async () => {
    holds(serializePersisted(progress), [`${photo(1).id}.webp`, `${photo(2).id}.webp`]);
    const picked = await readPickedFile(fileOf(ZIP, "progress.json"));
    expect(picked).toEqual({ file: progress, archive: ZIP, missing: 0 });
    expect(invoke.mock.calls).toEqual([["read_progress_archive", ZIP]]);
});

test("a .json brings no photos", async () => {
    const picked = await readPickedFile(fileOf(serializePersisted(progress), "backup.zip"));
    expect(picked).toEqual({ file: { ...progress, photos: [] }, archive: null, missing: 0 });
    expect(invoke).not.toHaveBeenCalled();
});

test("a .json saved with a byte order mark is read", async () => {
    const picked = await readPickedFile(fileOf(`\uFEFF${serializePersisted(progress)}`, "progress.json"));
    expect(picked.file.tracker.faction).toBe("BEAR");
});

test("an archive from a newer app is refused", async () => {
    holds(serializePersisted(progress).replace('"version": 5', '"version": 6'), []);
    await expect(readPickedFile(fileOf(ZIP, "a.zip"))).rejects.toThrow(
        "Made by a newer version of the app (file version 6).",
    );
});

// The online only photo never had a file.
test("counts the photos the archive lacks", async () => {
    holds(serializePersisted(progress), [`${photo(2).id}.webp`]);
    expect((await readPickedFile(fileOf(ZIP, "a.zip"))).missing).toBe(1);
});

const NOT_AN_EXPORT = "This file is not a progress export from this app, or it is damaged.";

test("files that aren't the app's are refused in plain words", async () => {
    invoke.mockRejectedValue("not-a-progress-archive");
    await expect(readPickedFile(fileOf(ZIP, "a.zip"))).rejects.toThrow(NOT_AN_EXPORT);
    for (const content of ["", "P", "holiday", "{}", "[]"]) {
        await expect(readPickedFile(fileOf(content, "a.zip"))).rejects.toThrow(NOT_AN_EXPORT);
    }
    const newer = serializePersisted(progress).replace('"version": 5', '"version": 6');
    await expect(readPickedFile(fileOf(newer, "a.json"))).rejects.toThrow("Made by a newer version of the app");
});

test("a file too large to be an export is refused without reading it", async () => {
    await expect(readPickedFile(hugeFile("{}", 16 * 2 ** 20 + 1))).rejects.toThrow(NOT_AN_EXPORT);
    await expect(readPickedFile(hugeFile(ZIP, MAX_ARCHIVE_BYTES + 1))).rejects.toThrow(
        "This file is too large to import.",
    );
    expect(invoke).not.toHaveBeenCalled();
    // At the limits they are read.
    await expect(readPickedFile(hugeFile("{}", 16 * 2 ** 20))).rejects.toThrow("read whole");
    await expect(readPickedFile(hugeFile(ZIP, MAX_ARCHIVE_BYTES))).rejects.toThrow("read whole");
});

const failures = [
    ["not-a-progress-archive", "This file is not a progress export from this app, or it is damaged."],
    ["too-big", "A photo in the file is too large."],
    ["not-webp", "A photo in the file is damaged."],
    ["damaged-photo", "A photo in the file is damaged."],
    ["There is not enough space on the disk. (os error 112)", "There is not enough space on the disk. (os error 112)."],
];

for (const [code, text] of failures) {
    test(`photos that fail to come in say why: ${code}`, async () => {
        invoke.mockRejectedValue(code);
        await expect(bringInPhotos(ZIP)).rejects.toThrow(new Error(text));
        expect(invoke.mock.calls).toEqual([["import_photos", ZIP]]);
    });
}

test("the photos an export lacks are counted in words", () => {
    expect(missingText(0)).toBe("");
    expect(missingText(1)).toBe(" 1 photo was missing and is not in it.");
    expect(missingText(2)).toBe(" 2 photos were missing and are not in it.");
});
