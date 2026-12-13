import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { emptyFirData } from "../fir/types";
import { DEFAULT_LOGS_DIR, type PersistedFile, serializePersisted } from "../persistence";
import { emptyLabelSet } from "../labels/types";
import type { Photo } from "../notebook/types";
import { emptyTrackerData } from "../tracker/types";
import { defaultViews } from "../views/types";
import SettingsDialog from "./SettingsDialog";

// The Tauri boundary is faked at `invoke`: the archive reader answers what `archive` holds.
const invoke = rs.hoisted(() => rs.fn<(command: string, bytes: Uint8Array) => Promise<unknown>>());
rs.mock("@tauri-apps/api/core", () => ({ invoke, convertFileSrc: (name: string) => name }));
rs.mock("@tauri-apps/api/path", () => ({}));

// jsdom's blobs can't be read this way.
Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.readAsArrayBuffer(this);
    });
};

beforeEach(() => {
    invoke.mockReset();
});
afterEach(cleanup);

const photo = (n: number): Photo => ({
    id: `3f2504e0-4f89-41d3-9a0c-0305e82c330${n}`,
    place: { kind: "quest", questId: "5936d90786f7742b1420ba5b" },
    placeName: "Debut",
    addedAt: n,
});

const current: Pick<PersistedFile, "tracker" | "fir" | "notes" | "photos"> = {
    tracker: {
        ...emptyTrackerData,
        events: [{ type: "questAccepted", taskId: "q1", at: 1765447200000 }],
        ticked: ["obj-1", "obj-2"],
        pinOverrides: { "obj-3": "hidden" },
        tracked: ["q1"],
        groups: { labels: [{ id: "g1", name: "Keys" }], assigned: {} },
    },
    fir: {
        built: { "station-a": 2, "station-b": 0 },
        owned: { "req-1": 3, "req-2": 1, "req-3": 0 },
        showNonFir: false,
        categories: emptyLabelSet,
    },
    notes: { q1: "Bring the **key**" },
    photos: [photo(1), photo(2)],
};

const incoming: PersistedFile = {
    settings: { logsDir: "D:\\Logs", screenshotsDir: "F:\\Shots" },
    tracker: { ...emptyTrackerData, faction: "BEAR" },
    fir: { ...emptyFirData, owned: { "req-9": 4 } },
    views: defaultViews,
    notes: {},
    photos: [],
};

const BACKUP = "C:\\Users\\me\\Downloads\\backup.zip";

function renderDialog(overrides: Partial<Parameters<typeof SettingsDialog>[0]> = {}) {
    const props = {
        open: true,
        settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
        defaultScreenshotsDir: "C:\\Users\\me\\Documents\\Escape from Tarkov\\Screenshots",
        faction: "USEC" as const,
        current: () => current,
        subscribe: () => () => {},
        canSave: true,
        canReplace: true,
        onClose: rs.fn(),
        onSave: rs.fn(),
        onImport: rs.fn(),
        onImportHideout: rs.fn(),
        onExport: rs.fn(async () => ({ path: BACKUP, missing: 0 })),
        onReplaceProgress: rs.fn(async () => {}),
        ...overrides,
    };
    render(<SettingsDialog {...props} />);
    return props;
}

function pickProgressFile(bytes: Uint8Array<ArrayBuffer>, name: string) {
    const input = screen.getByLabelText("Import progress file…") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File([bytes], name)] } });
}

async function chooseProgressFile(file: PersistedFile) {
    pickProgressFile(new TextEncoder().encode(serializePersisted(file)), "progress.json");
    return screen.findByRole("button", { name: "Replace" });
}

const ZIP = new Uint8Array([0x50, 0x4b, 3, 4]);

// An exported .zip with the file and the photos of these ids.
async function chooseArchive(file: PersistedFile, photoIds: string[]) {
    invoke.mockResolvedValue({ progress: serializePersisted(file), photos: photoIds.map((id) => `${id}.webp`) });
    pickProgressFile(ZIP, "export.zip");
    return screen.findByRole("button", { name: "Replace" });
}

const replaceButton = () => screen.getByRole("button", { name: "Replace" }) as HTMLButtonElement;
const promptText = () => screen.getByText(/^Replace all progress with this file\?/).textContent;

test("the replace prompt names what the current progress would lose", async () => {
    renderDialog();
    await chooseProgressFile(incoming);
    const prompt = screen.getByText(/^Replace all progress with this file\?/);
    expect(prompt.textContent).toContain(
        "Your current progress (1 log event, 0 quest marks, 2 ticked objectives, 1 pin change, 1 built hideout station, 2 owned counts, 1 tracked quest, 1 quest group, 0 item categories, 1 note, 2 photos) is exported to Downloads first.",
    );
});

test("replace exports the current progress before replacing it", async () => {
    const calls: string[] = [];
    const props = renderDialog({
        onExport: rs.fn(async () => {
            calls.push("export");
            return { path: BACKUP, missing: 0 };
        }),
        onReplaceProgress: rs.fn(async () => {
            calls.push("replace");
        }),
    });
    fireEvent.click(await chooseProgressFile(incoming));
    expect(await screen.findByText(/^Replaced\./)).toBeTruthy();
    expect(calls).toEqual(["export", "replace"]);
    expect(props.onReplaceProgress).toHaveBeenCalledWith({ file: incoming, archive: null, missing: 0 });
    expect(screen.getByText(/^Replaced\./).textContent).toBe(
        "Replaced. Your previous progress is in C:\\Users\\me\\Downloads\\backup.zip.",
    );
    // The dialog's own fields follow the replaced settings, so Save keeps them.
    expect((screen.getByLabelText("Game logs folder") as HTMLInputElement).value).toBe("D:\\Logs");
    expect((screen.getByLabelText("Screenshots folder") as HTMLInputElement).value).toBe("F:\\Shots");
});

test("a failed backup export replaces nothing", async () => {
    const props = renderDialog({
        onExport: rs.fn(async () => {
            throw new Error("disk full");
        }),
    });
    fireEvent.click(await chooseProgressFile(incoming));
    expect(await screen.findByText("Backup export failed, nothing was replaced: disk full")).toBeTruthy();
    expect(props.onReplaceProgress).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Replace" })).toBeTruthy();
});

test("when progress can't be saved, the prompt and the result say so", async () => {
    renderDialog({ canSave: false });
    fireEvent.click(await chooseProgressFile(incoming));
    expect(screen.getByText(/^Replace all progress with this file\?/).textContent).toContain(
        "progress.json could not be read when the app started, so the replaced progress is not saved: it lasts until the app closes.",
    );
    expect((await screen.findByText(/^Replaced,/)).textContent).toBe(
        "Replaced, but not saved: progress.json could not be read. The original progress.json was left untouched.",
    );
});

const withPhotos: PersistedFile = { ...incoming, notes: { q1: "a", q2: "b" }, photos: [photo(1), photo(2), photo(3)] };

test("the prompt counts notes and photos", async () => {
    renderDialog();
    await chooseArchive(withPhotos, [photo(1).id, photo(2).id, photo(3).id]);
    expect(promptText()).toContain("0 item categories, 2 notes, 3 photos. Your current progress (1 log event");
    await chooseArchive(withPhotos, [photo(1).id]);
    await waitFor(() => expect(promptText()).toContain("3 photos. 2 of its photos are not in the file. Your"));
    await chooseArchive(withPhotos, [photo(1).id, photo(2).id]);
    await waitFor(() => expect(promptText()).toContain("3 photos. 1 of its photos is not in the file. Your"));
    await chooseProgressFile(withPhotos);
    await waitFor(() => expect(promptText()).toContain("2 notes, 0 photos. A .json file brings no photos. Your"));
});

test("photos come in before the progress is replaced", async () => {
    const calls: string[] = [];
    let photosIn: () => void = () => {};
    const props = renderDialog({
        onExport: rs.fn(async () => {
            calls.push("export");
            return { path: BACKUP, missing: 1 };
        }),
        // Resolves once the photos are in and the progress replaced.
        onReplaceProgress: rs.fn(() => {
            calls.push("replace");
            return new Promise<void>((resolve) => (photosIn = resolve));
        }),
    });
    fireEvent.click(await chooseArchive(withPhotos, [photo(1).id]));
    await waitFor(() => expect(calls).toEqual(["export", "replace"]));
    expect(props.onReplaceProgress).toHaveBeenCalledWith({ file: withPhotos, archive: ZIP, missing: 2 });
    expect(screen.getByText("Replacing…")).toBeTruthy();
    expect(screen.queryByText(/^Replaced/)).toBeNull();
    expect((screen.getByLabelText("Game logs folder") as HTMLInputElement).value).toBe(DEFAULT_LOGS_DIR);
    photosIn();
    expect((await screen.findByText(/^Replaced\./)).textContent).toBe(
        `Replaced. Your previous progress is in ${BACKUP}. 1 photo was missing and is not in it.`,
    );
    expect(screen.queryByRole("button", { name: "Replace" })).toBeNull();
});

test("photos that fail to come in replace nothing", async () => {
    const onReplaceProgress = rs.fn(async () => {
        throw new Error("A photo in the file is damaged.");
    });
    const props = renderDialog({ onReplaceProgress });
    fireEvent.click(await chooseArchive(withPhotos, [photo(1).id]));
    expect(
        await screen.findByText(
            "The photos could not be brought in, nothing was replaced: A photo in the file is damaged.",
        ),
    ).toBeTruthy();
    expect((screen.getByLabelText("Game logs folder") as HTMLInputElement).value).toBe(DEFAULT_LOGS_DIR);
    // It can be tried again, with a new backup.
    onReplaceProgress.mockResolvedValue(undefined as never);
    fireEvent.click(replaceButton());
    expect(await screen.findByText(/^Replaced\./)).toBeTruthy();
    expect(props.onExport).toHaveBeenCalledTimes(2);
});

// Closed, the dialog could not say where the backup went, or that nothing was replaced.
test("while it replaces, nothing else can be started and the dialog stays open", async () => {
    let photosIn: () => void = () => {};
    const props = renderDialog({
        onReplaceProgress: rs.fn(() => new Promise<void>((resolve) => (photosIn = resolve))),
    });
    fireEvent.click(await chooseArchive(withPhotos, []));
    fireEvent.click(replaceButton());
    for (const name of ["Replace", "Keep current", "Cancel", "Save", "Export progress"]) {
        expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(true);
    }
    for (const name of ["Import Quest Viewer progress…", "Import Hideout Viewer progress…", "Import progress file…"]) {
        expect((screen.getByLabelText(name) as HTMLInputElement).disabled).toBe(true);
    }
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(props.onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(props.onReplaceProgress).toHaveBeenCalledTimes(1));
    photosIn();
    await screen.findByText(/^Replaced\./);
    expect(props.onExport).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(props.onClose).toHaveBeenCalledTimes(1);
});

test("Replace waits until the app is ready for it", async () => {
    renderDialog({ canReplace: false, canSave: false });
    await chooseProgressFile(incoming);
    expect(replaceButton().disabled).toBe(true);
    expect(promptText()).toContain("The app is still starting: wait a moment to replace.");
    expect(promptText()).not.toContain("could not be read");
});

test("another file picked takes the place of the first, also when it can't be used", async () => {
    renderDialog();
    await chooseProgressFile(incoming);
    invoke.mockRejectedValue("not-a-progress-archive");
    pickProgressFile(ZIP, "holiday.zip");
    expect(await screen.findByText("This file is not a progress export from this app, or it is damaged.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Replace" })).toBeNull();
});

test("the export says how many photos were missing", async () => {
    const missing = [0, 1, 2];
    renderDialog({ onExport: rs.fn(async () => ({ path: BACKUP, missing: missing.shift() ?? 0 })) });
    for (const text of [
        `Saved to ${BACKUP}.`,
        `Saved to ${BACKUP}. 1 photo was missing and is not in it.`,
        `Saved to ${BACKUP}. 2 photos were missing and are not in it.`,
    ]) {
        fireEvent.click(screen.getByRole("button", { name: "Export progress" }));
        expect(await screen.findByText(text)).toBeTruthy();
    }
});

const defaultShots = "C:\\Users\\me\\Documents\\Escape from Tarkov\\Screenshots";

test("saves the default screenshots folder as null", () => {
    const props = renderDialog();
    expect((screen.getByLabelText("Screenshots folder") as HTMLInputElement).value).toBe(defaultShots);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(props.onSave).toHaveBeenCalledWith({ logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null }, "USEC");
});

test("saves a custom screenshots folder", () => {
    const props = renderDialog();
    fireEvent.change(screen.getByLabelText("Screenshots folder"), { target: { value: "E:\\Shots" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(props.onSave).toHaveBeenCalledWith({ logsDir: DEFAULT_LOGS_DIR, screenshotsDir: "E:\\Shots" }, "USEC");
});
