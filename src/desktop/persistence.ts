import { loadState, saveState } from "./game-files/tauri-bridge";
import { sanitizeTrackerData } from "./tracker/sanitize";
import { emptyTrackerData, type TrackerData } from "./tracker/types";

export type DesktopSettings = { logsDir: string };

export type PersistedFile = { settings: DesktopSettings; tracker: TrackerData };

export const DEFAULT_LOGS_DIR = "C:\\Battlestate Games\\Escape from Tarkov\\Logs";

const FILE_VERSION = 2;

// Reads the state file's text; anything missing or malformed falls back to the defaults.
// A version 1 file (Stage 1) has settings only.
export function parsePersisted(text: string | null): PersistedFile {
    const defaults: PersistedFile = { settings: { logsDir: DEFAULT_LOGS_DIR }, tracker: emptyTrackerData };
    if (!text) {
        return defaults;
    }
    let raw: { settings?: { logsDir?: unknown }; tracker?: unknown } | null;
    try {
        raw = JSON.parse(text);
    } catch {
        return defaults;
    }
    const logsDir = raw?.settings?.logsDir;
    return {
        settings: typeof logsDir === "string" && logsDir.trim() !== "" ? { logsDir } : defaults.settings,
        tracker: sanitizeTrackerData(raw?.tracker),
    };
}

export function serializePersisted(file: PersistedFile): string {
    return JSON.stringify({ version: FILE_VERSION, settings: file.settings, tracker: file.tracker }, null, 1);
}

export async function loadPersisted(): Promise<PersistedFile> {
    return parsePersisted(await loadState());
}

export function savePersisted(file: PersistedFile): Promise<void> {
    return saveState(serializePersisted(file));
}

// Stage 1 API, kept until the shell saves the whole file. Saving keeps the tracker part.
export async function loadDesktopSettings(): Promise<DesktopSettings> {
    return (await loadPersisted()).settings;
}

export async function saveDesktopSettings(settings: DesktopSettings): Promise<void> {
    const current = await loadPersisted();
    return savePersisted({ ...current, settings });
}
