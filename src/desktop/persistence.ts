import { loadState, saveState } from "./game-files/tauri-bridge";
import { sanitizeFirData } from "./fir/sanitize";
import { emptyFirData, type FirData } from "./fir/types";
import { isPlainObject } from "./tracker/import";
import { sanitizeTrackerData } from "./tracker/sanitize";
import { emptyTrackerData, type TrackerData } from "./tracker/types";
import { sanitizeViews } from "./views/sanitize";
import { defaultViews, type Views } from "./views/types";

// screenshotsDir null means the game's default Screenshots folder.
export type DesktopSettings = { logsDir: string; screenshotsDir: string | null };

export type PersistedFile = { settings: DesktopSettings; tracker: TrackerData; fir: FirData; views: Views };

export const DEFAULT_LOGS_DIR = "C:\\Battlestate Games\\Escape from Tarkov\\Logs";

const FILE_VERSION = 4;

// Reads the state file's text; anything missing or malformed falls back to the defaults.
// A version 1 file (Stage 1) has settings only; a version 2 file has no fir part;
// a file before version 4 has no tracked quests, labels or views.
export function parsePersisted(text: string | null): PersistedFile {
    const defaults: PersistedFile = {
        settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
        tracker: emptyTrackerData,
        fir: emptyFirData,
        views: defaultViews,
    };
    if (!text) {
        return defaults;
    }
    let raw: {
        settings?: { logsDir?: unknown; screenshotsDir?: unknown };
        tracker?: unknown;
        fir?: unknown;
        views?: unknown;
    } | null;
    try {
        raw = JSON.parse(text);
    } catch {
        return defaults;
    }
    const logsDir = raw?.settings?.logsDir;
    const rawShots = raw?.settings?.screenshotsDir;
    const screenshotsDir = typeof rawShots === "string" && rawShots.trim() !== "" ? rawShots : null;
    const tracker = sanitizeTrackerData(raw?.tracker);
    // A file from before version 3 keeps the owned counts the player imported from Quest Viewer.
    const fir =
        raw?.fir === undefined ? { ...emptyFirData, owned: { ...tracker.imported?.owned } } : sanitizeFirData(raw.fir);
    return {
        settings:
            typeof logsDir === "string" && logsDir.trim() !== ""
                ? { logsDir, screenshotsDir }
                : { ...defaults.settings, screenshotsDir },
        tracker,
        fir,
        views: sanitizeViews(raw?.views),
    };
}

export function serializePersisted(file: PersistedFile): string {
    return JSON.stringify(
        { version: FILE_VERSION, settings: file.settings, tracker: file.tracker, fir: file.fir, views: file.views },
        null,
        1,
    );
}

// "tarkov-companion-progress-YYYY-MM-DD.json", in local time.
export function exportFileName(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `tarkov-companion-progress-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

// A progress file this app can't use. "newer": made by a later version, so updating fixes it;
// "damaged": not a progress file at all.
export class ProgressFileError extends Error {
    kind: "newer" | "damaged";

    constructor(kind: "newer" | "damaged", message: string) {
        super(message);
        this.kind = kind;
    }
}

// The checks both readers share. `strict` (an imported file) also wants a version and a
// settings part; in the saved file a missing one falls back to the defaults.
function checkProgressText(text: string, strict: boolean): void {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        throw new ProgressFileError("damaged", "Not a JSON file.");
    }
    if (!isPlainObject(data) || (strict && (typeof data.version !== "number" || !isPlainObject(data.settings)))) {
        throw new ProgressFileError("damaged", "Not a progress file from this app.");
    }
    if (typeof data.version === "number" && data.version > FILE_VERSION) {
        throw new ProgressFileError("newer", `Made by a newer version of the app (file version ${data.version}).`);
    }
}

// Reads a progress file the player picked. Throws an Error whose message can be shown to the player.
export function parseProgressFile(text: string): PersistedFile {
    checkProgressText(text, true);
    return parsePersisted(text);
}

export async function loadPersisted(): Promise<PersistedFile> {
    const text = await loadState();
    // Only a missing file (null) means "start fresh". Text that can't be read, or that a newer
    // app wrote, throws: the caller must then never save, or the player's progress would be lost.
    if (text === null) {
        return parsePersisted(null);
    }
    checkProgressText(text, false);
    return parsePersisted(text);
}

export function savePersisted(file: PersistedFile): Promise<void> {
    return saveState(serializePersisted(file));
}
