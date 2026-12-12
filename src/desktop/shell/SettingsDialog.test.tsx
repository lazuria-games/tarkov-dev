import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { emptyFirData } from "../fir/types";
import { DEFAULT_LOGS_DIR, type PersistedFile, serializePersisted } from "../persistence";
import { emptyLabelSet } from "../labels/types";
import { emptyTrackerData } from "../tracker/types";
import { defaultViews } from "../views/types";
import SettingsDialog from "./SettingsDialog";

afterEach(cleanup);

const current: Pick<PersistedFile, "tracker" | "fir"> = {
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
};

const incoming: PersistedFile = {
    settings: { logsDir: "D:\\Logs", screenshotsDir: "F:\\Shots" },
    tracker: { ...emptyTrackerData, faction: "BEAR" },
    fir: { ...emptyFirData, owned: { "req-9": 4 } },
    views: defaultViews,
};

function renderDialog(overrides: Partial<Parameters<typeof SettingsDialog>[0]> = {}) {
    const props = {
        open: true,
        settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
        defaultScreenshotsDir: "C:\\Users\\me\\Documents\\Escape from Tarkov\\Screenshots",
        faction: "USEC" as const,
        current,
        canSave: true,
        onClose: rs.fn(),
        onSave: rs.fn(),
        onImport: rs.fn(),
        onImportHideout: rs.fn(),
        onExport: rs.fn(async () => "C:\\Users\\me\\Downloads\\tarkov-companion-progress.json"),
        onReplaceProgress: rs.fn(),
        ...overrides,
    };
    render(<SettingsDialog {...props} />);
    return props;
}

async function chooseProgressFile(file: PersistedFile) {
    const input = screen.getByLabelText("Import progress file…") as HTMLInputElement;
    const text = serializePersisted(file);
    // jsdom's File has no text().
    const picked = Object.assign(new File([text], "progress.json"), { text: async () => text });
    fireEvent.change(input, { target: { files: [picked] } });
    return screen.findByRole("button", { name: "Replace" });
}

test("the replace prompt names what the current progress would lose", async () => {
    renderDialog();
    await chooseProgressFile(incoming);
    const prompt = screen.getByText(/^Replace all progress with this file\?/);
    expect(prompt.textContent).toContain(
        "Your current progress (1 log event, 0 quest marks, 2 ticked objectives, 1 pin change, 1 built hideout station, 2 owned counts, 1 tracked quest, 1 quest group, 0 item categories) is exported to Downloads first.",
    );
});

test("replace exports the current progress before replacing it", async () => {
    const calls: string[] = [];
    const props = renderDialog({
        onExport: rs.fn(async () => {
            calls.push("export");
            return "C:\\Users\\me\\Downloads\\backup.json";
        }),
        onReplaceProgress: rs.fn(() => {
            calls.push("replace");
        }),
    });
    fireEvent.click(await chooseProgressFile(incoming));
    expect(await screen.findByText(/^Replaced\./)).toBeTruthy();
    expect(calls).toEqual(["export", "replace"]);
    expect(props.onReplaceProgress).toHaveBeenCalledWith(incoming);
    expect(screen.getByText(/^Replaced\./).textContent).toBe(
        "Replaced. Your previous progress is in C:\\Users\\me\\Downloads\\backup.json.",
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
        "Replaced, but not saved: progress.json could not be read. Your previous progress is in C:\\Users\\me\\Downloads\\tarkov-companion-progress.json.",
    );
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
